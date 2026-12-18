/**
 * CRC32 公共工具：B 站弹幕 midHash 反查会用到标准 CRC32 与 zlib 风格的
 * CRC 拼接（crc(A||B) = shift(crc(A), len(B)) ^ crc(B)）。
 */

export const CRC_POLYNOMIAL = 0xedb88320;

export const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let value = i;
  for (let j = 0; j < 8; j += 1) {
    value = value & 1 ? CRC_POLYNOMIAL ^ (value >>> 1) : value >>> 1;
  }
  CRC_TABLE[i] = value >>> 0;
}

/** 处理一个字节后的 CRC 中间状态。 */
export function updateRawCrc(byte, state) {
  return ((state >>> 8) ^ CRC_TABLE[(state & 0xff) ^ byte]) >>> 0;
}

/** 标准 CRC32（最终异或）。 */
export function crc32(input) {
  const text = typeof input === 'string' ? input : String(input);
  let state = 0xffffffff;
  for (let i = 0; i < text.length; i += 1) {
    state = updateRawCrc(text.charCodeAt(i), state);
  }
  return (state ^ 0xffffffff) >>> 0;
}

const zeroFinalCache = new Map();

function zerosFinal(length) {
  let cached = zeroFinalCache.get(length);
  if (cached !== undefined) return cached;
  let state = 0xffffffff;
  for (let i = 0; i < length; i += 1) state = updateRawCrc(0, state);
  cached = (state ^ 0xffffffff) >>> 0;
  zeroFinalCache.set(length, cached);
  return cached;
}

/** 计算 CRC(A || zeros(length)) ^ CRC(zeros(length))，即拼接时的前缀平移。 */
export function shiftCrc(crc, length) {
  const value = crc >>> 0;
  if (!length) return value;
  let state = (value ^ 0xffffffff) >>> 0;
  for (let i = 0; i < length; i += 1) state = updateRawCrc(0, state);
  return (((state ^ 0xffffffff) >>> 0) ^ zerosFinal(length)) >>> 0;
}

/** zlib 风格拼接：crc(A || B)，长度单位为字节。 */
export function crcCombine(crcA, crcB, lengthB) {
  return ((shiftCrc(crcA, lengthB) ^ (crcB >>> 0)) >>> 0);
}

export function normalizeMidHash(input) {
  return String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/^0x/, '')
    .padStart(8, '0');
}
