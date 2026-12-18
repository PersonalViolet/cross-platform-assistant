import { DANMAKU_MESSAGE_SOURCE, parseDanmakuJson, parseDouyinVideoId } from '../shared/danmaku.js';

/**
 * 主世界网络 hook：抖音弹幕接口带签名参数，扩展后台很难直接复刻。
 * 这里在页面请求 /aweme/v1/web/danmaku/ 时旁路读取响应，再通过 postMessage
 * 交给隔离世界的内容脚本。只读、不改写请求和响应。
 */

const GUARD_KEY = '__crossPlatformAssistantDanmakuHook';

if (!window[GUARD_KEY]) {
  window[GUARD_KEY] = true;
  install();
}

function install() {
  const captured = new Map();
  const douyinUsers = new Map();

  function post(type, payload) {
    try {
      window.postMessage({ source: DANMAKU_MESSAGE_SOURCE, type, payload }, '*');
    } catch {
      // postMessage 失败不影响页面本身
    }
  }

  function shouldWatch(url) {
    return /\/aweme\/v1\/web\/danmaku\//.test(String(url || ''));
  }

  function pickId(value) {
    const str = String(value ?? '');
    return /^\d{5,25}$/.test(str) ? str : '';
  }

  function idFromPayload(json) {
    const lists = [
      json?.danmakus,
      json?.danmaku_list,
      json?.data?.danmakus,
      json?.data?.danmaku_list,
      json?.data?.list,
      json?.list
    ];
    const list = lists.find(Array.isArray) || [];
    const first = list.find((item) => item && (item.aweme_id || item.item_id)) || null;

    return (
      pickId(json?.aweme_id) ||
      pickId(json?.item_id) ||
      pickId(json?.data?.aweme_id) ||
      pickId(json?.data?.item_id) ||
      pickId(first?.aweme_id) ||
      pickId(first?.item_id)
    );
  }

  function remember(url, json) {
    if (!json || typeof json !== 'object') return;
    const address = String(url || '');
    const awemeId = parseDouyinVideoId(address) || idFromPayload(json);
    const entry = { url: address, awemeId, data: json, ts: Date.now() };

    captured.set(address, entry);
    if (captured.size > 80) {
      const oldest = captured.keys().next().value;
      captured.delete(oldest);
    }
    post('danmaku', entry);
  }

  try {
    const originalFetch = window.fetch;
    if (typeof originalFetch === 'function') {
      window.fetch = function patchedFetch(input, init) {
        let requestUrl = '';
        try {
          if (typeof input === 'string') requestUrl = input;
          else if (input instanceof URL) requestUrl = input.href;
          else if (input && typeof input.url === 'string') requestUrl = input.url;
        } catch {
          requestUrl = '';
        }

        const pending = originalFetch.apply(this, arguments);
        if (shouldWatch(requestUrl)) {
          Promise.resolve(pending)
            .then((response) => {
              if (!response || typeof response.clone !== 'function') return;
              response
                .clone()
                .text()
                .then(parseDanmakuJson)
                .then((json) => remember(requestUrl, json))
                .catch(() => {});
            })
            .catch(() => {});
        }
        return pending;
      };
    }
  } catch {
    // 页面可能冻结了 fetch，忽略即可
  }

  try {
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function patchedOpen(method, url) {
      try {
        this.__cpaDanmakuUrl = String(url);
      } catch {
        // ignore
      }
      return originalOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function patchedSend() {
      const url = this.__cpaDanmakuUrl || '';
      if (shouldWatch(url)) {
        this.addEventListener('load', () => {
          try {
            if (this.responseType === 'json') {
              remember(url, this.response);
            } else if (this.responseType === '' || this.responseType === 'text') {
              const text = typeof this.responseText === 'string' ? this.responseText : '';
              if (text) remember(url, parseDanmakuJson(text));
            }
          } catch {
            // 响应不是 JSON 时忽略
          }
        });
      }
      return originalSend.apply(this, arguments);
    };
  } catch {
    // 忽略
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const message = event.data;
    if (!message || message.source !== DANMAKU_MESSAGE_SOURCE) return;
    if (message.type === 'request') {
      for (const entry of captured.values()) post('danmaku', entry);
      return;
    }
    if (message.type === 'douyin-user-request') {
      resolveDouyinUser(message.payload || {});
    }
  });

  async function resolveDouyinUser(payload) {
    const requestId = payload.requestId || '';
    const uid = String(payload.uid || '').trim();
    if (!/^\d{1,25}$/.test(uid)) {
      post('douyin-user-result', {
        requestId,
        uid,
        ok: false,
        error: '用户 ID 格式不正确'
      });
      return;
    }

    if (douyinUsers.has(uid)) {
      post('douyin-user-result', { requestId, uid, ok: true, user: douyinUsers.get(uid) });
      return;
    }

    try {
      const params = new URLSearchParams({
        device_platform: 'webapp',
        aid: '6383',
        channel: 'channel_pc_web',
        publish_video_strategy_type: '2',
        source: 'channel_pc_web',
        user_id: uid
      });
      const response = await fetch(
        `/aweme/v1/web/user/profile/other/?${params.toString()}`,
        { credentials: 'include' }
      );
      const json = parseDanmakuJson(await response.text());
      const user = json?.user;
      if (json?.status_code === 0 && user?.sec_uid) {
        const result = {
          uid: String(user.uid_str || user.uid || uid),
          secUid: user.sec_uid,
          nickname: user.nickname || '',
          avatar: user.avatar_thumb?.url_list?.[0] || user.avatar_medium?.url_list?.[0] || ''
        };
        if (result.uid !== uid) throw new Error('用户 ID 不一致，已停止跳转');
        douyinUsers.set(uid, result);
        if (douyinUsers.size > 300) {
          const oldest = douyinUsers.keys().next().value;
          douyinUsers.delete(oldest);
        }
        post('douyin-user-result', { requestId, uid, ok: true, user: result });
      } else {
        post('douyin-user-result', {
          requestId,
          uid,
          ok: false,
          error: json?.status_msg || '没有找到这个抖音用户'
        });
      }
    } catch {
      post('douyin-user-result', {
        requestId,
        uid,
        ok: false,
        error: '查询抖音用户失败'
      });
    }
  }

  // 抖音弹幕渲染在 .danmu 容器里（不一定是 DOM 元素，也可能是 canvas）；
  // B 站播放器把当前渲染的弹幕放在 player.danmaku.getDanmakuX().manager.visualArray。
  // 两者都只读取玩家自己的数据，不修改页面。
  if (/bilibili\.com$/i.test(location.hostname)) {
    installBilibiliHover();
  }

  function installBilibiliHover() {
    let lastKey = '';
    let frame = null;
    let lastEvent = null;

    function getManager() {
      try {
        return window.player?.danmaku?.getDanmakuX?.()?.manager || null;
      } catch {
        return null;
      }
    }

    function findVisualAt(manager, clientX, clientY) {
      const list = manager?.visualArray;
      if (!Array.isArray(list)) return null;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const entry = list[i];
        const element = entry?.element;
        if (!element || !element.isConnected) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return { entry, rect };
        }
      }
      return null;
    }

    function checkHover() {
      frame = null;
      const event = lastEvent;
      if (!event) return;

      // 鼠标移到扩展自己的悬浮按钮上时暂保持当前状态，避免按钮还没点到就消失
      if (event.target && event.target.id === 'dy-bili-danmaku-host') return;

      const manager = getManager();
      const hit = manager ? findVisualAt(manager, event.clientX, event.clientY) : null;
      if (!hit) {
        if (lastKey) {
          lastKey = '';
          post('bili-danmaku-leave', {});
        }
        return;
      }

      const data = hit.entry.textData || {};
      const key = String(data.id_str || data.dmid || data.uhash || hit.entry.id || '');
      if (!key || key === lastKey) return;
      lastKey = key;
      post('bili-danmaku-hover', {
        midHash: String(data.uhash || ''),
        dmid: String(data.dmid || data.id_str || hit.entry.id || ''),
        idStr: String(data.id_str || data.dmid || hit.entry.id || ''),
        text: String(data.text || ''),
        ctime: Number(data.date) || 0,
        uid: String(data.uid_str || data.mid_str || data.uid || data.mid || ''),
        uname: String(data.uname || ''),
        x: event.clientX,
        y: event.clientY,
        rect: {
          left: hit.rect.left,
          top: hit.rect.top,
          right: hit.rect.right,
          bottom: hit.rect.bottom,
          width: hit.rect.width,
          height: hit.rect.height
        }
      });
    }

    document.addEventListener(
      'mousemove',
      (event) => {
        lastEvent = event;
        if (!frame) frame = requestAnimationFrame(checkHover);
      },
      { passive: true, capture: true }
    );

    document.addEventListener('mouseleave', () => {
      if (lastKey) {
        lastKey = '';
        post('bili-danmaku-leave', {});
      }
    });
  }
}
