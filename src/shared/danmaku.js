/**
 * 弹幕发送者功能的跨端共享工具（纯函数，内容脚本 / hook / 测试共用）。
 */

/** 主世界 hook 与隔离世界内容脚本之间 postMessage 的约定 source。 */
export const DANMAKU_MESSAGE_SOURCE = 'cross-platform-assistant:danmaku';

function parseUrl(value, base) {
  try {
    return new URL(String(value ?? ''), base);
  } catch {
    return null;
  }
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(String(value ?? ''));
}

/**
 * 从抖音视频页 / 弹幕接口地址里取 aweme_id。
 * 支持 /video/<id>、/note/<id>、?modal_id=、?aweme_id=、?item_id=，
 * 以及弹幕接口 URL 里的 aweme_id / item_id 查询参数。
 */
export function parseDouyinVideoId(value) {
  const url = parseUrl(value, 'https://www.douyin.com');
  if (!url) return '';

  const pathMatch = url.pathname.match(/\/(?:video|note|share\/video)\/(\d{5,25})(?:\/|$)/);
  if (pathMatch) return pathMatch[1];

  for (const key of ['modal_id', 'aweme_id', 'item_id', 'vid']) {
    const candidate = url.searchParams.get(key) || '';
    if (/^\d{5,25}$/.test(candidate)) return candidate;
  }
  return '';
}

/** 解析 B 站视频页地址：BV 号或 av 号，以及分 P（p）。 */
export function parseBilibiliVideoRef(value) {
  const url = parseUrl(value, 'https://www.bilibili.com');
  if (!url) return null;

  const bv = url.pathname.match(/\/video\/(BV[0-9A-Za-z]{10})(?:\/|$)/);
  const av = url.pathname.match(/\/video\/av(\d{1,20})(?:\/|$)/i);
  if (!bv && !av) return null;

  const p = Math.max(1, Number(url.searchParams.get('p')) || 1);
  return bv
    ? { platform: 'bilibili', bvid: bv[1], aid: '', p }
    : { platform: 'bilibili', bvid: '', aid: av[1], p };
}

/**
 * 当前页面是否需要显示「弹幕发送者」入口。
 * 本机预览（127.0.0.1 / localhost）也按路径识别，方便 npm run preview 调试。
 */
export function getDanmakuContext(value) {
  const url = parseUrl(value, 'https://www.douyin.com');
  if (!url) return null;

  const host = url.hostname.toLowerCase();
  const local = host === '127.0.0.1' || host === 'localhost';
  const isBilibili = host === 'bilibili.com' || host.endsWith('.bilibili.com');
  const isDouyin = host === 'douyin.com' || host.endsWith('.douyin.com');

  if (isBilibili || local) {
    const ref = parseBilibiliVideoRef(value);
    if (ref) return ref;
  }
  if (isDouyin || local) {
    const id = parseDouyinVideoId(value);
    if (id) return { platform: 'douyin', id };
  }
  return null;
}

export function getDanmakuHoverContext(value, root) {
  const context = getDanmakuContext(value);
  if (context) return context;
  const url = parseUrl(value, 'https://www.douyin.com');
  if (url?.hostname === 'www.douyin.com' && (
    /^\/(?:recommend\/?)?$/.test(url.pathname) ||
    root?.querySelector('[data-e2e="feed-active-video"] video')
  )) return { platform: 'douyin', id: '', feed: true };
  return null;
}

function firstArray(...candidates) {
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

// Preserve decimal IDs before JSON numbers are rounded to IEEE-754 doubles.
export function parseDanmakuJson(text) {
  return JSON.parse(text, (key, value, context) => {
    if (typeof value !== 'number' || Number.isSafeInteger(value)) return value;
    if (!/^(?:uid|id|user_id|author_id|danmaku_id|aweme_id|item_id)$/.test(key)) return value;
    return /^\d+$/.test(context?.source) ? context.source : '';
  });
}

function textOf(...values) {
  for (const value of values) {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) continue;
    if (value != null && String(value).trim() !== '') return String(value);
  }
  return '';
}

/**
 * 归一化抖音弹幕接口响应。接口字段可能随版本变化，这里做宽松兼容。
 * 抖音弹幕接口只返回数字 user_id，不返回昵称或主页链接。
 */
export function normalizeDouyinDanmaku(payload, fallbackAwemeId = '') {
  const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const list = firstArray(
    payload,
    data.danmakus,
    data.danmaku_list,
    data.data,
    data.data?.danmakus,
    data.data?.danmaku_list,
    data.data?.list,
    data.list
  );

  const items = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const content = textOf(raw.text, raw.content, raw.danmaku_text);
    if (!content) continue;

    const userId = textOf(raw.user_id_str, raw.user_id, raw.user?.uid, raw.user?.id, raw.author_id);
    const id = textOf(raw.danmaku_id_str, raw.danmaku_id, raw.id_str, raw.id);
    const offset = Number(raw.offset_time ?? raw.offsetTime ?? raw.offset ?? 0) || 0;

    items.push({
      id,
      content,
      progress: offset,
      userId,
      digg: Number(raw.digg_count ?? raw.diggCount ?? raw.like_count ?? 0) || 0,
      ctime: Number(raw.create_time ?? raw.createTime ?? 0) || 0,
      awemeId: textOf(raw.aweme_id, raw.item_id, fallbackAwemeId)
    });
  }
  return items;
}

/** 弹幕出现时间：毫秒 → mm:ss（超过一小时显示 h:mm:ss）。 */
export function formatDanmakuTime(value) {
  const total = Math.max(0, Math.floor((Number(value) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
