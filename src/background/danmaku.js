import { BiliError, buildQuery } from './bili-api.js';
import { ensureBuvid, rotateBuvid } from './cookies.js';
import { decodeDmSegReply } from './danmaku-proto.js';
import { normalizeMidHash } from './bili-crc.js';
import { crackMidCandidates, MAX_CRACK_DIGITS } from './bili-mid.js';
import { crack16DigitCandidates, DEFAULT_16_PREFIXES } from './bili-mid16.js';
import { absUrl } from './normalize.js';
import { fetchWithTimeout, sleep } from './request.js';

export const VIEW_URL = 'https://api.bilibili.com/x/web-interface/view';
export const SEG_URL = 'https://api.bilibili.com/x/v2/dm/wbi/web/seg.so';
export const CARD_URL = 'https://api.bilibili.com/x/web-interface/card';

const CACHE_TTL = 5 * 60 * 1000;
const CARD_TTL = 10 * 60 * 1000;
const RESOLUTION_TTL = 24 * 60 * 60 * 1000;
const RESOLUTION_MAX = 800;
const PREFIX_KEY = 'bili16Prefixes';
const RESOLUTION_KEY = 'biliMidCache';
const MAX_SEGMENTS = 30;
const memory = new Map();

function errorForCode(json) {
  const code = json?.code;
  if (code === -352 || code === -412 || code === -799) {
    return new BiliError('RISK', `B站风控拦截（${code}）`, code);
  }
  if (code === -404 || code === 62002 || code === 62004) {
    return new BiliError('NOT_FOUND', json?.message || '视频不存在或已下架', code);
  }
  if (code === -400) {
    return new BiliError('BAD_VIDEO', json?.message || '视频参数有误', code);
  }
  return new BiliError('API', json?.message || `B站接口错误（${code}）`, code);
}

async function fetchJson(url) {
  let res;
  try {
    res = await fetchWithTimeout(url, {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json, text/plain, */*' }
    });
  } catch {
    throw new BiliError('NETWORK', '请求 B 站失败，请检查网络');
  }

  const body = await res.text();
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }

  if (!json) {
    if (res.status === 412 || res.status === 403) {
      throw new BiliError('RISK', `B站风控拦截（HTTP ${res.status}）`);
    }
    throw new BiliError('API', `B站返回异常（HTTP ${res.status}）`);
  }
  if (json.code === 0) return json.data;
  throw errorForCode(json);
}

function whitespace(byte) {
  return byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d;
}

async function fetchSegment(oid, pid, segmentIndex) {
  const query = await buildQuery({
    type: '1',
    oid: String(oid),
    pid: String(pid),
    segment_index: String(segmentIndex)
  });

  let res;
  try {
    res = await fetchWithTimeout(`${SEG_URL}?${query}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: '*/*' }
    });
  } catch {
    throw new BiliError('NETWORK', '请求 B 站弹幕失败，请检查网络');
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!res.ok) {
    if (res.status === 412 || res.status === 403) {
      throw new BiliError('RISK', `B站风控拦截（HTTP ${res.status}）`);
    }
    throw new BiliError('API', `B站弹幕接口返回异常（HTTP ${res.status}）`);
  }
  if (!bytes.length) return [];

  let start = 0;
  while (start < bytes.length && whitespace(bytes[start])) start += 1;

  // 风控 / 错误时接口会返回 JSON 而不是 protobuf
  if (bytes[start] === 0x7b) {
    let json = null;
    try {
      json = JSON.parse(new TextDecoder('utf-8').decode(bytes));
    } catch {
      json = null;
    }
    if (json) {
      if (json.code === 0) return [];
      throw errorForCode(json);
    }
  }

  try {
    return decodeDmSegReply(bytes);
  } catch {
    throw new BiliError('API', 'B 站弹幕数据解析失败');
  }
}

