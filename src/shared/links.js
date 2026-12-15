/**
 * 关联关系存储层（内容脚本与弹窗共用）。
 *
 * 数据格式 v2：
 *   dyBiliMap = {
 *     [douyinSecUid]: {
 *       nickname: string,
 *       updatedAt: number,
 *       platforms: {
 *         bilibili: { id: '546195', updatedAt: number },
 *         xiaohongshu: { id: '…', updatedAt: number }
 *       }
 *     }
 *   }
 *
 * v1 只有 { uid, updatedAt }，读取时自动归一化成 v2（不主动回写，下一次保存时落盘），
 * 所以老用户的关联关系不会丢。
 */

import { PLATFORM_MAP, getPlatform } from './platforms.js';

export const MAP_KEY = 'dyBiliMap';
export const SCHEMA_VERSION = 2;
export const EXPORT_KIND = 'cross-platform-assistant/links';

function now() {
  return Date.now();
}

function clampNickname(value) {
  return String(value ?? '').trim().slice(0, 60);
}

/** 只保留已注册平台、且 ID 能通过该平台校验的条目。 */
function sanitizePlatforms(raw) {
  const result = {};

  if (!raw || typeof raw !== 'object') return result;

  for (const [platformId, entry] of Object.entries(raw)) {
    const platform = getPlatform(platformId);
    if (!platform || platform.id === 'douyin') continue;

    const candidate = typeof entry === 'string' ? entry : entry?.id;
    const parsed = platform.parse(candidate);
    if (!parsed) continue;

    result[platformId] = {
      id: parsed,
      updatedAt: Number(entry?.updatedAt) || now()
    };
  }

  return result;
}

/** 把任意版本的单条记录归一化成 v2；无效记录返回 null。 */
export function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;

  let platforms = sanitizePlatforms(raw.platforms);

  // v1：{ uid, updatedAt }，uid 即 B 站 UID
  if (!raw.platforms && raw.uid != null && raw.uid !== '') {
    const uid = getPlatform('bilibili').parse(raw.uid);
    if (uid) {
      platforms = { bilibili: { id: uid, updatedAt: Number(raw.updatedAt) || now() } };
    }
  }

  if (!Object.keys(platforms).length) return null;

  return {
    nickname: clampNickname(raw.nickname),
    updatedAt: Number(raw.updatedAt) || now(),
    platforms
  };
}

