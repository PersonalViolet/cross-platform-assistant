import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * 关联存储层测试：覆盖 v1 → v2 迁移、多平台保存/删除、导入导出。
 * 用内存里的 chrome.storage.local 代替扩展 API。
 */

const store = {};

globalThis.chrome = {
  storage: {
    local: {
      async get(key) {
        if (typeof key === 'string' && key in store) {
          return { [key]: structuredClone(store[key]) };
        }
        return {};
      },
      async set(patch) {
        for (const [key, value] of Object.entries(patch)) {
          store[key] = structuredClone(value);
        }
      }
    }
  }
};

const {
  deleteEntry,
  exportEntries,
  importEntries,
  listEntries,
  loadEntry,
  loadMapping,
  normalizeEntry,
  removePlatform,
  saveEntry,
  setPlatform
} = await import('../src/shared/links.js');

const SEC_A = 'MS4wLjABAAAAsecA';
const SEC_B = 'MS4wLjABAAAAsecB';
const XHS_ID = '5f8a9c0d1e2b3a4c5d6e7f80';

function reset() {
  for (const key of Object.keys(store)) delete store[key];
}

test('v1 记录 { uid } 归一化成 v2', () => {
  const entry = normalizeEntry({ uid: '546195', updatedAt: 100 });

  assert.equal(entry.nickname, '');
  assert.equal(entry.updatedAt, 100);
  assert.deepEqual(entry.platforms, {
    bilibili: { id: '546195', updatedAt: 100 }
  });
});

test('读取旧数据时自动迁移，UID 不丢', async () => {
  reset();
  store.dyBiliMap = { [SEC_A]: { uid: '546195', updatedAt: 1 } };

  const mapping = await loadMapping(SEC_A);

  assert.equal(mapping.uid, '546195');
  assert.deepEqual(mapping.links, { bilibili: '546195' });
});

test('保存多平台关联并出现在列表中', async () => {
  reset();

  await saveEntry(SEC_A, {
    nickname: '张三',
    platforms: { bilibili: '546195', xiaohongshu: XHS_ID }
  });

  const entry = await loadEntry(SEC_A);
  assert.equal(entry.nickname, '张三');
  assert.equal(entry.platforms.bilibili.id, '546195');
  assert.equal(entry.platforms.xiaohongshu.id, XHS_ID);

  const mapping = await loadMapping(SEC_A);
  assert.deepEqual(mapping.links, { bilibili: '546195', xiaohongshu: XHS_ID });

  const list = await listEntries();
  assert.equal(list.length, 1);
  assert.equal(list[0].secUid, SEC_A);
});

test('非法平台 ID 在写入时被丢弃', async () => {
  reset();

  await saveEntry(SEC_A, {
    platforms: { bilibili: 'abc', weibo: '1234567890' }
  });

  const entry = await loadEntry(SEC_A);
  assert.equal(entry.platforms.bilibili, undefined);
  assert.equal(entry.platforms.weibo.id, '1234567890');
});

test('只更新一个平台时保留其他平台', async () => {
  reset();

  await saveEntry(SEC_A, { platforms: { bilibili: '1', weibo: '1234567890' } });
  await setPlatform(SEC_A, 'bilibili', '2');

  const entry = await loadEntry(SEC_A);
  assert.equal(entry.platforms.bilibili.id, '2');
  assert.equal(entry.platforms.weibo.id, '1234567890');
});

test('非法值更新平台会抛错', async () => {
  reset();
  await assert.rejects(() => setPlatform(SEC_A, 'weibo', '!!'), /微博/);
});

test('删除最后一个平台时整条记录被清理', async () => {
  reset();

  await saveEntry(SEC_A, { platforms: { bilibili: '546195' } });
  await removePlatform(SEC_A, 'bilibili');

  assert.equal(await loadEntry(SEC_A), null);
  assert.equal(await loadMapping(SEC_A), null);
});

test('删除平台但还有其他平台时保留记录', async () => {
  reset();

  await saveEntry(SEC_A, { platforms: { bilibili: '546195', weibo: '1234567890' } });
  await removePlatform(SEC_A, 'weibo');

  const entry = await loadEntry(SEC_A);
  assert.equal(entry.platforms.weibo, undefined);
  assert.equal(entry.platforms.bilibili.id, '546195');
});

test('导出后可以完整导入', async () => {
  reset();
  await saveEntry(SEC_A, { nickname: 'A', platforms: { bilibili: '1' } });
  await saveEntry(SEC_B, { nickname: 'B', platforms: { bilibili: '2', zhihu: 'someone' } });

  const dump = await exportEntries();
  assert.equal(dump.schemaVersion, 2);

  reset();
  const stats = await importEntries(dump);

  assert.deepEqual(stats, { added: 2, updated: 0, skipped: 0 });
  assert.equal((await loadEntry(SEC_A)).nickname, 'A');
  assert.equal((await loadEntry(SEC_B)).platforms.zhihu.id, 'someone');
});

test('导入时合并已有记录并可跳过损坏条目', async () => {
  reset();
  await saveEntry(SEC_A, { nickname: '旧', platforms: { bilibili: '1' } });

  const stats = await importEntries({
    entries: {
      [SEC_A]: { nickname: '新', platforms: { bilibili: '2' } },
      [SEC_B]: { nickname: 'B', platforms: { bilibili: '3' } },
      '!!': { nickname: 'bad key', platforms: { bilibili: '4' } },
      MS4wLjABAAAAbroken: { nickname: '空' }
    }
  });

  assert.deepEqual(stats, { added: 1, updated: 1, skipped: 2 });
  assert.equal((await loadEntry(SEC_A)).nickname, '新');
});

test('导入非法 JSON 结构会报错', async () => {
  await assert.rejects(() => importEntries(null), /缺少 entries/);
  await assert.rejects(() => importEntries([1, 2]), /缺少 entries/);
});

test('deleteEntry 删除整条关联', async () => {
  reset();
  await saveEntry(SEC_A, { platforms: { bilibili: '1' } });

  assert.equal(await deleteEntry(SEC_A), true);
  assert.equal(await deleteEntry(SEC_A), false);
  assert.equal((await listEntries()).length, 0);
});
