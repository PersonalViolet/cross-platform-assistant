import { crc32, normalizeMidHash, shiftCrc } from './bili-crc.js';

/**
 * B 站 16 位 UID 的 CRC32 反查（尽量还原）。
 *
 * 16 位 UID 只出现在长度为 1000 的区间里：
 *   UID = 3461562035603456 + k * 2^21 + j（0 <= j < 1000）
 * 因此在 16 位十进制空间里可以用「前 9 位 + 后 7 位」做 MITM：
 * 预计算所有 7 位后缀的 CRC，然后枚举高 9 位，检查 CRC 是否命中并落在区间内。
 *
 * 为了控制首屏耗时，优先只扫描已知的 5 位号段前缀（见 DEFAULT_16_PREFIXES）；
 * 只有显式要求 full 时才扫描完整区间。低 7 位查找表约 64 MB，只在首次需要时构建。
 */

export const UID16_BASE = 3461562035603456;
export const UID16_STEP = 2097152;
export const UID16_MAX = 3900000000000000;
export const UID16_MIN = UID16_BASE;

/** 社区观测到的 16 位 UID 5 位号段（含 2026 年新增 374xx 区间）。 */
export const DEFAULT_16_PREFIXES = Array.from(
  new Set([
    34615, 34930, 34931, 34932, 34943, 35371, 35463, 35465, 35466, 35467, 35468,
    35469, 36323, 36909, 37069, 37070,
    ...Array.from({ length: 50 }, (_, index) => 37450 + index)
  ])
).sort((a, b) => a - b);

const LOW_DIGITS = 7;
const LOW_LIMIT = 10 ** LOW_DIGITS;
const BUCKET_BITS = 20;
const BUCKET_SHIFT = 32 - BUCKET_BITS;
const BUCKET_COUNT = 1 << BUCKET_BITS;
const BUCKET_MASK = 0xffff;

let lowTable = null;
let crc4 = null;
let crc5 = null;
let term4 = null;
let term5 = null;

function buildCrcDigits(count) {
  const size = 10 ** count;
  const table = new Uint32Array(size);
  const width = count;
  for (let i = 0; i < size; i += 1) {
    table[i] = crc32(String(i).padStart(width, '0'));
  }
  return table;
}

function ensureLowTable() {
  if (lowTable) return lowTable;

  if (!crc4) crc4 = buildCrcDigits(4);
  if (!crc5) crc5 = buildCrcDigits(5);
  if (!term4) {
    term4 = new Uint32Array(crc4.length);
    for (let i = 0; i < crc4.length; i += 1) term4[i] = shiftCrc(crc4[i], LOW_DIGITS);
  }
  if (!term5) {
    term5 = new Uint32Array(crc5.length);
    for (let i = 0; i < crc5.length; i += 1) term5[i] = shiftCrc(crc5[i], LOW_DIGITS);
  }

  const crc2 = buildCrcDigits(2);
  const prefixShift = new Uint32Array(100);
  for (let i = 0; i < 100; i += 1) prefixShift[i] = shiftCrc(crc2[i], 5);

  const offsets = new Uint32Array(BUCKET_COUNT + 1);
  for (let p = 0; p < 100; p += 1) {
    const base = prefixShift[p];
    for (let s = 0; s < 100000; s += 1) {
      const crc = (base ^ crc5[s]) >>> 0;
      offsets[(crc >>> BUCKET_SHIFT) + 1] += 1;
    }
  }
  for (let i = 1; i <= BUCKET_COUNT; i += 1) offsets[i] += offsets[i - 1];

  const cursor = offsets.slice(0, BUCKET_COUNT);
  const crcLow = new Uint16Array(LOW_LIMIT);
  const lowVals = new Uint32Array(LOW_LIMIT);
  for (let p = 0; p < 100; p += 1) {
    const base = prefixShift[p];
    const valueBase = p * 100000;
    for (let s = 0; s < 100000; s += 1) {
      const crc = (base ^ crc5[s]) >>> 0;
      const bucket = crc >>> BUCKET_SHIFT;
      const pos = cursor[bucket];
      cursor[bucket] = pos + 1;
      crcLow[pos] = crc & BUCKET_MASK;
      lowVals[pos] = valueBase + s;
    }
  }

  lowTable = { offsets, crcLow, lowVals };
  return lowTable;
}

