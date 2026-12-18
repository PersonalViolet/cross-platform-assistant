import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeDmSegReply } from '../src/background/danmaku-proto.js';
import { crackMidCandidates, crc32, reverseMidHash } from '../src/background/bili-mid.js';
import { crack16DigitCandidates, isLikely16DigitUid } from '../src/background/bili-mid16.js';
import {
  formatDanmakuTime,
  getDanmakuContext,
  normalizeDouyinDanmaku,
  parseBilibiliVideoRef,
  parseDanmakuJson,
  parseDouyinVideoId
} from '../src/shared/danmaku.js';

/** 构造 protobuf 测试数据的小工具。 */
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

test('识别抖音视频页、主页弹窗和弹幕接口里的 aweme_id', () => {
  assert.equal(parseDouyinVideoId('https://www.douyin.com/video/7391234567890123456'), '7391234567890123456');
  assert.equal(parseDouyinVideoId('https://www.douyin.com/note/7391234567890123456'), '7391234567890123456');
  assert.equal(
    parseDouyinVideoId('https://www.douyin.com/user/MS4wLjABAAAAabc?modal_id=7391234567890123456'),
    '7391234567890123456'
  );
  assert.equal(
    parseDouyinVideoId('https://www.douyin.com/aweme/v1/web/danmaku/get_v2/?aweme_id=7391234567890123456'),
    '7391234567890123456'
  );
  assert.equal(parseDouyinVideoId('https://www.douyin.com/user/abc'), '');
  assert.equal(parseDouyinVideoId('not a url'), '');
});

test('识别 B 站 BV / av 视频地址与分 P', () => {
  assert.deepEqual(parseBilibiliVideoRef('https://www.bilibili.com/video/BV1xx411c7mD/?p=2'), {
    platform: 'bilibili',
    bvid: 'BV1xx411c7mD',
    aid: '',
    p: 2
  });
  assert.deepEqual(parseBilibiliVideoRef('https://www.bilibili.com/video/av123456'), {
    platform: 'bilibili',
    bvid: '',
    aid: '123456',
    p: 1
  });
  assert.equal(parseBilibiliVideoRef('https://www.bilibili.com/bangumi/play/ep123'), null);
  assert.equal(parseBilibiliVideoRef('https://www.bilibili.com/video/BV1xx'), null);
});

test('按页面地址给出弹幕功能上下文（含本机预览）', () => {
  assert.deepEqual(getDanmakuContext('https://www.douyin.com/video/7391234567890123456'), {
    platform: 'douyin',
    id: '7391234567890123456'
  });
  assert.deepEqual(getDanmakuContext('https://www.bilibili.com/video/BV1xx411c7mD?p=3'), {
    platform: 'bilibili',
    bvid: 'BV1xx411c7mD',
    aid: '',
    p: 3
  });
  assert.equal(getDanmakuContext('https://www.douyin.com/user/MS4wLjABAAAAabc'), null);
  assert.equal(getDanmakuContext('https://example.com/video/BV1xx411c7mD'), null);

  // 本地预览：相同路径下用 BV 号 / 纯数字区分平台
  assert.equal(getDanmakuContext('http://127.0.0.1:45999/video/123456789')?.platform, 'douyin');
  assert.equal(getDanmakuContext('http://127.0.0.1:45999/video/BV1xx411c7mD')?.platform, 'bilibili');
});

test('归一化抖音弹幕响应（兼容多种字段和嵌套结构）', () => {
  const payload = {
    status_code: 0,
    data: {
      danmakus: [
        {
          danmaku_id: 'd1',
          text: '前方高能',
          offset_time: 1500,
          user_id: 42,
          aweme_id: '7391234567890123456',
          digg_count: 7,
          create_time: 1700000000
        },
        { danmaku_id: 'd2', content: '', offset_time: 2000, user_id: 43 },
        { danmaku_id: 'd3', content: '没有作者', offset_time: 2500, user: { uid: '44' } }
      ]
    }
  };

  const items = normalizeDouyinDanmaku(payload);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    id: 'd1',
    content: '前方高能',
    progress: 1500,
    userId: '42',
    digg: 7,
    ctime: 1700000000,
    awemeId: '7391234567890123456'
  });
  assert.equal(items[1].userId, '44');
  assert.equal(items[1].awemeId, '');

  assert.equal(normalizeDouyinDanmaku(null).length, 0);
  assert.equal(normalizeDouyinDanmaku({ danmaku_list: [] }).length, 0);
  assert.equal(
    normalizeDouyinDanmaku([{ text: '顶层数组', offset_time: 10, user_id: 1 }], '123')[0].awemeId,
    '123'
  );
});

