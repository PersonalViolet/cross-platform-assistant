import { BiliError } from './bili-api.js';
import { fetchFeed } from './feed.js';
import { fetchBiliDanmaku, fetchBiliUserCard, resolveBiliSender } from './danmaku.js';

/**
 * Service Worker 入口：只负责消息协议和参数校验，具体抓取在 feed.js / danmaku.js。
 *
 * 内容脚本发来 { type: 'bili:feed', uid, offset, force }，
 * 这里统一回 { ok: true, data } 或 { ok: false, error: { kind, message } }。
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  if (
    type !== 'bili:feed' &&
    type !== 'bili:danmaku' &&
    type !== 'bili:user-card' &&
    type !== 'bili:resolve-sender' &&
    type !== 'cpa:open-tab'
  ) {
    return false;
  }

  (async () => {
    try {
      if (type === 'bili:feed') {
        const uid = String(message.uid ?? '').trim();
        if (!/^\d{1,12}$/.test(uid)) {
          throw new BiliError('BAD_UID', 'UID 格式不正确');
        }
        const offset = message.offset ? String(message.offset) : '';
        const data = await fetchFeed(uid, offset, Boolean(message.force));
        sendResponse({ ok: true, data });
        return;
      }

      if (type === 'bili:danmaku') {
        const bvid = String(message.bvid ?? '').trim();
        const aid = String(message.aid ?? '').trim();
        if (bvid && !/^BV[0-9A-Za-z]{10}$/.test(bvid)) {
          throw new BiliError('BAD_VIDEO', '视频 BV 号格式不正确');
        }
        if (!bvid && !/^\d{1,20}$/.test(aid)) {
          throw new BiliError('BAD_VIDEO', '视频 av 号格式不正确');
        }
        const p = Math.max(1, Number(message.p) || 1);
        const data = await fetchBiliDanmaku(
          { bvid, aid: bvid ? '' : aid, p },
          { force: Boolean(message.force) }
        );
        sendResponse({ ok: true, data });
        return;
      }

      if (type === 'bili:resolve-sender') {
        const data = await resolveBiliSender(String(message.midHash ?? '').trim());
        sendResponse({ ok: true, data });
        return;
      }

      if (type === 'cpa:open-tab') {
        let target = null;
        try {
          target = new URL(String(message.url ?? ''));
        } catch {
          target = null;
        }
        if (
          !target ||
          target.protocol !== 'https:' ||
          !(
            target.hostname === 'space.bilibili.com' ||
            (target.hostname === 'www.douyin.com' && target.pathname.startsWith('/user/'))
          )
        ) {
          throw new BiliError('BAD_URL', '不支持打开的链接');
        }
        await chrome.tabs.create({ url: target.href });
        sendResponse({ ok: true, data: { url: target.href } });
        return;
      }

      const data = await fetchBiliUserCard(String(message.mid ?? '').trim());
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
