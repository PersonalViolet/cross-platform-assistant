import { fetchWithTimeout } from './request.js';
import { readSession, writeSession } from './session.js';

export const BILI_HOME = 'https://www.bilibili.com/';
export const FINGER_URL = 'https://api.bilibili.com/x/frontend/finger/spi';

/**
 * B 站会用 buvid3 + buvid4 成对做设备指纹校验。
 * 只有 buvid3 时接口经常返回 412 或空列表，成对 cookie 才稳定。
 */

export async function readCookie(name) {
  try {
    return await chrome.cookies.get({ url: BILI_HOME, name });
  } catch {
    return null;
  }
}

export async function writeCookie(name, value, { httpOnly = false } = {}) {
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

export async function ensureBNut() {
  const nut = await readCookie('b_nut');
  if (!nut?.value) {
    await writeCookie('b_nut', String(Math.floor(Date.now() / 1000))).catch(() => {});
  }
}

export function makeUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function fetchBuvidPair() {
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

export async function applyBuvidPair(pair) {
  await writeCookie('buvid3', pair.buvid3);
  await writeCookie('buvid4', pair.buvid4);
  await writeSession('generatedBuvid3', pair.buvid3);
  await ensureBNut();
}

export async function ensureBuvid(force = false) {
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
  await writeSession('generatedBuvid3', value);
  await ensureBNut();
  return value;
}

/** 风控重试前换一组指纹。 */
export async function rotateBuvid() {
  await ensureBuvid(true);
}
