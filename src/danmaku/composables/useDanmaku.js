import { crc32 } from '../../background/bili-crc.js';
import { reactive } from 'vue';
import {
  DANMAKU_MESSAGE_SOURCE,
  normalizeDouyinDanmaku,
  parseDouyinVideoId
} from '../../shared/danmaku.js';
import {
  describeDanmakuError,
  friendlyDanmakuError,
  openTab,
  requestBiliDanmaku,
  requestBiliSender,
  requestBiliUserCard
} from '../lib/messaging.js';

/**
 * 弹幕发送者面板的唯一状态源。
 *
 * - B 站：打开面板时向后台请求视频弹幕；点击「查看用户」时按 midHash 延迟反查发送者。
 * - 抖音：主世界 hook 在页面请求弹幕接口时把响应转发进来，这里按视频合并去重；
 *   用户主页通过 hook 在页面上下文里请求抖音用户资料换取 sec_uid。
 */
export const state = reactive({
  context: null,
  contextKey: '',
  pageTitle: '',
  isOpen: false,
  loading: false,
  errorText: '',
  hint: false,
  items: [],
  video: null,
  filterSender: '',
  query: '',
  senderCard: null,
  senderLoading: false,
  hover: {
    visible: false,
    platform: '',
    x: 0,
    y: 0,
    midHash: '',
    dmid: '',
    userId: '',
    uid: '',
    ctime: 0,
    text: '',
    busy: false,
    error: ''
  }
});

/** 一个 midHash 可能命中多个真实账号（CRC32 碰撞），多候选时让用户选择。 */
export const picker = reactive({
  open: false,
  candidates: [],
  error: ''
});

let seq = 0;
let cardSeq = 0;
let hintTimer = null;
let hoverHideTimer = null;
let contextKey = '';
let douyinRequestSeq = 0;

/** 抖音弹幕缓存：每个视频保留一份，切换视频后再回来不用重新等页面请求。 */
const douyinCache = new Map();
/** 抖音数字用户 ID → 用户资料（sec_uid / 昵称 / 头像）。 */
const douyinUserCache = new Map();
/** requestId → Promise。 */
const douyinPending = new Map();
/** 同一用户正在查询中的 Promise。 */
const douyinInFlight = new Map();

/** B 站 midHash → 后台反查结果。 */
const biliResolutionCache = new Map();
const biliResolutionPending = new Map();

function keyForContext(ctx) {
  if (!ctx) return '';
  if (ctx.platform === 'douyin') return `douyin:${ctx.id}`;
  return `bilibili:${ctx.bvid || `av${ctx.aid}`}:p${ctx.p || 1}`;
}

function normalizeHash(value) {
  const text = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^0x/, '');
  if (!/^[0-9a-f]{1,8}$/.test(text)) return '';
  return text.padStart(8, '0');
}

function clearHintTimer() {
  if (hintTimer) {
    clearTimeout(hintTimer);
    hintTimer = null;
  }
}

function clearHoverTimer() {
  if (hoverHideTimer) {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = null;
  }
}

function hideHoverNow() {
  clearHoverTimer();
  state.hover.visible = false;
  state.hover.busy = false;
  state.hover.error = '';
}

export function hideHover() {
  hideHoverNow();
}

export function scheduleHideHover(delay = 280) {
  clearHoverTimer();
  hoverHideTimer = setTimeout(() => {
    hoverHideTimer = null;
    state.hover.visible = false;
    state.hover.busy = false;
    state.hover.error = '';
  }, delay);
}

export function keepHover() {
  clearHoverTimer();
}

function resetData() {
  state.pageTitle = '';
  state.loading = false;
  state.errorText = '';
  state.hint = false;
  state.items = [];
  state.video = null;
  state.filterSender = '';
  state.query = '';
  state.senderCard = null;
  state.senderLoading = false;
  cardSeq += 1;
  hideHoverNow();
  picker.open = false;
  picker.candidates = [];
  picker.error = '';
}

