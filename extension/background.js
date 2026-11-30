'use strict';

const API_URL = 'https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space';
const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav';
const FINGER_URL = 'https://api.bilibili.com/x/frontend/finger/spi';
const BILI_HOME = 'https://www.bilibili.com/';
const FEATURES =
  'itemOpusStyle,listOnlyfans,opusBigCover,onlyfansVote,decorationCard,onlyfansAssetsV2,ugcDeleteBanner';

const CACHE_TTL = 90 * 1000;
const WBI_TTL = 2 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 2;

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52
];

class BiliError extends Error {
  constructor(kind, message, code = null) {
    super(message);
    this.name = 'BiliError';
    this.kind = kind;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// 请求工具
// ---------------------------------------------------------------------------

async function fetchWithTimeout(url, options = {}, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readCookie(name) {
  try {
    return await chrome.cookies.get({ url: BILI_HOME, name });
  } catch {
    return null;
  }
}

async function writeCookie(name, value, { httpOnly = false } = {}) {
  const details = {
    url: BILI_HOME,
    domain: '.bilibili.com',
    name,
    value,
    path: '/',
    secure: true,
    httpOnly,
    sameSite: 'no_restriction',
    expirationDate: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60
  };
  try {
    await chrome.cookies.set(details);
  } catch {
    // 某些 Chrome 版本不允许 domain + url 同时出现，退回 host-only cookie
    delete details.domain;
    await chrome.cookies.set(details);
  }
}

async function ensureBNut() {
  const nut = await readCookie('b_nut');
  if (!nut?.value) {
    await writeCookie('b_nut', String(Math.floor(Date.now() / 1000))).catch(() => {});
  }
}

function makeUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * B 站会用 buvid3 + buvid4 成对做设备指纹校验。
 * 只有 buvid3 时接口经常返回 412 或空列表，成对 cookie 才稳定。
 */
async function fetchBuvidPair() {
  try {
    const res = await fetchWithTimeout(FINGER_URL, { credentials: 'include', cache: 'no-store' });
    const json = await res.json();
    const buvid3 = json?.data?.b_3;
    const buvid4 = json?.data?.b_4;
    if (!buvid3 || !buvid4) return null;
    return { buvid3, buvid4 };
  } catch {
    return null;
  }
}

async function applyBuvidPair(pair) {
  await writeCookie('buvid3', pair.buvid3);
  await writeCookie('buvid4', pair.buvid4);
  await chrome.storage.session.set({ generatedBuvid3: pair.buvid3 });
  await ensureBNut();
}

async function ensureBuvid(force = false) {
  const current3 = await readCookie('buvid3');
  const current4 = await readCookie('buvid4');

  if (!force && current3?.value && current4?.value) {
    await ensureBNut();
    return current3.value;
  }

  const pair = await fetchBuvidPair();
  if (pair) {
    await applyBuvidPair(pair);
    return pair.buvid3;
  }

  // 指纹接口不可用时退回原有 cookie 或本地生成，尽量不阻断请求
  if (current3?.value) {
    await ensureBNut();
    return current3.value;
  }

  const value = `${makeUuid().toUpperCase()}infoc`;
  await writeCookie('buvid3', value);
  await chrome.storage.session.set({ generatedBuvid3: value });
  await ensureBNut();
  return value;
}

async function rotateBuvidIfNeeded() {
  await ensureBuvid(true);
}

// ---------------------------------------------------------------------------
// WBI 签名
// ---------------------------------------------------------------------------

function md5(input) {
  const bytes = new TextEncoder().encode(input);
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLength = bytes.length * 8;
  view.setUint32(padded.length - 8, bitLength >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLength / 4294967296), true);

  const s = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const k = new Int32Array(64);
  for (let i = 0; i < 64; i += 1) {
    k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  }

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const leftRotate = (x, c) => (x << c) | (x >>> (32 - c));

  for (let offset = 0; offset < padded.length; offset += 64) {
    const m = new Int32Array(16);
    for (let i = 0; i < 16; i += 1) {
      m[i] = view.getInt32(offset + i * 4, true);
    }

    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i += 1) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      b = (b + leftRotate((a + f + k[i] + m[g]) | 0, s[(i >> 4) * 4 + (i % 4)])) | 0;
      a = tmp;
    }

    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }

  return [a0, b0, c0, d0]
    .map((n) => {
      let hex = '';
      for (let i = 0; i < 4; i += 1) {
        hex += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
      }
      return hex;
    })
    .join('');
}

function fileStem(url) {
  try {
    const path = new URL(url).pathname;
    const name = path.slice(path.lastIndexOf('/') + 1);
    const dot = name.lastIndexOf('.');
    return dot > -1 ? name.slice(0, dot) : name;
  } catch {
    return '';
  }
}

