import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCount } from '../src/content/lib/format.js';

test('formatCount 输出「万 / 亿」缩写', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(9999), '9999');
  assert.equal(formatCount(10000), '1万');
  assert.equal(formatCount(12345), '1.2万');
  assert.equal(formatCount(100000000), '1亿');
  assert.equal(formatCount(150000000), '1.5亿');
});

test('formatCount 对空值不抛错', () => {
  assert.equal(formatCount(undefined), '0');
  assert.equal(formatCount(null), '0');
  assert.equal(formatCount('abc'), '0');
});
