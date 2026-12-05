import { fetchWithTimeout } from './request.js';
import { readSession, writeSession } from './session.js';
import { plainQuery, signedQuery } from './wbi.js';
import { normalizeFeed } from './normalize.js';

export const API_URL = 'https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space';
export const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav';
export const FEATURES =
  'itemOpusStyle,listOnlyfans,opusBigCover,onlyfansVote,decorationCard,onlyfansAssetsV2,ugcDeleteBanner';

const WBI_TTL = 2 * 60 * 60 * 1000;

export class BiliError extends Error {
  constructor(kind, message, code = null) {
    super(message);
    this.name = 'BiliError';
    this.kind = kind;
    this.code = code;
  }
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

/** 取 WBI 签名用的 imgKey / subKey，结果在 session storage 里缓存 2 小时。 */
export async function getWbiKeys() {
  const cached = await readSession('wbiKeys');
  if (cached?.keys?.imgKey && Date.now() - cached.ts < WBI_TTL) {
    return cached.keys;
  }

  try {
    const res = await fetchWithTimeout(NAV_URL, { credentials: 'include', cache: 'no-store' });
    const json = await res.json();
    const imgUrl = json?.data?.wbi_img?.img_url;
    const subUrl = json?.data?.wbi_img?.sub_url;
    if (!imgUrl || !subUrl) return null;
    const keys = { imgKey: fileStem(imgUrl), subKey: fileStem(subUrl) };
    if (!keys.imgKey || !keys.subKey) return null;
    await writeSession('wbiKeys', { ts: Date.now(), keys });
    return keys;
  } catch {
    return null;
  }
}

/** 组装请求参数；拿不到 WBI key 时退化为不签名请求。 */
export async function buildQuery(params) {
  const keys = await getWbiKeys();
  if (!keys) return plainQuery(params);
  return signedQuery(params, keys);
}

/**
 * 请求一页动态。成功返回归一化后的 feed，失败抛出带 kind 的 BiliError，
 * 由上层决定是否重试。
 */
export async function requestOnce(uid, offset) {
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
