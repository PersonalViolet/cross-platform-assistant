/** 内容脚本 ↔ service worker 的消息协议与用户可读的错误文案。 */

export class FeedError extends Error {
  constructor(kind, message) {
    super(message || '加载失败');
    this.name = 'FeedError';
    this.kind = kind || 'UNKNOWN';
  }
}

export async function requestFeed(uid, offset = '', force = false) {
  let response;

  try {
    response = await chrome.runtime.sendMessage({
      type: 'bili:feed',
      uid: String(uid),
      offset: offset ? String(offset) : '',
      force: Boolean(force)
    });
  } catch (error) {
    const text = String(error?.message || '');
    if (/context invalidated|Receiving end does not exist/i.test(text)) {
      throw new FeedError('EXT_GONE', '扩展已更新，请刷新抖音页面');
    }
    throw new FeedError('NETWORK', '扩展后台没有响应');
  }

  if (!response) throw new FeedError('EXT_GONE', '扩展后台没有响应');
  if (!response.ok) {
    throw new FeedError(response.error?.kind, response.error?.message);
  }
  return response.data;
}

export function friendlyMessage(error) {
  switch (error?.kind) {
    case 'RISK':
      return 'B站风控拦截了本次请求。稍等几秒再试通常可以恢复；如果反复失败，可以先去 bilibili.com 登录或随便逛一下再回来。';
    case 'NOT_FOUND':
      return '没有找到这个 B 站账号，请检查 UID 是否正确。';
    case 'BAD_UID':
      return 'UID 只能是纯数字，请重新输入。';
    case 'NETWORK':
      return '网络请求失败，请检查网络后重试。';
    case 'EXT_GONE':
      return '扩展上下文已失效，请刷新抖音页面后再试。';
    default:
      return '加载失败，请稍后重试。';
  }
}

/** 界面先展示友好文案，再把接口原始信息作为补充说明附在后面。 */
export function describeError(error) {
  const friendly = friendlyMessage(error);
  if (error?.message && error.message !== friendly) return `${friendly}\n${error.message}`;
  return friendly;
}

export const UID_RE = /^\d{1,12}$/;