/** 页面 SPA 路由切换时调用；同一个视频重复调用不会重置状态。 */
export function setContext(nextContext) {
  const nextKey = keyForContext(nextContext);
  if (nextKey === contextKey) return;

  contextKey = nextKey;
  seq += 1;
  clearHintTimer();

  state.context = nextContext ? { ...nextContext } : null;
  state.contextKey = nextKey;
  state.isOpen = false;
  resetData();

  if (nextContext?.platform === 'douyin') {
    // 主世界 hook 收到该消息后会把已捕获的弹幕响应重新发一遍
    window.postMessage({ source: DANMAKU_MESSAGE_SOURCE, type: 'request' }, '*');
    hintTimer = setTimeout(() => {
      if (contextKey === nextKey && !state.items.length) state.hint = true;
    }, 5000);
  }
}

export function openPanel() {
  if (!state.context) return;
  state.isOpen = true;
  state.pageTitle = typeof document !== 'undefined' ? document.title : '';

  if (state.context.platform === 'bilibili') {
    if (!state.items.length && !state.loading) loadBilibili();
  } else {
    window.postMessage({ source: DANMAKU_MESSAGE_SOURCE, type: 'request' }, '*');
  }
}

export function closePanel() {
  state.isOpen = false;
  state.loading = false;
  seq += 1;
  cardSeq += 1;
}

async function loadBilibili(force = false) {
  const ctx = state.context;
  if (!ctx || ctx.platform !== 'bilibili' || state.loading) return;

  const seqAtStart = ++seq;
  const key = contextKey;
  state.loading = true;
  state.errorText = '';

  try {
    const data = await requestBiliDanmaku(ctx, force);
    if (seqAtStart !== seq || contextKey !== key) return;
    state.video = data.video || null;
    state.items = Array.isArray(data.items) ? data.items : [];
    state.hint = !state.items.length;
  } catch (error) {
    if (seqAtStart !== seq || contextKey !== key) return;
    state.errorText = describeDanmakuError(error);
  } finally {
    if (seqAtStart === seq) state.loading = false;
  }
}

export function refreshDanmaku() {
  if (!state.context) return;
  if (state.context.platform === 'bilibili') {
    loadBilibili(true);
  } else {
    state.errorText = '';
    window.postMessage({ source: DANMAKU_MESSAGE_SOURCE, type: 'request' }, '*');
  }
}

function mergeDouyinItems(awemeId, rawItems) {
  if (!awemeId || !rawItems.length) return;

  let cache = douyinCache.get(awemeId);
  if (!cache) {
    cache = new Map();
    douyinCache.set(awemeId, cache);
    if (douyinCache.size > 8) {
      const oldest = douyinCache.keys().next().value;
      douyinCache.delete(oldest);
    }
  }

  for (const item of rawItems) {
    if (item.awemeId && item.awemeId !== awemeId) continue;
    const key = item.id || `${item.progress}:${item.content}:${item.userId}`;
    const senderKey = item.userId ? `douyin:${item.userId}` : 'unknown';
    cache.set(key, { ...item, senderKey });
  }

  if (state.context?.platform === 'douyin' && state.context.id === awemeId) {
    state.items = [...cache.values()].sort(
      (a, b) => a.progress - b.progress || a.ctime - b.ctime
    );
    state.hint = false;
    clearHintTimer();
  }
}

/* -------------------------------------------------------------------------
 * B 站发送者反查
 * ------------------------------------------------------------------------- */

export async function resolveBiliHash(midHash, { force = false } = {}) {
  const hash = normalizeHash(midHash);
  if (!hash) throw new Error('弹幕发送者 hash 格式不正确');
  if (!force && biliResolutionCache.has(hash)) return biliResolutionCache.get(hash);
  if (biliResolutionPending.has(hash)) return biliResolutionPending.get(hash);

  const promise = requestBiliSender(hash)
    .then((result) => {
      biliResolutionCache.set(hash, result);
      return result;
    })
    .finally(() => {
      biliResolutionPending.delete(hash);
    });
  biliResolutionPending.set(hash, promise);
  return promise;
}

function spaceUrl(mid) {
  return `https://space.bilibili.com/${encodeURIComponent(mid)}`;
}

async function viewBiliSender(midHash, uname = '') {
  const context = state.contextKey;
  const result = await resolveBiliHash(midHash);
  if (context !== state.contextKey) return;
  // A hash match is never proof of authorship, even for a single card.
  const candidates = Array.isArray(result.candidates) ? [...result.candidates] : [];
  if (!candidates.length) throw new Error('未找到匹配的候选账号');
  if (uname) candidates.sort((a, b) => Number(b.name === uname) - Number(a.name === uname));
  picker.candidates = candidates;
  picker.error = '';
  picker.open = true;
}

