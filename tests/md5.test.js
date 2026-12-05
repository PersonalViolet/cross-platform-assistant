import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { md5 } from '../src/background/md5.js';

test('md5 与标准测试向量一致', () => {
  assert.equal(md5(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5('abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(md5('The quick brown fox jumps over the lazy dog'), '9e107d9d372bb6826bd81d3542a419d6');
});

test('md5 与 node:crypto 对 UTF-8 / 长文本结果一致', () => {
  const samples = [
    '跨平台助手',
    'B站动态 🎉',
    'a'.repeat(1000),
    '中文'.repeat(37),
    '0'.repeat(55),
    '1'.repeat(56),
    '2'.repeat(64)
  ];

  for (const sample of samples) {
    const expected = createHash('md5').update(sample, 'utf8').digest('hex');
    assert.equal(md5(sample), expected, `md5(${sample.slice(0, 16)}…) 不一致`);
  }
});