function normalizeElem(elem) {
  const content = String(elem.content ?? '');
  if (!content) return null;

  const rawHash = String(elem.midHash ?? '').trim();
  const midHash = rawHash ? normalizeMidHash(rawHash) : '';

  return {
    id: String(elem.id ?? ''),
    content,
    progress: Number(elem.progress) || 0,
    mode: Number(elem.mode) || 0,
    color: Number(elem.color) || 0,
    fontSize: Number(elem.fontsize) || 0,
    ctime: Number(elem.ctime) || 0,
    midHash,
    mid: '',
    senderKey: midHash ? `hash:${midHash}` : 'unknown'
  };
}

async function fetchDanmakuOnce(ref) {
  const viewParams = ref.bvid ? { bvid: ref.bvid } : { aid: String(ref.aid) };
  const view = await fetchJson(`${VIEW_URL}?${new URLSearchParams(viewParams)}`);
  const ownerMid = String(view?.owner?.mid ?? '');
  if (/^\d{16}$/.test(ownerMid)) {
    // 视频作者如果是新号，可以把当前 16 位 UID 号段记下来，加速后续弹幕反查
    rememberBili16Prefix(ownerMid.slice(0, 5));
  }

  const pages = Array.isArray(view?.pages) ? view.pages : [];
  const pageNumber = Math.max(1, Number(ref.p) || 1);
  const page = pages.find((item) => Number(item.page) === pageNumber) || pages[pageNumber - 1] || null;
  const cid = page?.cid || view?.cid;
  const aid = view?.aid || ref.aid;
  if (!cid || !aid) {
    throw new BiliError('NOT_FOUND', '没有找到这个视频的分 P 信息');
  }

  const duration = Number(page?.duration || view?.duration || 0) || 0;
  const segmentCount = Math.max(1, Math.min(Math.ceil(duration / 360) || 1, MAX_SEGMENTS));
  const pageTitle = pages.length > 1 && page?.part ? ` · ${page.part}` : '';
  const title = `${view?.title || 'B站视频'}${pageTitle}`;

  const elems = [];
  for (let i = 1; i <= segmentCount; i += 1) {
    const part = await fetchSegment(cid, aid, i);
    elems.push(...part);
  }

  const byId = new Map();
  for (const elem of elems) {
    const key = elem.id || `${elem.progress}:${elem.midHash}:${elem.content}`;
    if (!byId.has(key)) byId.set(key, elem);
  }

  const items = [...byId.values()]
    .map(normalizeElem)
    .filter(Boolean)
    .sort((a, b) => a.progress - b.progress || a.ctime - b.ctime);

  return {
    platform: 'bilibili',
    video: {
      bvid: ref.bvid || view?.bvid || '',
      aid: String(aid),
      cid: String(cid),
      title,
      page: pageNumber,
      pages: pages.length || 1,
      duration
    },
    items,
    total: items.length
  };
}

/**
 * 拉取一个 B 站视频的全部（分 P）弹幕。
 * 结果按视频缓存 5 分钟；风控时换一次指纹重试。
 */
export async function fetchBiliDanmaku(ref, { force = false } = {}) {
  const cacheKey = `${ref.bvid || `av${ref.aid}`}:p${ref.p || 1}`;
  if (!force) {
    const cached = memory.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;
  }

  await ensureBuvid(false);

  let result;
  try {
    result = await fetchDanmakuOnce(ref);
  } catch (error) {
    if (error?.kind !== 'RISK' && error?.kind !== 'NETWORK') throw error;
    await sleep(400 + Math.floor(Math.random() * 400));
    await rotateBuvid();
    result = await fetchDanmakuOnce(ref);
  }

  memory.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}