export async function openPickedCandidate(mid) {
  picker.open = false;
  picker.candidates = [];
  await openTab(spaceUrl(mid));
}

export function closePicker() {
  picker.open = false;
  picker.candidates = [];
  picker.error = '';
}

/* -------------------------------------------------------------------------
 * 抖音用户资料（数字 UID → sec_uid）
 * ------------------------------------------------------------------------- */

function applyDouyinUser(uid, user) {
  for (const item of state.items) {
    if (item.platform === 'bilibili' || String(item.userId || '') !== String(uid)) continue;
    if (!item.userName) item.userName = user.nickname || '';
    if (!item.userAvatar) item.userAvatar = user.avatar || '';
    if (!item.userSecUid) item.userSecUid = user.secUid || '';
  }
}

export function resolveDouyinUser(uid) {
  const key = String(uid ?? '').trim();
  if (!/^\d{1,25}$/.test(key)) return Promise.reject(new Error('用户 ID 格式不正确'));
  if (douyinUserCache.has(key)) return Promise.resolve(douyinUserCache.get(key));
  if (douyinInFlight.has(key)) return douyinInFlight.get(key);

  const requestId = `douyin-user-${++douyinRequestSeq}-${Date.now()}`;
  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      douyinPending.delete(requestId);
      douyinInFlight.delete(key);
      reject(new Error('查询用户超时，请刷新页面后重试'));
    }, 8000);

    douyinPending.set(requestId, {
      uid: key,
      resolve: (user) => {
        clearTimeout(timer);
        douyinUserCache.set(key, user);
        applyDouyinUser(key, user);
        resolve(user);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      }
    });

    window.postMessage(
      {
        source: DANMAKU_MESSAGE_SOURCE,
        type: 'douyin-user-request',
        payload: { requestId, uid: key }
      },
      '*'
    );
  }).finally(() => {
    douyinInFlight.delete(key);
  });

  douyinInFlight.set(key, promise);
  return promise;
}

async function viewDouyinSender(userId) {
  const uid = String(userId ?? '').trim();
  if (!uid) throw new Error('这条弹幕没有返回发送者用户 ID');
  const user = await resolveDouyinUser(uid);
  if (!user?.secUid) throw new Error('没有找到这个抖音用户');
  await openTab(`https://www.douyin.com/user/${encodeURIComponent(user.secUid)}`);
}

/* -------------------------------------------------------------------------
 * 悬停弹幕 → 查看用户
 * ------------------------------------------------------------------------- */

function showBiliHover(payload) {
  if (state.context?.platform !== 'bilibili') return;
  const midHash = normalizeHash(payload.midHash);
  const uid = String(payload.uid || '');
  const validUid = /^[1-9]\d{0,19}$/.test(uid) &&
    (!midHash || crc32(uid) === parseInt(midHash, 16));
  if (!midHash && !validUid) return;
  state.hover.uname = String(payload.uname || '').trim();
  state.hover.uid = validUid ? uid : '';
  clearHoverTimer();
  state.hover.visible = true;
  state.hover.platform = 'bilibili';
  state.hover.x = Number(payload.x) || 0;
  state.hover.y = Number(payload.y) || 0;
  state.hover.midHash = midHash;
  state.hover.dmid = String(payload.dmid || payload.idStr || '');
  state.hover.userId = '';
  state.hover.ctime = Number(payload.ctime) || 0;
  state.hover.text = String(payload.text || '');
  state.hover.busy = false;
  state.hover.error = '';
}

function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function feedVideoId(element) {
  const card = element.closest?.('[data-aweme-id], [data-item-id], [data-video-id], [id^="video_"], [data-e2e="feed-active-video"]');
  const data = card?.dataset;
  for (const id of [data?.awemeId, data?.itemId, data?.videoId, card?.id?.replace(/^video_/, '')]) {
    if (/^\d{5,25}$/.test(id)) return id;
  }
  const link = card?.querySelector?.('a[href*="/video/"], a[href*="modal_id="]');
  return link ? parseDouyinVideoId(link.href) : '';
}

