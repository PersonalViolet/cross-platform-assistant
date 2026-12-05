/**
 * 纯 JS 的 MD5 实现。
 *
 * Service Worker 里没有 Node 的 crypto.createHash，而 B 站 WBI 签名需要 MD5，
 * 所以这里保留一份无依赖实现。逻辑与重构前完全一致，只是改成了 ES 模块。
 */

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

const K = new Int32Array(64);
for (let i = 0; i < 64; i += 1) {
  K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
}

const leftRotate = (x, c) => (x << c) | (x >>> (32 - c));

/**
 * @param {string} input UTF-8 字符串
 * @returns {string} 32 位小写十六进制
 */
export function md5(input) {
  const bytes = new TextEncoder().encode(input);
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLength = bytes.length * 8;
  view.setUint32(padded.length - 8, bitLength >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLength / 4294967296), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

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
      b = (b + leftRotate((a + f + K[i] + m[g]) | 0, S[(i >> 4) * 4 + (i % 4)])) | 0;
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