async function getWbiKeys() {
  try {
    const cached = await chrome.storage.session.get('wbiKeys');
    if (cached.wbiKeys?.keys?.imgKey && Date.now() - cached.wbiKeys.ts < WBI_TTL) {
      return cached.wbiKeys.keys;
    }
  } catch {
    // 忽略缓存异常
  }

  try {
    const res = await fetchWithTimeout(NAV_URL, { credentials: 'include', cache: 'no-store' });
    const json = await res.json();
    const imgUrl = json?.data?.wbi_img?.img_url;
    const subUrl = json?.data?.wbi_img?.sub_url;
    if (!imgUrl || !subUrl) return null;
    const keys = { imgKey: fileStem(imgUrl), subKey: fileStem(subUrl) };
    if (!keys.imgKey || !keys.subKey) return null;
    try {
      await chrome.storage.session.set({ wbiKeys: { ts: Date.now(), keys } });
    } catch {
      // 忽略
    }
    return keys;
  } catch {
    return null;
  }
}

function mixinKey(keys) {
  const raw = `${keys.imgKey}${keys.subKey}`;
  return MIXIN_KEY_ENC_TAB.map((i) => raw[i] || '').join('').slice(0, 32);
}

async function buildQuery(params) {
  const keys = await getWbiKeys();
  if (!keys) return new URLSearchParams(params).toString();

  const wts = String(Math.floor(Date.now() / 1000));
  const all = { ...params, wts };
  const query = Object.keys(all)
    .sort()
    .map((key) => {
      const value = String(all[key]).replace(/[!'()*]/g, '');
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    })
    .join('&');

  return `${query}&w_rid=${md5(query + mixinKey(keys))}`;
}

// ---------------------------------------------------------------------------
// 数据归一化
// ---------------------------------------------------------------------------

function absUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('http://')) return `https://${url.slice(7)}`;
  return url;
}

function textOf(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function imageList(list, urlKey = 'url') {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      const raw = typeof item === 'string' ? item : item?.[urlKey];
      return { url: absUrl(raw) };
    })
    .filter((item) => item.url);
}

