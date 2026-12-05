import { BiliError, requestOnce } from './bili-api.js';
import { readCachedFeed, writeCachedFeed } from './cache.js';
import { ensureBuvid, rotateBuvid } from './cookies.js';
import { sleep } from './request.js';

const MAX_ATTEMPTS = 2;

/**
 * 拉取一页动态，带缓存、指纹兜底和风控重试。
 * @param {string} uid
 * @param {string} [offset]
 * @param {boolean} [force] 跳过缓存
 */
export async function fetchFeed(uid, offset, force) {
  const cacheKey = `biliFeed:${uid}:${offset || 'first'}`;
  if (!force) {
    const cached = await readCachedFeed(cacheKey);
    if (cached) return cached;
  }

  await ensureBuvid(false);

  let result = null;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 1) {
      await sleep(400 + Math.floor(Math.random() * 500));
      await rotateBuvid();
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
    await writeCachedFeed(cacheKey, result);
  }
  return result;
}
