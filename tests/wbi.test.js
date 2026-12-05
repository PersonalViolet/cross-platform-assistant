import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { mixinKey, plainQuery, signedQuery } from '../src/background/wbi.js';

const KEYS = {
  imgKey: '7cd084941338484aae1ad9425b84077c',
  subKey: '4932caff0ff746eab6f01bf08b70ac45'
};

test('mixinKey 是密钥表重排后的前 32 位', () => {
  // 与线上 B 站 WBI 算法对齐的回归值，重构时不允许变化
  assert.equal(mixinKey(KEYS), 'ea1db124af3c7062474693fa704f4ff8');
});

test('signedQuery 参数排序、带 wts 与 w_rid', () => {
  const query = signedQuery({ host_mid: '546195', features: 'itemOpusStyle' }, KEYS, 1700000000);

  assert.equal(
    query,
    'features=itemOpusStyle&host_mid=546195&wts=1700000000&w_rid=655a5cf35e2815989c26dc67c7382252'
  );
});

test('w_rid 等于 md5(排序后的查询串 + mixinKey)', () => {
  const wts = 1700000000;
  const base = `features=itemOpusStyle&host_mid=546195&wts=${wts}`;
  const expected = createHash('md5').update(base + mixinKey(KEYS)).digest('hex');

  assert.ok(signedQuery({ host_mid: '546195', features: 'itemOpusStyle' }, KEYS, wts).endsWith(`&w_rid=${expected}`));
});

test('WBI 不接受的字符会被剔除', () => {
  const query = signedQuery({ keyword: "a b!c'd(e)f*g" }, KEYS, 1700000000);

  assert.match(query, /^keyword=a%20bcdefg&wts=1700000000&w_rid=[0-9a-f]{32}$/);
});

test('拿不到 WBI key 时退化为普通 URL 编码', () => {
  assert.equal(plainQuery({ host_mid: '546195', features: 'a b' }), 'host_mid=546195&features=a+b');
});