async function readRaw() {
  try {
    const stored = await chrome.storage.local.get(MAP_KEY);
    const raw = stored?.[MAP_KEY];
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

async function writeRaw(map) {
  await chrome.storage.local.set({ [MAP_KEY]: map });
}

/** 读取全部关联，自动归一化并丢弃损坏记录。 */
export async function readMap() {
  const raw = await readRaw();
  const map = {};

  for (const [secUid, entry] of Object.entries(raw)) {
    if (typeof secUid !== 'string' || !secUid) continue;
    const normalized = normalizeEntry(entry);
    if (normalized) map[secUid] = normalized;
  }

  return map;
}

/** 列表页使用：按最近更新时间倒序。 */
export async function listEntries() {
  const map = await readMap();
  return Object.entries(map)
    .map(([secUid, entry]) => ({ secUid, ...entry }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadEntry(secUid) {
  const map = await readMap();
  return map[secUid] || null;
}

/** 覆盖保存一条关联；平台全部为空时删除该条。 */
export async function saveEntry(secUid, { nickname, platforms } = {}) {
  const key = String(secUid ?? '').trim();
  if (!key) throw new Error('缺少抖音 sec_uid');

  const map = await readMap();
  const clean = sanitizePlatforms(platforms);

  if (!Object.keys(clean).length) {
    delete map[key];
    await writeRaw(map);
    return null;
  }

  const entry = {
    nickname: clampNickname(nickname ?? map[key]?.nickname),
    updatedAt: now(),
    platforms: clean
  };

  map[key] = entry;
  await writeRaw(map);
  return entry;
}

/** 只更新一个平台；主要用于面板里的 B 站 UID 设置。 */
export async function setPlatform(secUid, platformId, value, nickname) {
  const platform = getPlatform(platformId);
  if (!platform || platform.id === 'douyin') {
    throw new Error(`不支持的平台：${platformId}`);
  }

  const parsed = platform.parse(value);
  if (!parsed) throw new Error(`${platform.name}：${platform.invalidHint}`);

  const map = await readMap();
  const key = String(secUid ?? '').trim();
  if (!key) throw new Error('缺少抖音 sec_uid');

  const entry = map[key] || {
    nickname: '',
    updatedAt: now(),
    platforms: {}
  };

  entry.platforms[platformId] = { id: parsed, updatedAt: now() };
  entry.updatedAt = now();
  if (nickname != null) entry.nickname = clampNickname(nickname);

  map[key] = entry;
  await writeRaw(map);
  return entry;
}

export async function removePlatform(secUid, platformId) {
  const map = await readMap();
  const entry = map[secUid];
  if (!entry) return null;

  delete entry.platforms[platformId];
  entry.updatedAt = now();

  if (!Object.keys(entry.platforms).length) {
    delete map[secUid];
    await writeRaw(map);
    return null;
  }

  map[secUid] = entry;
  await writeRaw(map);
  return entry;
}

export async function deleteEntry(secUid) {
  const map = await readMap();
  if (!(secUid in map)) return false;

  delete map[secUid];
  await writeRaw(map);
  return true;
}

function linksFromEntry(entry) {
  const links = {};
  for (const [platformId, value] of Object.entries(entry?.platforms || {})) {
    links[platformId] = value.id;
  }
  return links;
}

/**
 * 面板入口用：只要能找到 B 站 UID 就返回，否则视为「未关联」。
 * @returns {Promise<{ uid: string, nickname: string, links: Record<string, string> } | null>}
 */
export async function loadMapping(secUid) {
  const entry = await loadEntry(secUid);
  const uid = entry?.platforms?.bilibili?.id;
  if (!uid) return null;

  return {
    uid,
    nickname: entry.nickname || '',
    links: linksFromEntry(entry)
  };
}

/** 兼容旧调用：设置 B 站 UID。 */
export async function saveMapping(secUid, uid, nickname) {
  return setPlatform(secUid, 'bilibili', uid, nickname);
}

/** 兼容旧调用：解除整条关联（含其他平台链接）。 */
export async function deleteMapping(secUid) {
  return deleteEntry(secUid);
}

export async function exportEntries() {
  return {
    kind: EXPORT_KIND,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    entries: await readMap()
  };
}

/**
 * 导入 JSON。支持完整导出文件，也支持直接传 { secUid: entry } 的裸对象。
 * @returns {Promise<{ added: number, updated: number, skipped: number }>}
 */
export async function importEntries(payload, { merge = true } = {}) {
  const source =
    payload && typeof payload === 'object' && payload.entries && typeof payload.entries === 'object'
      ? payload.entries
      : payload;

  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error('文件格式不正确：缺少 entries');
  }

  const map = merge ? await readMap() : {};
  const stats = { added: 0, updated: 0, skipped: 0 };

  for (const [secUid, raw] of Object.entries(source)) {
    if (!getPlatform('douyin').parse(secUid)) {
      stats.skipped += 1;
      continue;
    }

    const entry = normalizeEntry(raw);
    if (!entry) {
      stats.skipped += 1;
      continue;
    }

    if (map[secUid]) stats.updated += 1;
    else stats.added += 1;
    map[secUid] = entry;
  }

  await writeRaw(map);
  return stats;
}

/** 存储里出现过的平台 ID 数量，用于界面上的小统计。 */
export function countPlatforms(entry) {
  return Object.keys(entry?.platforms || {}).filter((id) => PLATFORM_MAP[id]).length;
}