function isValidInterval(n) {
  if (n < UID16_MIN || n > UID16_MAX) return false;
  const diff = n - UID16_BASE;
  return diff - Math.floor(diff / UID16_STEP) * UID16_STEP < 1000;
}

function collectMatches(highValue, requiredLow, candidates, seen, limit) {
  const { offsets, crcLow, lowVals } = lowTable;
  const bucket = requiredLow >>> BUCKET_SHIFT;
  const start = offsets[bucket];
  const end = offsets[bucket + 1];
  const lowBits = requiredLow & BUCKET_MASK;
  for (let i = start; i < end; i += 1) {
    if (crcLow[i] !== lowBits) continue;
    const n = highValue * LOW_LIMIT + lowVals[i];
    if (!isValidInterval(n) || seen.has(n)) continue;
    if (candidates.length >= limit) return;
    seen.add(n);
    candidates.push(n);
  }
}

function scanPrefixes(target, prefixes, candidates, seen, limit) {
  const terms = term4;
  for (const rawPrefix of prefixes) {
    const prefix = Number(rawPrefix);
    if (!Number.isInteger(prefix) || prefix < 10000 || prefix > 99999) continue;
    const base = shiftCrc(crc32(String(prefix)), 11);
    const highBase = prefix * 10000;
    for (let t = 0; t < 10000; t += 1) {
      const required = (target ^ base ^ terms[t]) >>> 0;
      collectMatches(highBase + t, required, candidates, seen, limit);
      if (candidates.length >= limit) return;
    }
  }
}

function scanFullRange(target, candidates, seen, limit) {
  const highMin = Math.floor(UID16_MIN / LOW_LIMIT);
  const highMax = Math.floor(UID16_MAX / LOW_LIMIT);

  for (let p4 = Math.floor(highMin / 100000); p4 <= Math.floor(highMax / 100000); p4 += 1) {
    const base = shiftCrc(crc32(String(p4)), 12);
    const highPrefix = p4 * 100000;
    for (let s5 = 0; s5 < 100000; s5 += 1) {
      const high = highPrefix + s5;
      if (high < highMin || high > highMax) continue;
      const required = (target ^ base ^ term5[s5]) >>> 0;
      collectMatches(high, required, candidates, seen, limit);
      if (candidates.length >= limit) return;
    }
  }
}

/**
 * 反查 16 位 UID 候选。默认只扫描已知号段（很快）；full=true 时扫描完整区间。
 * @param {string} input
 * @param {{ prefixes?: number[] | null, full?: boolean, limit?: number }} [options]
 * @returns {string[]}
 */
export function crack16DigitCandidates(input, options = {}) {
  const raw = String(input ?? '').trim();
  if (!raw) return [];
  const normalized = normalizeMidHash(raw);
  if (!/^[0-9a-f]{8}$/.test(normalized)) return [];

  ensureLowTable();
  const target = Number.parseInt(normalized, 16) >>> 0;
  const limit = Math.max(1, Math.min(Number(options.limit) || 200, 2000));
  const prefixes = options.prefixes && options.prefixes.length
    ? options.prefixes
    : options.full
      ? null
      : DEFAULT_16_PREFIXES;

  const candidates = [];
  const seen = new Set();
  if (prefixes) scanPrefixes(target, prefixes, candidates, seen, limit);
  else scanFullRange(target, candidates, seen, limit);
  candidates.sort((a, b) => a - b);
  return candidates.map((value) => String(value));
}

export function isLikely16DigitUid(value) {
  const text = String(value ?? '');
  if (!/^\d{16}$/.test(text)) return false;
  const n = Number(text);
  return Number.isSafeInteger(n) && isValidInterval(n);
}
