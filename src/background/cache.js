import { readSession, writeSession } from './session.js';

/** 动态列表缓存 90 秒：同一博主重复打开面板时不再打接口。 */
export const CACHE_TTL = 90 * 1000;

export async function readCachedFeed(key) {
  const value = await readSession(key);
  if (value?.data && Date.now() - value.ts < CACHE_TTL) return value.data;
  return null;
}

export async function writeCachedFeed(key, data) {
  await writeSession(key, { ts: Date.now(), data });
}