function findDouyinDanmakuAt(clientX, clientY) {
  const containers = document.querySelectorAll(
    '.danmu, .danmaku, .xgplayer-danmu, xg-danmu, [data-e2e="video-danmaku"], [class*="danmu-item"], [class*="danmaku-item"], [data-danmaku-id], [data-danmu-id]'
  );
  let best = null;
  let bestArea = Infinity;
  const consider = (element) => {
    if (!element || !element.isConnected) return;
    const text = normalizeText(element.textContent);
    if (!text) return;
    const rect = element.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return;
    }
    const area = rect.width * rect.height;
    if (area < bestArea) {
      const data = element.closest?.('[data-danmaku-id], [data-danmu-id]')?.dataset;
      best = { text, id: data?.danmakuId || data?.danmuId || '', element };
      bestArea = area;
    }
  };

  for (const container of containers) {
    const rect = container.getBoundingClientRect();
    if (rect.width && rect.height && (clientX < rect.left || clientX > rect.right ||
        clientY < rect.top || clientY > rect.bottom)) continue;
    if (!container.childElementCount) consider(container);
    for (const element of container.querySelectorAll('*')) {
      if (!element.childElementCount || element.firstChild?.nodeType === 3) consider(element);
    }
  }
  return best;
}

function* feedItems(id) {
  if (id) {
    yield* douyinCache.get(id)?.values() || [];
    return;
  }
  for (const cache of douyinCache.values()) yield* cache.values();
}

function findDouyinItemForHover(hit, clientX, clientY) {
  const feed = state.context.feed;
  if (!feed && hit.id) return state.items.find(item => item.id === hit.id);
  const videos = [...document.querySelectorAll('video')];
  const video = hit.element.closest?.('.xgplayer, [data-e2e="feed-active-video"]')?.querySelector?.('video') || videos.find(element => {
    const rect = element.getBoundingClientRect?.();
    return rect && clientX >= rect.left && clientX <= rect.right &&
      clientY >= rect.top && clientY <= rect.bottom;
  }) || videos.find(element => !element.paused) || videos[0];
  let items = state.items;
  if (feed) {
    const id = feedVideoId(hit.element) || (video && feedVideoId(video));
    // 推荐流会预加载相邻视频，不能直接使用最后收到的响应。
    items = feedItems(id);
    if (hit.id) {
      for (const item of items) if (item.id === hit.id) return item;
      return null;
    }
  }
  if (!Number.isFinite(video?.currentTime)) return null;
  const now = video.currentTime * 1000;
  let match = null;
  for (const item of items) {
    const age = now - item.progress;
    if (age < 0 || age > 15000 || normalizeText(item.content) !== hit.text) continue;
    if (match && match.userId !== item.userId) {
      return { content: hit.text, ambiguous: true };
    }
    match = item;
  }
  return match;
}

let dyHoverFrame = null;
let dyLastEvent = null;
let dyLastHoverKey = '';

function checkDouyinHover() {
  dyHoverFrame = null;
  const event = dyLastEvent;
  if (!event || state.context?.platform !== 'douyin') return;
  if (event.target?.id === 'dy-bili-danmaku-host') return;

  const hit = findDouyinDanmakuAt(event.clientX, event.clientY);
  if (!hit) {
    if (dyLastHoverKey) {
      dyLastHoverKey = '';
      scheduleHideHover(380);
    }
    return;
  }

  const item = findDouyinItemForHover(hit, event.clientX, event.clientY);
  if (!item) {
    if (dyLastHoverKey) {
      dyLastHoverKey = '';
      scheduleHideHover(380);
    }
    return;
  }

  const key = item.id || `${item.progress}:${item.content}:${item.userId}`;
  if (key === dyLastHoverKey && state.hover.visible) return;
  dyLastHoverKey = key;
  clearHoverTimer();
  state.hover.visible = true;
  state.hover.platform = 'douyin';
  state.hover.x = event.clientX;
  state.hover.y = event.clientY;
  state.hover.midHash = '';
  state.hover.dmid = '';
  state.hover.uid = '';
  state.hover.ambiguous = Boolean(item.ambiguous);
  state.hover.userId = String(item.userId || '');
  state.hover.ctime = Number(item.ctime) || 0;
  state.hover.text = item.content;
  state.hover.busy = false;
  state.hover.error = '';
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', handleWindowMessage);
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'mousemove',
    (event) => {
      if (state.context?.platform !== 'douyin') return;
      dyLastEvent = event;
      if (!dyHoverFrame) dyHoverFrame = requestAnimationFrame(checkDouyinHover);
    },
    { passive: true, capture: true }
  );
  document.addEventListener('mouseleave', () => {
    dyLastHoverKey = '';
    scheduleHideHover(200);
  });
}

