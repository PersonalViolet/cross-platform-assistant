import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * 弹幕后台链路集成测试：消息 → view 接口 → WBI 签名 → seg.so protobuf 解码
 * → midHash 反查 UID → 缓存；以及用户名片与参数校验。
 */

const requests = [];
const cookieJar = new Map();
const sessionStore = new Map();
const localStore = new Map();
let segCalls = 0;
let messageListener = null;

function concat(...parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function varint(value) {
  let current = BigInt(value);
  const bytes = [];
  while (current > 0x7fn) {
    bytes.push(Number((current & 0x7fn) | 0x80n));
    current >>= 7n;
  }
  bytes.push(Number(current));
  return Uint8Array.from(bytes);
}

function fieldVarint(field, value) {
  return concat(varint((field << 3) | 0), varint(value));
}

function fieldBytes(field, value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return concat(varint((field << 3) | 2), varint(bytes.length), bytes);
}

function makeSeg(entries) {
  return concat(
    ...entries.map(({ id, progress, midHash, content }) =>
      fieldBytes(
        1,
        concat(
          fieldVarint(1, id),
          fieldVarint(2, progress),
          fieldBytes(6, midHash),
          fieldBytes(7, content),
          fieldVarint(8, 1700000000),
          fieldBytes(12, `${id}`)
        )
      )
    )
  );
}

function jsonResponse(payload, status = 200) {
  const text = JSON.stringify(payload);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => JSON.parse(text)
  };
}