/** 按 UID 取 B 站用户名片，用于展示弹幕发送者昵称 / 头像。 */
export async function fetchBiliUserCard(mid) {
  const key = String(mid ?? '').trim();
  if (!/^\d{1,20}$/.test(key)) throw new BiliError('BAD_UID', 'UID 格式不正确');

  const cacheKey = `card:${key}`;
  const cached = memory.get(cacheKey);
  if (cached && Date.now() - cached.ts < CARD_TTL) return cached.data;

  await ensureBuvid(false);
  const data = await fetchJson(`${CARD_URL}?${new URLSearchParams({ mid: key })}`);
  const card = data?.card || {};
  const result = {
    mid: String(card.mid || key),
    name: card.name || '',
    face: absUrl(card.face || ''),
    sign: card.sign || '',
    level: Number(card.level_info?.current_level) || 0,
    fans: Number(data?.follower) || 0
  };

  memory.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}

/* -------------------------------------------------------------------------
 * 发送者反查：1–10 位彩虹表 + 16 位区间 MITM + 名片接口验证
 * ------------------------------------------------------------------------- */

let learnedPrefixes = null;
let resolutionStore = null;
let resolutionStoreLoaded = false;

async function readLocal(key) {
  try {
    const stored = await chrome.storage.local.get(key);
    return stored?.[key];
  } catch {
    return undefined;
  }
}

async function writeLocal(key, value) {
  try {
    await chrome.storage.local.set({ [key]: value });
  } catch {
    // 缓存写失败不影响主流程
  }
}

async function getLearnedPrefixes() {
  if (learnedPrefixes) return learnedPrefixes;
  const raw = await readLocal(PREFIX_KEY);
  learnedPrefixes = Array.isArray(raw)
    ? raw.map(Number).filter((value) => Number.isInteger(value) && value >= 10000 && value <= 99999)
    : [];
  return learnedPrefixes;
}

export async function rememberBili16Prefix(prefix) {
  const value = Number(prefix);
  if (!Number.isInteger(value) || value < 10000 || value > 99999) return;
  const learned = await getLearnedPrefixes();
  if (learned.includes(value)) return;
  learned.push(value);
  if (learned.length > 200) learned.splice(0, learned.length - 200);
  await writeLocal(PREFIX_KEY, learned);
}

async function getAll16Prefixes() {
  const learned = await getLearnedPrefixes();
  return [...new Set([...DEFAULT_16_PREFIXES, ...learned])];
}

async function getResolutionStore() {
  if (resolutionStoreLoaded) return resolutionStore;
  const raw = await readLocal(RESOLUTION_KEY);
  resolutionStore = raw && typeof raw === 'object' ? raw : {};
  resolutionStoreLoaded = true;
  return resolutionStore;
}

async function saveResolution(hash, data) {
  const store = await getResolutionStore();
  store[hash] = data;
  const keys = Object.keys(store);
  if (keys.length > RESOLUTION_MAX) {
    keys
      .sort((a, b) => (store[a]?.ts || 0) - (store[b]?.ts || 0))
      .slice(0, keys.length - RESOLUTION_MAX)
      .forEach((key) => delete store[key]);
  }
  await writeLocal(RESOLUTION_KEY, store);
}

async function readCachedResolution(hash) {
  const store = await getResolutionStore();
  const entry = store[hash];
  if (!entry) return null;
  if (Date.now() - (entry.ts || 0) > RESOLUTION_TTL) {
    delete store[hash];
    return null;
  }
  return entry;
}

function cardFromData(data, fallbackMid) {
  const card = data?.card || {};
  return {
    mid: String(card.mid || fallbackMid),
    name: card.name || '',
    face: absUrl(card.face || ''),
    sign: card.sign || '',
    level: Number(card.level_info?.current_level) || 0,
    fans: Number(data?.follower) || 0
  };
}