test('弹幕时间格式化', () => {
  assert.equal(formatDanmakuTime(0), '00:00');
  assert.equal(formatDanmakuTime(1500), '00:01');
  assert.equal(formatDanmakuTime(65_000), '01:05');
  assert.equal(formatDanmakuTime(3_665_000), '1:01:05');
  assert.equal(formatDanmakuTime(-1), '00:00');
});

test('解码 B 站弹幕 protobuf', () => {
  const elemA = concat(
    fieldVarint(1, 9007199254740993n),
    fieldVarint(2, 1500),
    fieldVarint(3, 1),
    fieldVarint(4, 25),
    fieldVarint(5, 16777215),
    fieldBytes(6, '6939dc3c'),
    fieldBytes(7, '前方高能'),
    fieldVarint(8, 1700000000),
    fieldVarint(9, 10),
    fieldBytes(12, '1234567890123456789'),
    fieldVarint(13, 0)
  );
  const elemB = concat(
    fieldVarint(1, 2),
    fieldVarint(2, 3000),
    fieldBytes(6, 'deadbeef'),
    fieldBytes(7, '第二条')
  );
  // 顶层再加一个未知字段，验证跳过逻辑
  const reply = concat(
    fieldVarint(99, 123),
    fieldBytes(1, elemA),
    fieldBytes(1, elemB)
  );

  const elems = decodeDmSegReply(reply);
  assert.equal(elems.length, 2);
  assert.equal(elems[0].id, '1234567890123456789');
  assert.equal(elems[0].progress, 1500);
  assert.equal(elems[0].mode, 1);
  assert.equal(elems[0].fontsize, 25);
  assert.equal(elems[0].color, 16777215);
  assert.equal(elems[0].midHash, '6939dc3c');
  assert.equal(elems[0].content, '前方高能');
  assert.equal(elems[0].ctime, 1700000000);
  assert.equal(elems[1].id, '2');
  assert.equal(elems[1].content, '第二条');

  assert.deepEqual(decodeDmSegReply(new Uint8Array()), []);
  assert.throws(() => decodeDmSegReply(new Uint8Array([0x80])), /varint/);
});

test('CRC32 与 B 站 midHash 反查 UID', () => {
  assert.equal(crc32('49546492').toString(16).padStart(8, '0'), '6939dc3c');
  assert.equal(reverseMidHash('6939dc3c'), '49546492');
  assert.equal(reverseMidHash('6939DC3C'), '49546492');
  assert.equal(reverseMidHash('0x6939dc3c'), '49546492');

  for (const mid of ['12345678', '546195', '99999999']) {
    const hash = crc32(mid).toString(16).padStart(8, '0');
    assert.equal(reverseMidHash(hash), mid);
  }

  assert.equal(reverseMidHash(''), '');
  assert.equal(reverseMidHash('not-hex'), '');
  for (const uid of crackMidCandidates('00000000')) {
    assert.equal(crc32(uid).toString(16).padStart(8, '0'), '00000000');
  }
});

test('支持 9–10 位 B 站 UID 的 midHash 反查', () => {
  for (const mid of ['503147312', '1305416140']) {
    const hash = crc32(mid).toString(16).padStart(8, '0');
    assert.ok(crackMidCandidates(hash).includes(mid), `${mid} 应该在候选中`);
  }
});

test('支持 16 位 B 站 UID 的区间反查', () => {
  const mid = '3546621134506684';
  const hash = crc32(mid).toString(16).padStart(8, '0');

  assert.equal(isLikely16DigitUid(mid), true);
  assert.equal(isLikely16DigitUid('3546621134506683'), true);
  assert.equal(isLikely16DigitUid('3546621134516684'), false);
  assert.equal(isLikely16DigitUid('49546492'), false);

  const candidates = crack16DigitCandidates(hash, { prefixes: [35466] });
  assert.ok(candidates.includes(mid), '应反查出 16 位 UID');
  assert.equal(crc32(candidates[0]).toString(16).padStart(8, '0'), hash);
});

test('保留未加引号的长 ID，避免用已舍入的数字查询用户', () => {
  const text = '[{"text":"test","user_id":7514329355952030777,"danmaku_id":7716858978537459007}]';
  const [item] = normalizeDouyinDanmaku(parseDanmakuJson(text));
  assert.equal(item.userId, '7514329355952030777');
  assert.equal(item.id, '7716858978537459007');
  assert.equal(normalizeDouyinDanmaku(JSON.parse(text))[0].userId, '');
});

test('不同 B 站账号可以具有相同弹幕标识', () => {
  for (const mid of ['3546855071811837', '589195805']) {
    assert.equal(crc32(mid).toString(16), 'ee1379ee');
  }
});