export async function viewHoverUser() {
  if (!state.hover.visible || state.hover.busy) return;
  const hover = { ...state.hover };
  state.hover.busy = true;
  state.hover.error = '';

  try {
    if (hover.platform === 'bilibili') {
      if (hover.uid && /^\d{1,20}$/.test(hover.uid)) {
        await openTab(spaceUrl(hover.uid));
      } else {
        await viewBiliSender(hover.midHash, hover.uname);
      }
    } else if (hover.platform === 'douyin') {
      if (hover.ambiguous) throw new Error('多位用户发送了同文弹幕，请在弹幕列表核对时间');
      await viewDouyinSender(hover.userId);
    }
    hideHoverNow();
  } catch (error) {
    state.hover.busy = false;
    state.hover.error = error?.message || friendlyDanmakuError(error);
  }
}

export async function viewItemSender(item) {
  if (!item) return;
  if (state.context?.platform === 'bilibili' || item.midHash) {
    try {
      await viewBiliSender(item.midHash);
    } catch (error) {
      picker.open = true;
      picker.candidates = [];
      picker.error = error?.message || '没有找到发送者';
    }
    return;
  }

  try {
    await viewDouyinSender(item.userId);
  } catch (error) {
    picker.open = true;
    picker.candidates = [];
    picker.error = error?.message || '没有找到发送者';
  }
}

/* -------------------------------------------------------------------------
 * 消息处理
 * ------------------------------------------------------------------------- */

function handleWindowMessage(event) {
  if (event.source !== window) return;
  const message = event.data;
  if (!message || message.source !== DANMAKU_MESSAGE_SOURCE) return;

  if (message.type === 'danmaku') {
    const payload = message.payload || {};
    const awemeId =
      String(payload.awemeId || '') ||
      parseDouyinVideoId(payload.url || '') ||
      (state.context?.platform === 'douyin' ? state.context.id : '');
    if (!awemeId) return;
    const items = normalizeDouyinDanmaku(payload.data, awemeId);
    if (items.length) mergeDouyinItems(awemeId, items);
    return;
  }

  if (message.type === 'douyin-user-result') {
    const payload = message.payload || {};
    const pending = douyinPending.get(payload.requestId);
    if (!pending) return;
    douyinPending.delete(payload.requestId);
    if (payload.ok && payload.user && String(payload.user.uid) !== pending.uid) {
      pending.reject(new Error('用户 ID 不一致，已停止跳转'));
    } else if (payload.ok && payload.user) pending.resolve(payload.user);
    else pending.reject(new Error(payload.error || '没有找到这个抖音用户'));
    return;
  }

  if (message.type === 'bili-danmaku-hover') {
    showBiliHover(message.payload || {});
    return;
  }

  if (message.type === 'bili-danmaku-leave') {
    scheduleHideHover(260);
  }
}

/* -------------------------------------------------------------------------
 * 面板里的发送者筛选项 / 名片
 * ------------------------------------------------------------------------- */

function clearSender() {
  state.filterSender = '';
  state.senderCard = null;
  state.senderLoading = false;
  cardSeq += 1;
}

export function clearSenderFilter() {
  clearSender();
}

export async function selectSender(senderKey) {
  if (!senderKey) return;
  if (state.filterSender === senderKey) {
    clearSender();
    return;
  }

  state.filterSender = senderKey;
  state.senderCard = null;
  state.senderLoading = false;
  cardSeq += 1;
  const mine = cardSeq;

  const mid = senderKey.startsWith('mid:') ? senderKey.slice(4) : '';
  if (state.context?.platform !== 'bilibili' || !/^\d{1,20}$/.test(mid)) return;

  state.senderLoading = true;
  try {
    const card = await requestBiliUserCard(mid);
    if (mine !== cardSeq) return;
    state.senderCard = card;
  } catch {
    if (mine === cardSeq) state.senderCard = null;
  } finally {
    if (mine === cardSeq) state.senderLoading = false;
  }
}

export function clearDouyinCache() {
  douyinCache.clear();
  douyinUserCache.clear();
}

export { friendlyDanmakuError };