function binaryResponse(bytes) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => ''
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
        if (typeof key === 'string') return sessionStore.has(key) ? { [key]: sessionStore.get(key) } : {};
        return {};
      },
      async set(patch) {
        for (const [key, value] of Object.entries(patch)) sessionStore.set(key, value);
      }
    },
    local: {
      async get(key) {
        if (typeof key === 'string') return localStore.has(key) ? { [key]: localStore.get(key) } : {};
        return {};
      },
      async set(patch) {
        for (const [key, value] of Object.entries(patch)) localStore.set(key, value);
      }
    }
  },
  tabs: {
    async create(details) {
      createdTabs.push(details.url);
      return { id: createdTabs.length };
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
const createdTabs = [];

globalThis.fetch = async (url) => {
  const address = String(url);
  requests.push(address);
  const { pathname, searchParams } = new URL(address);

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
  if (pathname === '/x/web-interface/view') {
    return jsonResponse({
      code: 0,
      data: {
        bvid: 'BV1xx411c7mD',
        aid: 123,
        cid: 456,
        title: '测试视频',
        duration: 700,
        pages: [{ page: 1, cid: 456, duration: 700, part: 'P1' }]
      }
    });
  }
  if (pathname === '/x/v2/dm/wbi/web/seg.so') {
    segCalls += 1;
    const index = searchParams.get('segment_index');
    if (index === '1') {
      return binaryResponse(
        makeSeg([
          { id: 1, progress: 1000, midHash: '6939dc3c', content: '第一条' },
          { id: 2, progress: 500, midHash: '6939dc3c', content: '第二条' }
        ])
      );
    }
    return binaryResponse(makeSeg([{ id: 3, progress: 450000, midHash: 'ffffffff', content: '第三条' }]));
  }
  if (pathname === '/x/web-interface/card') {
    const mid = String(searchParams.get('mid') || '');
    if (mid !== '49546492' && mid !== '3546621134506684') {
      return jsonResponse({ code: -404, message: '啥都木有', ttl: 1 });
    }
    return jsonResponse({
      code: 0,
      data: {
        card: {
          mid,
          name: mid === '49546492' ? '测试用户' : '16位用户',
          face: '//i0.hdslb.com/face.jpg',
          sign: '签名',
          level_info: { current_level: 5 }
        },
        follower: 10
      }
    });
  }
  throw new Error(`未预期的请求：${address}`);
};

await import('../src/background/index.js');

function sendMessage(message) {
  return new Promise((resolve) => {
    const keepChannelOpen = messageListener(message, {}, resolve);
    assert.equal(keepChannelOpen, true, '异步响应必须 return true 保持消息通道');
  });
}

test('非法视频参数直接返回 BAD_VIDEO，不发起请求', async () => {
  const response = await sendMessage({ type: 'bili:danmaku', bvid: 'bad', p: 1 });
  assert.equal(response.ok, false);
  assert.equal(response.error.kind, 'BAD_VIDEO');
  assert.equal(requests.length, 0);
});

test('bili:danmaku 拉取 view 与多个分段并解码 protobuf（发送者延迟反查）', async () => {
  const response = await sendMessage({
    type: 'bili:danmaku',
    bvid: 'BV1xx411c7mD',
    p: 1
  });

  assert.equal(response.ok, true);
  assert.equal(response.data.video.title, '测试视频');
  assert.equal(response.data.video.cid, '456');
  assert.equal(response.data.video.aid, '123');
  assert.equal(response.data.items.length, 3);

  const first = response.data.items[0];
  assert.equal(first.content, '第二条');
  assert.equal(first.progress, 500);
  assert.equal(first.midHash, '6939dc3c');
  assert.equal(first.mid, '');
  assert.equal(first.senderKey, 'hash:6939dc3c');

  const unknown = response.data.items.find((item) => item.content === '第三条');
  assert.equal(unknown.mid, '');
  assert.equal(unknown.senderKey, 'hash:ffffffff');

  const segUrls = requests.filter((url) => url.includes('/x/v2/dm/wbi/web/seg.so'));
  assert.equal(segUrls.length, 2, '700 秒视频应请求 2 个 6 分钟分段');
  assert.ok(segUrls.every((url) => url.includes('oid=456') && url.includes('pid=123')));
  assert.ok(segUrls.every((url) => url.includes('w_rid=') && url.includes('wts=')));
});

test('bili:resolve-sender 反查 midHash 并用名片接口确认真实账号', async () => {
  const response = await sendMessage({ type: 'bili:resolve-sender', midHash: '6939dc3c' });

  assert.equal(response.ok, true);
  assert.equal(response.data.mid, '49546492');
  assert.equal(response.data.name, '测试用户');
  assert.equal(response.data.face, 'https://i0.hdslb.com/face.jpg');
  assert.deepEqual(
    response.data.candidates.map((item) => item.mid),
    ['49546492']
  );

  const cached = await sendMessage({ type: 'bili:resolve-sender', midHash: '6939dc3c' });
  assert.equal(cached.data.mid, '49546492');
  assert.ok(localStore.has('biliMidCache'), '反查结果应持久化到本地缓存');
});

test('bili:resolve-sender 支持 16 位 UID 区间反查', async () => {
  const hash = '8ab18dbb'; // crc32('3546621134506684')
  const response = await sendMessage({ type: 'bili:resolve-sender', midHash: hash });

  assert.equal(response.ok, true);
  assert.equal(response.data.mid, '3546621134506684');
  assert.equal(response.data.name, '16位用户');
});

test('cpa:open-tab 只允许打开 B 站空间或抖音用户主页', async () => {
  const before = createdTabs.length;
  const ok = await sendMessage({ type: 'cpa:open-tab', url: 'https://space.bilibili.com/49546492' });
  assert.equal(ok.ok, true);
  assert.equal(createdTabs.length, before + 1);
  assert.equal(createdTabs.at(-1), 'https://space.bilibili.com/49546492');

  const bad = await sendMessage({ type: 'cpa:open-tab', url: 'https://example.com/' });
  assert.equal(bad.ok, false);
  assert.equal(bad.error.kind, 'BAD_URL');
  assert.equal(createdTabs.length, before + 1);
});

test('相同视频命中 5 分钟缓存，force 会重新抓取', async () => {
  const callsBefore = segCalls;
  const cached = await sendMessage({ type: 'bili:danmaku', bvid: 'BV1xx411c7mD', p: 1 });
  assert.equal(cached.ok, true);
  assert.equal(segCalls, callsBefore);

  const forced = await sendMessage({
    type: 'bili:danmaku',
    bvid: 'BV1xx411c7mD',
    p: 1,
    force: true
  });
  assert.equal(forced.ok, true);
  assert.equal(segCalls, callsBefore + 2);
});

test('bili:user-card 返回昵称、头像与签名', async () => {
  const response = await sendMessage({ type: 'bili:user-card', mid: '49546492' });
  assert.equal(response.ok, true);
  assert.equal(response.data.name, '测试用户');
  assert.equal(response.data.face, 'https://i0.hdslb.com/face.jpg');
  assert.equal(response.data.sign, '签名');
  assert.equal(response.data.level, 5);

  const bad = await sendMessage({ type: 'bili:user-card', mid: 'abc' });
  assert.equal(bad.ok, false);
  assert.equal(bad.error.kind, 'BAD_UID');
});
