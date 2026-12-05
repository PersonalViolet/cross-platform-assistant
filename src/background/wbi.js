import { md5 } from './md5.js';

/** B 站 WBI 签名的字符重排表。 */
export const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
  61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52
];

/**
 * 把 imgKey + subKey 按重排表混拼成 32 位的 mixin key。
 * @param {{ imgKey: string, subKey: string }} keys
 */
export function mixinKey(keys) {
  const raw = `${keys.imgKey}${keys.subKey}`;
  return MIXIN_KEY_ENC_TAB.map((i) => raw[i] || '').join('').slice(0, 32);
}

/**
 * 生成带 wts / w_rid 的查询串。参数按 key 排序，值会去掉 WBI 不接受的字符。
 * @param {Record<string, unknown>} params
 * @param {{ imgKey: string, subKey: string }} keys
 * @param {number} [wts] 秒级时间戳，测试时可注入
 * @returns {string}
 */
export function signedQuery(params, keys, wts = Math.floor(Date.now() / 1000)) {
  const all = { ...params, wts: String(wts) };
  const query = Object.keys(all)
    .sort()
    .map((key) => {
      const value = String(all[key]).replace(/[!'()*]/g, '');
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    })
    .join('&');

  return `${query}&w_rid=${md5(query + mixinKey(keys))}`;
}

/**
 * 拿不到 WBI key 时的降级路径：只做普通 URL 编码。
 * @param {Record<string, unknown>} params
 */
export function plainQuery(params) {
  return new URLSearchParams(params).toString();
}
