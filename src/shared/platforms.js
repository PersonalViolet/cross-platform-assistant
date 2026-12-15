/**
 * 平台注册表：内容脚本与弹窗共用。
 *
 * 这里只描述「平台主页链接」层面的信息（名称、颜色、ID 解析、URL 模板），
 * 不涉及任何平台接口。新增平台时只要往 PLATFORMS 里加一项，
 * 面板名片、关联编辑页和弹窗管理页都会自动出现该平台。
 */

function text(value) {
  return String(value ?? '').trim();
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value);
}

/** 从主页链接里取最后一个路径段；host / 路径前缀不匹配时返回空串。 */
function idFromUrl(value, hosts, prefix = '') {
  if (!isHttpUrl(value)) return '';

  try {
    const url = new URL(value);
    const matched = hosts.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`)
    );
    if (!matched) return '';
    if (prefix && !url.pathname.startsWith(prefix)) return '';

    const segments = url.pathname.split('/').filter(Boolean);
    return segments.length ? decodeURIComponent(segments[segments.length - 1]) : '';
  } catch {
    return '';
  }
}

/** 把「主页链接或纯 ID」统一解析成平台内的 ID。 */
function parseId(value, hosts, pattern, prefix = '') {
  const raw = text(value);
  if (!raw) return '';

  const fromUrl = idFromUrl(raw, hosts, prefix);
  const candidate = fromUrl || raw;
  return pattern.test(candidate) ? candidate : '';
}

export const PLATFORMS = [
  {
    id: 'douyin',
    name: '抖音',
    short: '抖',
    color: '#FE2C55',
    placeholder: 'https://www.douyin.com/user/…',
    invalidHint: '请填主页链接或 sec_uid',
    profileUrl: (id) => `https://www.douyin.com/user/${encodeURIComponent(id)}`,
    parse: (value) =>
      parseId(value, ['douyin.com', 'iesdouyin.com'], /^[0-9A-Za-z_-]{6,120}$/, '/user/')
  },
  {
    id: 'bilibili',
    name: 'B站',
    short: 'B',
    color: '#00A1D6',
    placeholder: 'UID，如 546195，或空间主页链接',
    invalidHint: 'UID 只能是纯数字（1–12 位），也可以粘贴空间主页链接',
    profileUrl: (id) => `https://space.bilibili.com/${encodeURIComponent(id)}`,
    parse: (value) => parseId(value, ['bilibili.com'], /^\d{1,12}$/)
  },
  {
    id: 'xiaohongshu',
    name: '小红书',
    short: '红',
    color: '#FF2442',
    placeholder: '用户主页链接，或主页末尾的 24 位 ID',
    invalidHint: '请填用户主页链接，或 16–32 位的主页 ID',
    profileUrl: (id) => `https://www.xiaohongshu.com/user/profile/${encodeURIComponent(id)}`,
    parse: (value) =>
      parseId(value, ['xiaohongshu.com'], /^[0-9A-Za-z]{16,32}$/, '/user/profile/')
  },
  {
    id: 'weibo',
    name: '微博',
    short: '微',
    color: '#E6162D',
    placeholder: 'UID 或主页链接，如 1234567890',
    invalidHint: '请填 UID、昵称或主页链接',
    profileUrl: (id) =>
      /^\d+$/.test(id)
        ? `https://weibo.com/u/${encodeURIComponent(id)}`
        : `https://weibo.com/${encodeURIComponent(id)}`,
    parse: (value) =>
      parseId(value, ['weibo.com', 'weibo.cn'], /^[0-9A-Za-z_\-\u4e00-\u9fa5]{2,40}$/u)
  },
  {
    id: 'kuaishou',
    name: '快手',
    short: '快',
    color: '#FF5000',
    placeholder: '主页链接，或 profile 后面的 ID',
    invalidHint: '请填主页链接或主页 ID',
    profileUrl: (id) => `https://www.kuaishou.com/profile/${encodeURIComponent(id)}`,
    parse: (value) =>
      parseId(value, ['kuaishou.com'], /^[0-9A-Za-z_-]{4,40}$/, '/profile/')
  },
  {
    id: 'zhihu',
    name: '知乎',
    short: '知',
    color: '#0084FF',
    placeholder: '主页链接，或 people/ 后面的 ID',
    invalidHint: '请填主页链接或用户 ID',
    profileUrl: (id) => `https://www.zhihu.com/people/${encodeURIComponent(id)}`,
    parse: (value) =>
      parseId(value, ['zhihu.com'], /^[0-9A-Za-z_\-\u4e00-\u9fa5]{2,40}$/u, '/people/')
  }
];

export const PLATFORM_MAP = Object.fromEntries(PLATFORMS.map((platform) => [platform.id, platform]));

/** 所有可用于展示主页链接的平台（含抖音）。 */
export const PROFILE_PLATFORMS = PLATFORMS;

/** 可以在设置里手工编辑的平台（抖音由当前页面决定，不需要填）。 */
export const EDITABLE_PLATFORMS = PLATFORMS.filter((platform) => platform.id !== 'douyin');

export function getPlatform(id) {
  return PLATFORM_MAP[id] || null;
}

export function platformUrl(id, value) {
  const platform = getPlatform(id);
  if (!platform || !value) return '';
  return platform.profileUrl(value);
}
