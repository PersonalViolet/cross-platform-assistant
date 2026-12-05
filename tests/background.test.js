import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Service Worker 集成测试：
 * 用假的 chrome.* 和 fetch 跑通「内容脚本消息 → WBI 签名 → 指纹 cookie → 抓取 → 归一化 → 缓存」。
 */

const requests = [];
const cookieJar = new Map();
const sessionStore = new Map();

let feedCalls = 0;
let feedMode = 'ok';
let messageListener = null;

function jsonResponse(payload, status = 200) {
  const text = JSON.stringify(payload);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => JSON.parse(text)
  };
}

function fakeFeed() {
  return {
    code: 0,
    data: {
      offset: 'next-page',
      has_more: true,
      items: [
        {
          id_str: '9001',
          type: 'DYNAMIC_TYPE_AV',
          modules: {
            module_author: { name: '接口测试UP', face: '//i0.hdslb.com/face.jpg', pub_time: '刚刚' },
            module_dynamic: {
              desc: { text: '来自假接口的动态' },
              major: {
                type: 'MAJOR_TYPE_ARCHIVE',
                archive: {
                  title: '假视频',
                  cover: '//i0.hdslb.com/cover.jpg',
                  jump_url: '//www.bilibili.com/video/BV1test'
                }
              }
            },
            module_stat: { like: { count: 12 }, comment: { count: 3 }, forward: { count: 1 } }
          }
        }
      ]
    }
  };
}

globalThis.chrome = {
  runtime: {
    onMessage: {
      addListener(listener) {
        messageListener = listener;
      }
    }
  },
  storage: {
    session: {
      async get(key) {
        if (typeof key === 'string') {
          return sessionStore.has(key) ? { [key]: sessionStore.get(key) } : {};
        }
        return {};
      },
      async set(patch) {
        for (const [key, value] of Object.entries(patch)) sessionStore.set(key, value);
      }
    }
  },
  cookies: {
    async get({ name }) {
      return cookieJar.has(name) ? { name, value: cookieJar.get(name) } : null;
    },
    async set(details) {
      cookieJar.set(details.name, details.value);
      return { name: details.name };
    }
  }
};

globalThis.fetch = async (url) => {
  const address = String(url);
  requests.push(address);
  const { pathname } = new URL(address);

  if (pathname === '/x/web-interface/nav') {
    return jsonResponse({
      code: 0,
      data: {
        wbi_img: {
          img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
          sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'
        }
      }
    });
  }

  if (pathname === '/x/frontend/finger/spi') {
    return jsonResponse({ code: 0, data: { b_3: 'BUVID3-FAKE', b_4: 'BUVID4-FAKE' } });
  }

  if (pathname === '/x/polymer/web-dynamic/v1/feed/space') {
    feedCalls += 1;
    if (feedMode === 'risk') return jsonResponse({ code: -352, message: '风控' });
    return jsonResponse(fakeFeed());
  }

  throw new Error(`未预期的请求：${address}`);
};

// 必须先把 chrome / fetch 桩装好，再加载 service worker 入口
await import('../src/background/index.js');

function sendMessage(message) {
  return new Promise((resolve) => {
    const keepChannelOpen = messageListener(message, {}, resolve);
    assert.equal(keepChannelOpen, true, '异步响应必须 return true 保持消息通道');
  });
}

test('非 bili:feed 消息直接忽略', () => {
  assert.equal(messageListener({ type: 'other' }, {}, () => {}), false);
});

test('非法 UID 不发起请求', async () => {
  const response = await sendMessage({ type: 'bili:feed', uid: 'abc' });

  assert.equal(response.ok, false);
  assert.equal(response.error.kind, 'BAD_UID');
  assert.equal(requests.length, 0);
});

test('bili:feed 返回归一化后的数据，并带上 WBI 签名与成对指纹', async () => {
  const response = await sendMessage({ type: 'bili:feed', uid: '546195' });

  assert.equal(response.ok, true);
  assert.equal(response.data.items.length, 1);
  assert.equal(response.data.items[0].label, '视频');
  assert.equal(response.data.items[0].video.url, 'https://www.bilibili.com/video/BV1test');
  assert.equal(response.data.offset, 'next-page');
  assert.equal(response.data.hasMore, true);

  const feedUrl = requests.find((url) => url.includes('/x/polymer/web-dynamic/v1/feed/space'));
  assert.ok(feedUrl, '应该请求了动态接口');
  assert.match(feedUrl, /host_mid=546195/);
  assert.match(feedUrl, /features=/);
  assert.match(feedUrl, /wts=\d+/);
  assert.match(feedUrl, /w_rid=[0-9a-f]{32}/);

  assert.equal(cookieJar.get('buvid3'), 'BUVID3-FAKE');
  assert.equal(cookieJar.get('buvid4'), 'BUVID4-FAKE');
  assert.ok(cookieJar.get('b_nut'), '应该补上 b_nut');
  assert.equal(sessionStore.get('generatedBuvid3'), 'BUVID3-FAKE');
});

test('相同 UID 的第二次请求命中 90 秒缓存', async () => {
  const callsBefore = feedCalls;
  const response = await sendMessage({ type: 'bili:feed', uid: '546195' });

  assert.equal(response.ok, true);
  assert.equal(feedCalls, callsBefore, '缓存命中时不应再次请求接口');
});

test('force 刷新会跳过缓存', async () => {
  const callsBefore = feedCalls;
  const response = await sendMessage({ type: 'bili:feed', uid: '546195', force: true });

  assert.equal(response.ok, true);
  assert.equal(feedCalls, callsBefore + 1);
});

test('风控错误会换指纹重试，最终返回 RISK', async () => {
  feedMode = 'risk';
  const callsBefore = feedCalls;

  const response = await sendMessage({ type: 'bili:feed', uid: '777777' });

  assert.equal(response.ok, false);
  assert.equal(response.error.kind, 'RISK');
  assert.equal(feedCalls, callsBefore + 2, '最多重试一次');
  feedMode = 'ok';
});
