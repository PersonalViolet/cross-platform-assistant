/** 弹幕内容脚本 ↔ service worker 的消息协议与错误文案。 */

export class DanmakuError extends Error {
  constructor(kind, message) {
    super(message || '加载失败');
    this.name = 'DanmakuError';
    this.kind = kind || 'UNKNOWN';
  }
}

async function sendBackground(payload) {
  let response;
  try {
    response = await chrome.runtime.sendMessage(payload);
  } catch (error) {
    const text = String(error?.message || '');
    if (/context invalidated|Receiving end does not exist/i.test(text)) {
      throw new DanmakuError('EXT_GONE', '扩展已更新，请刷新页面');
    }
    throw new DanmakuError('NETWORK', '扩展后台没有响应');
  }

  if (!response) throw new DanmakuError('EXT_GONE', '扩展后台没有响应');
  if (!response.ok) {
    throw new DanmakuError(response.error?.kind, response.error?.message);
  }
  return response.data;
}

export function requestBiliDanmaku(ref, force = false) {
  return sendBackground({
    type: 'bili:danmaku',
    bvid: ref.bvid || '',
    aid: ref.aid || '',
    p: ref.p || 1,
    force: Boolean(force)
  });
}

export function requestBiliUserCard(mid) {
  return sendBackground({ type: 'bili:user-card', mid: String(mid) });
}

export function requestBiliSender(midHash) {
  return sendBackground({ type: 'bili:resolve-sender', midHash: String(midHash) });
}

export function openTab(url) {
  return sendBackground({ type: 'cpa:open-tab', url: String(url) });
}

export function friendlyDanmakuError(error) {
  switch (error?.kind) {
    case 'RISK':
      return 'B站风控拦截了本次请求。稍等几秒再试；如果反复失败，可以先在 bilibili.com 登录或随便逛一下再回来。';
    case 'NOT_FOUND':
      return '视频不存在、已下架，或者没有找到对应的分 P。';
    case 'BAD_VIDEO':
      return '视频地址无法识别，请确认当前页面是 B 站视频播放页。';
    case 'BAD_UID':
      return 'B 站 UID 格式不正确。';
    case 'BAD_HASH':
      return '弹幕发送者 hash 格式不正确。';
    case 'BAD_URL':
      return '无法打开这个用户主页链接。';
    case 'NETWORK':
      return '网络请求失败，请检查网络后重试。';
    case 'EXT_GONE':
      return '扩展上下文已失效，请刷新页面后再试。';
    default:
      return '弹幕加载失败，请稍后重试。';
  }
}

/** 界面先展示友好文案，再把接口原始信息作为补充说明附在后面。 */
export function describeDanmakuError(error) {
  const friendly = friendlyDanmakuError(error);
  if (error?.message && error.message !== friendly) return `${friendly}\n${error.message}`;
  return friendly;
}