function collectImages(major) {
  const opusPics = imageList(major?.opus?.pics);
  const drawPics = imageList(major?.draw?.items, 'src');
  const articleCovers = imageList(major?.article?.covers, 'url').concat(
    imageList(major?.article?.covers)
  );
  const seen = new Set();
  return [...opusPics, ...drawPics, ...articleCovers].filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function normalizeArchive(archive) {
  if (!archive) return null;
  const cover = absUrl(archive.cover);
  const url = absUrl(archive.jump_url);
  if (!archive.title && !cover && !url) return null;
  return {
    title: archive.title || '',
    cover,
    url,
    duration: archive.duration_text || '',
    play: archive.stat?.play || '',
    danmaku: archive.stat?.danmaku || ''
  };
}

function normalizeLive(major) {
  const liveRcmd = major?.live_rcmd;
  if (!liveRcmd) return null;

  let content = null;
  try {
    content = typeof liveRcmd.content === 'string' ? JSON.parse(liveRcmd.content) : liveRcmd.content;
  } catch {
    content = null;
  }

  const play = content?.live_play;
  const common = major?.common;
  if (!play && !common) return null;

  return {
    title: play?.title || common?.title || 'B 站直播',
    cover: absUrl(play?.cover || common?.cover),
    url: absUrl(play?.jump_url || common?.jump_url),
    status: play?.live_status === 1 ? '直播中' : '未开播'
  };
}

function labelFor(itemType, majorType) {
  const type = String(itemType || '').replace('DYNAMIC_TYPE_', '');
  if (type === 'FORWARD') return '转发';
  if (type === 'AV' || majorType === 'MAJOR_TYPE_ARCHIVE' || majorType === 'MAJOR_TYPE_PGC') {
    return '视频';
  }
  if (type === 'DRAW') return '图文';
  if (type === 'ARTICLE' || majorType === 'MAJOR_TYPE_ARTICLE') return '专栏';
  if (type === 'LIVE_RCMD' || majorType === 'MAJOR_TYPE_LIVE_RCMD') return '直播';
  if (type === 'WORD') return '文字';
  if (type === 'MUSIC') return '音频';
  return '动态';
}

function normalizeItem(raw, depth = 0) {
  if (!raw || typeof raw !== 'object') return null;

  const modules = raw.modules || {};
  const author = modules.module_author || {};
  const dynamic = modules.module_dynamic || {};
  const major = dynamic.major || {};
  const majorType = major.type || '';
  const opus = major.opus || null;
  const article = major.article || null;

  const text = textOf(
    dynamic.desc?.text,
    opus?.summary?.text,
    article?.desc,
    major.common?.desc
  );

  const images = collectImages(major);
  const video = normalizeArchive(major.archive) || normalizeArchive(major.pgc);
  const live = normalizeLive(major);

  let articleCard = null;
  if (article) {
    const cover = imageList(article.covers)[0]?.url || '';
    if (article.title || article.desc || cover || article.jump_url) {
      articleCard = {
        title: article.title || '',
        desc: article.desc || '',
        cover,
        url: absUrl(article.jump_url)
      };
    }
  }

  let linkCard = null;
  if (!video && !live && !articleCard && !images.length && major.common) {
    const common = major.common;
    if (common.title || common.cover || common.jump_url) {
      linkCard = {
        title: common.title || common.desc || '',
        cover: absUrl(common.cover),
        url: absUrl(common.jump_url)
      };
    }
  }

  const url =
    absUrl(raw.basic?.jump_url) ||
    absUrl(opus?.jump_url) ||
    absUrl(video?.url) ||
    absUrl(article?.jump_url) ||
    absUrl(major?.pgc?.jump_url) ||
    absUrl(major?.common?.jump_url) ||
    (raw.id_str ? `https://t.bilibili.com/${raw.id_str}` : '');

  const orig = depth === 0 && raw.orig ? normalizeItem(raw.orig, 1) : null;

  return {
    id: String(raw.id_str || ''),
    label: labelFor(raw.type, majorType),
    url,
    pubTime: author.pub_time || '',
    pubTs: Number(author.pub_ts) || 0,
    text,
    topic: dynamic.topic?.name || '',
    images,
    video,
    live,
    article: articleCard,
    link: linkCard,
    orig: orig
      ? {
          authorName: orig.authorName || '',
          authorFace: orig.authorFace || '',
          label: orig.label,
          text: orig.text,
          images: orig.images,
          video: orig.video,
          live: orig.live,
          link: orig.link,
          url: orig.url
        }
      : null,
    stats: {
      like: Number(modules.module_stat?.like?.count) || 0,
      comment: Number(modules.module_stat?.comment?.count) || 0,
      forward: Number(modules.module_stat?.forward?.count) || 0
    },
    authorName: author.name || '',
    authorFace: absUrl(author.face)
  };
}

function normalizeFeed(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const firstAuthor = items[0]?.modules?.module_author || null;
  return {
    author: firstAuthor
      ? {
          name: firstAuthor.name || '',
          face: absUrl(firstAuthor.face),
          mid: firstAuthor.mid ? String(firstAuthor.mid) : ''
        }
      : null,
    items: items.map((item) => normalizeItem(item)).filter(Boolean),
    offset: data?.offset ? String(data.offset) : '',
    hasMore: Boolean(data?.has_more)
  };
}

// ---------------------------------------------------------------------------
// 抓取
// ---------------------------------------------------------------------------

async function requestOnce(uid, offset) {
  const params = { host_mid: String(uid), features: FEATURES };
  if (offset) params.offset = String(offset);

  const query = await buildQuery(params);

  let res;
  try {
    res = await fetchWithTimeout(`${API_URL}?${query}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json, text/plain, */*' }
    });
  } catch (error) {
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

  if (json.code === 0) {
    return normalizeFeed(json.data || {});
  }
  if (json.code === -352 || json.code === -412 || json.code === -799) {
    throw new BiliError('RISK', `B站风控拦截（${json.code}）`, json.code);
  }
  if (json.code === -404) {
    throw new BiliError('NOT_FOUND', '没有找到这个 B 站账号', json.code);
  }
  if (json.code === -400) {
    throw new BiliError('BAD_UID', 'UID 格式有误', json.code);
  }
  throw new BiliError('API', json.message || `B站接口错误（${json.code}）`, json.code);
}

async function cacheGet(key) {
  try {
    const stored = await chrome.storage.session.get(key);
    const value = stored[key];
    if (value && value.data && Date.now() - value.ts < CACHE_TTL) return value.data;
  } catch {
    // 忽略缓存错误
  }
  return null;
}

async function cacheSet(key, data) {
  try {
    await chrome.storage.session.set({ [key]: { ts: Date.now(), data } });
  } catch {
    // 忽略缓存错误
  }
}

async function fetchFeed(uid, offset, force) {
  const cacheKey = `biliFeed:${uid}:${offset || 'first'}`;
  if (!force) {
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;
  }

  await ensureBuvid(false);

  let result = null;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 1) {
      await sleep(400 + Math.floor(Math.random() * 500));
      await rotateBuvidIfNeeded();
    }

    try {
      result = await requestOnce(uid, offset);
    } catch (error) {
      lastError = error;
      if (error.kind === 'RISK' || error.kind === 'NETWORK') continue;
      throw error;
    }

    // 风控有时返回 code=0 但空列表，重试一次再下结论
    if (!offset && result.items.length === 0 && attempt < MAX_ATTEMPTS) {
      lastError = new BiliError('RISK', 'B站返回了空列表', null);
      continue;
    }
    break;
  }

  if (!result) {
    throw lastError || new BiliError('UNKNOWN', '加载失败');
  }

  // 空列表可能只是软风控，不缓存，方便下次打开时重试
  if (result.items.length > 0) {
    await cacheSet(cacheKey, result);
  }
  return result;
}

// ---------------------------------------------------------------------------
// 消息入口
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'bili:feed') return false;

  (async () => {
    try {
      const uid = String(message.uid ?? '').trim();
      if (!/^\d{1,12}$/.test(uid)) {
        throw new BiliError('BAD_UID', 'UID 格式不正确');
      }
      const offset = message.offset ? String(message.offset) : '';
      const data = await fetchFeed(uid, offset, Boolean(message.force));
      sendResponse({ ok: true, data });
    } catch (error) {
      sendResponse({
        ok: false,
        error: {
          kind: error?.kind || 'UNKNOWN',
          message: error?.message || '未知错误'
        }
      });
    }
  })();

  return true;
});
