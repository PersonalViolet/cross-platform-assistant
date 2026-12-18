import { updateRawCrc } from './bili-crc.js';

export { crc32, normalizeMidHash } from './bili-crc.js';
import { normalizeMidHash } from './bili-crc.js';

/**
 * B 站弹幕 midHash → UID（1–10 位）反查。
 *
 * B 站把发送者 UID 的十进制字符串用标准 CRC32 处理，截成 8 位十六进制下发。
 * 这里采用彩虹表/前后缀拆分（思路来自 qianjiachun/bilibili-danmaku-tracker）：
 * - 1–5 位：直接枚举；
 * - 6–10 位：把 UID 拆成「前缀 + 5 位后缀」，预计算后缀 CRC 后只枚举前缀。
 * 相比逐位暴力，10 位 UID 只需要约 9 万次前缀查询。
 */

export const MAX_CRACK_DIGITS = 10;
const RAINBOW_SIZE = 100000;

let rainbow0 = null;
let rainbow1 = null;
let suffixIndex = null;
let baseCrcByDigits = null;

function ensureRainbow() {
  if (rainbow0) return;

  rainbow0 = new Uint32Array(RAINBOW_SIZE);
  for (let i = 0; i < RAINBOW_SIZE; i += 1) {
    const text = String(i);
    let state = 0;
    for (let j = 0; j < text.length; j += 1) {
      // 这里使用数字值 0–9（而不是 ASCII 码），对应的初始状态补偿是 0x30；
      // 好处是 5 位后缀的前导零在 init=0 时不会改变状态，可以直接用数字下标查表。
      state = updateRawCrc(text.charCodeAt(j) - 48, state);
    }
    rainbow0[i] = state;
  }

  rainbow1 = new Uint32Array(RAINBOW_SIZE);
  for (let i = 0; i < RAINBOW_SIZE; i += 1) {
    let state = rainbow0[i];
    for (let j = 0; j < 5; j += 1) state = updateRawCrc(0, state);
    rainbow1[i] = state;
  }

  suffixIndex = new Map();
  for (let i = 0; i < RAINBOW_SIZE; i += 1) {
    const key = rainbow0[i];
    let list = suffixIndex.get(key);
    if (!list) {
      list = [];
      suffixIndex.set(key, list);
    }
    list.push(i);
  }

  baseCrcByDigits = new Uint32Array(MAX_CRACK_DIGITS + 1);
  let state = 0xffffffff;
  for (let digits = 1; digits <= MAX_CRACK_DIGITS; digits += 1) {
    state = updateRawCrc(0x30, state);
    baseCrcByDigits[digits] = state;
  }
}

const candidateCache = new Map();

/**
 * 返回全部匹配的 UID 候选（按位数从短到长）。由于 CRC32 存在碰撞，
 * 一个 hash 可能对应多个 UID；调用方应结合资料接口进一步筛选。
 * @param {string} input 8 位十六进制 midHash
 * @param {number} [maxDigits]
 * @returns {string[]}
 */
export function crackMidCandidates(input, maxDigits = MAX_CRACK_DIGITS) {
  const raw = String(input ?? '').trim();
  if (!raw) return [];
  const normalized = normalizeMidHash(raw).replace(/^0x/, '');
  if (!/^[0-9a-f]{8}$/.test(normalized)) return [];
  const limit = Math.max(1, Math.min(Number(maxDigits) || MAX_CRACK_DIGITS, MAX_CRACK_DIGITS));
  const cacheKey = `${normalized}:${limit}`;
  if (candidateCache.has(cacheKey)) return candidateCache.get(cacheKey).slice();

  ensureRainbow();
  const targetRaw = (Number.parseInt(normalized, 16) ^ 0xffffffff) >>> 0;
  const results = [];

  for (let digits = 1; digits <= limit; digits += 1) {
    const baseCrc = baseCrcByDigits[digits];

    if (digits < 6) {
      const first = 10 ** (digits - 1);
      const last = 10 ** digits;
      for (let uid = first; uid < last; uid += 1) {
        if (((baseCrc ^ rainbow0[uid]) >>> 0) === targetRaw) {
          results.push(String(uid));
        }
      }
      continue;
    }

    const firstPrefix = 10 ** (digits - 6);
    const lastPrefix = 10 ** (digits - 5);
    for (let prefix = firstPrefix; prefix < lastPrefix; prefix += 1) {
      const rem = (targetRaw ^ baseCrc ^ rainbow1[prefix]) >>> 0;
      const suffixes = suffixIndex.get(rem);
      if (!suffixes) continue;
      for (const suffix of suffixes) {
        results.push(String(prefix * 100000 + suffix));
      }
    }
  }

  if (candidateCache.size > 2000) candidateCache.clear();
  candidateCache.set(cacheKey, results);
  return results.slice();
}

/**
 * 兼容旧调用：返回最短候选；找不到返回空串。
 * 注意：这个结果未经资料接口验证，正式功能请使用 crackMidCandidates 并验证。
 */
export function reverseMidHash(input) {
  const candidates = crackMidCandidates(input);
  return candidates.length ? candidates[0] : '';
}