async function lookupCardIfExists(mid) {
  const key = String(mid ?? '').trim();
  if (!/^\d{1,20}$/.test(key)) return null;
  const cacheKey = `validate:${key}`;
  const cached = memory.get(cacheKey);
  if (cached && Date.now() - cached.ts < CARD_TTL) return cached.data;

  try {
    const data = await fetchJson(`${CARD_URL}?${new URLSearchParams({ mid: key })}`);
    const result = cardFromData(data, key);
    memory.set(cacheKey, { ts: Date.now(), data: result });
    return result;
  } catch (error) {
    if (error?.kind === 'NOT_FOUND') {
      memory.set(cacheKey, { ts: Date.now(), data: null });
      return null;
    }
    return null;
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length).fill(null);
  let index = 0;
  async function run() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current], current);
    }
  }
  const count = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: count }, () => run()));
  return results;
}

async function validateCandidateCards(mids) {
  const unique = [...new Set(mids.map(String))];
  const cards = await mapLimit(unique, 4, (mid) => lookupCardIfExists(mid));
  return cards.filter(Boolean);
}

function sortCandidates(cards) {
  return cards.slice().sort((a, b) => {
    const a16 = a.mid.length === 16 ? 0 : 1;
    const b16 = b.mid.length === 16 ? 0 : 1;
    if (a16 !== b16) return a16 - b16;
    if (a.mid.length !== b.mid.length) return a.mid.length - b.mid.length;
    return a.mid.localeCompare(b.mid);
  });
}

/**
 * 把一个 B 站弹幕 midHash 反查为发送者。
 * - 1–10 位：彩虹表列出候选；
 * - 16 位：先扫描已知号段，找不到时再扫描完整 16 位区间；
 * - 所有候选都通过名片接口确认存在，优先 16 位候选，其次位数更短的候选。
 * 结果持久化到 chrome.storage.local，重复弹幕 / 重复发送者无需再算。
 */
export async function resolveBiliSender(midHashInput) {
  if (!String(midHashInput ?? '').trim()) {
    throw new BiliError('BAD_HASH', '弹幕发送者 hash 格式不正确');
  }
  const hash = normalizeMidHash(midHashInput);
  if (!/^[0-9a-f]{8}$/.test(hash)) {
    throw new BiliError('BAD_HASH', '弹幕发送者 hash 格式不正确');
  }

  const cached = await readCachedResolution(hash);
  if (cached && !(cached.mid && cached.candidates?.length > 1)) return cached;

  await ensureBuvid(false);

  const fast16 = crack16DigitCandidates(hash, { prefixes: await getAll16Prefixes() });
  const oldCandidates = crackMidCandidates(hash, MAX_CRACK_DIGITS).slice(0, 60);
  let validated = await validateCandidateCards([...fast16, ...oldCandidates]);
  let existing16 = validated.filter((card) => card.mid.length === 16);
  let existingOld = validated.filter((card) => card.mid.length <= 10);

  if (!existing16.length && !existingOld.length) {
    // 已知号段里没找到（可能是 2026 年以后的新号段），再扫描完整 16 位区间
    const full16 = crack16DigitCandidates(hash, { full: true });
    validated = await validateCandidateCards(full16);
    existing16 = validated.filter((card) => card.mid.length === 16);
  }

  const candidates = sortCandidates([...existing16, ...existingOld]);
  const primary = candidates.length === 1 ? candidates[0] : null;

  if (primary) {
    const prefix = primary.mid.length === 16 ? primary.mid.slice(0, 5) : '';
    if (prefix) rememberBili16Prefix(prefix);
    const card = memory.get(`validate:${primary.mid}`)?.data;
    if (card) memory.set(`card:${primary.mid}`, { ts: Date.now(), data: card });
  }

  const result = {
    mid: primary?.mid || '',
    name: primary?.name || '',
    face: primary?.face || '',
    sign: primary?.sign || '',
    level: primary?.level || 0,
    fans: primary?.fans || 0,
    candidates: candidates.map((card) => ({
      mid: card.mid,
      name: card.name,
      face: card.face,
      sign: card.sign
    })),
    ts: Date.now()
  };

  await saveResolution(hash, result);
  return result;
}
