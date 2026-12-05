import { BiliError } from './bili-api.js';
import { fetchFeed } from './feed.js';

/**
 * Service Worker 入口：只负责消息协议和参数校验，具体抓取在 feed.js。
 *
 * 内容脚本发来 { type: 'bili:feed', uid, offset, force }，
 * 这里统一回 { ok: true, data } 或 { ok: false, error: { kind, message } }。
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'bili:feed') return false;

  (async () => {
    try {
      const uid = String(message.uid ?? '').trim();
      if (!/^\d{1,12}$/.test(uid)) {
        throw new BiliError('BAD_UID', 'UID 格式不正确');
      }
      const offset = message.offset ? String(message.offset) : '';
      const data = await fetchFeed(uid, offset, Boolean(message.force));
      sendResponse({ ok: true, data });
    } catch (error) {
      sendResponse({
        ok: false,
        error: {
          kind: error?.kind || 'UNKNOWN',
          message: error?.message || '未知错误'
        }
      });
    }
  })();

  return true;
});
