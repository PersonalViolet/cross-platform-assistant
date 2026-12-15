import assert from 'node:assert/strict';
import test from 'node:test';

import { PLATFORMS, getPlatform } from '../src/shared/platforms.js';

/**
 * 平台注册表测试：主页链接与纯 ID 都要能解析成平台 ID，
 * 各平台生成的跳转链接要可用。
 */

test('B 站支持 UID 和空间主页链接', () => {
  const bili = getPlatform('bilibili');

  assert.equal(bili.parse('546195'), '546195');
  assert.equal(bili.parse('https://space.bilibili.com/546195'), '546195');
  assert.equal(bili.parse('https://space.bilibili.com/546195/'), '546195');
  assert.equal(bili.parse('https://www.bilibili.com/video/BV1xx'), '');
  assert.equal(bili.parse('abc'), '');
});

test('小红书取用户主页 ID', () => {
  const xhs = getPlatform('xiaohongshu');

  assert.equal(xhs.parse('5f8a9c0d1e2b3a4c5d6e7f80'), '5f8a9c0d1e2b3a4c5d6e7f80');
  assert.equal(
    xhs.parse('https://www.xiaohongshu.com/user/profile/5f8a9c0d1e2b3a4c5d6e7f80?xsec=1'),
    '5f8a9c0d1e2b3a4c5d6e7f80'
  );
  assert.equal(xhs.parse('https://example.com/user/profile/5f8a9c0d1e2b3a4c5d6e7f80'), '');
});

test('微博支持数字 UID 与昵称', () => {
  const weibo = getPlatform('weibo');

  assert.equal(weibo.parse('1234567890'), '1234567890');
  assert.equal(weibo.parse('https://weibo.com/u/1234567890'), '1234567890');
  assert.equal(weibo.parse('https://weibo.com/n/某某'), '某某');
  assert.equal(weibo.profileUrl('1234567890'), 'https://weibo.com/u/1234567890');
  assert.equal(weibo.profileUrl('某某'), 'https://weibo.com/%E6%9F%90%E6%9F%90');
});

test('抖音支持 sec_uid 与主页链接', () => {
  const douyin = getPlatform('douyin');

  assert.equal(douyin.parse('MS4wLjABAAAA_test'), 'MS4wLjABAAAA_test');
  assert.equal(
    douyin.parse('https://www.douyin.com/user/MS4wLjABAAAA_test?from=search'),
    'MS4wLjABAAAA_test'
  );
  assert.equal(douyin.parse('https://www.douyin.com/video/123456'), '');
  assert.equal(douyin.parse('ab'), '');
});

test('快手与知乎取主页路径最后一段', () => {
  assert.equal(getPlatform('kuaishou').parse('https://www.kuaishou.com/profile/3xabc'), '3xabc');
  assert.equal(getPlatform('zhihu').parse('https://www.zhihu.com/people/someone'), 'someone');
});

test('所有平台都能生成主页链接', () => {
  for (const platform of PLATFORMS) {
    const url = platform.profileUrl('demo');
    assert.match(url, /^https:\/\//, `${platform.id} 的主页链接格式异常：${url}`);
  }
});
