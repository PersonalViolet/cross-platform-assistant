<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { EDITABLE_PLATFORMS, PROFILE_PLATFORMS, getPlatform } from '../shared/platforms.js';
import {
  deleteEntry,
  exportEntries,
  importEntries,
  listEntries,
  saveEntry
} from '../shared/links.js';
import EditorForm from './EditorForm.vue';

const entries = ref([]);
const loading = ref(true);
const query = ref('');
const adding = ref(false);
const editing = ref('');
const newSecUid = ref('');
const draft = ref(emptyDraft());
const error = ref('');
const toast = ref('');
const pendingDelete = ref('');
const mainEl = ref(null);

let toastTimer = null;

function emptyDraft() {
  return {
    nickname: '',
    platforms: Object.fromEntries(EDITABLE_PLATFORMS.map((platform) => [platform.id, '']))
  };
}

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  if (!keyword) return entries.value;

  return entries.value.filter((entry) => {
    const haystack = [
      entry.nickname,
      entry.secUid,
      ...Object.values(entry.platforms || {}).map((item) => item.id),
      ...Object.keys(entry.platforms || {}).map((id) => getPlatform(id)?.name || id)
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(keyword);
  });
});

function nicknameOf(entry) {
  return entry.nickname || '未命名创作者';
}

function shortSec(secUid) {
  return secUid.length > 18 ? `${secUid.slice(0, 10)}…${secUid.slice(-4)}` : secUid;
}

function formatTime(timestamp) {
  const diff = Date.now() - Number(timestamp || 0);
  if (!Number.isFinite(diff) || diff < 0) return '刚刚';
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return new Date(timestamp).toLocaleDateString('zh-CN');
}

function platformLinks(entry) {
  const links = [];
  for (const platform of PROFILE_PLATFORMS) {
    const id =
      platform.id === 'douyin' ? entry.secUid : entry.platforms?.[platform.id]?.id;
    if (id) links.push({ platform, url: platform.profileUrl(id) });
  }
  return links;
}

function showToast(message) {
  toast.value = message;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
    toastTimer = null;
  }, 2600);
}

async function refresh() {
  entries.value = await listEntries();
}

function startAdd() {
  editing.value = '';
  pendingDelete.value = '';
  error.value = '';
  newSecUid.value = '';
  draft.value = emptyDraft();
  adding.value = true;
  nextTick(() => mainEl.value?.scrollTo({ top: 0 }));
}

function startEdit(entry) {
  adding.value = false;
  pendingDelete.value = '';
  error.value = '';
  editing.value = entry.secUid;
  newSecUid.value = '';
  draft.value = {
    nickname: entry.nickname || '',
    platforms: Object.fromEntries(
      EDITABLE_PLATFORMS.map((platform) => [platform.id, entry.platforms?.[platform.id]?.id || ''])
    )
  };
  nextTick(() => mainEl.value?.querySelector('.editor')?.scrollIntoView({ block: 'nearest' }));
}

function cancel() {
  adding.value = false;
  editing.value = '';
  newSecUid.value = '';
  error.value = '';
}

function collectPlatforms(values) {
  const platforms = {};
  for (const platform of EDITABLE_PLATFORMS) {
    const raw = String(values?.[platform.id] ?? '').trim();
    if (!raw) continue;

    const parsed = platform.parse(raw);
    if (!parsed) throw new Error(`${platform.name}：${platform.invalidHint}`);
    platforms[platform.id] = parsed;
  }
  return platforms;
}

async function submit() {
  error.value = '';
  const wasAdding = adding.value;

  try {
    const platforms = collectPlatforms(draft.value.platforms);
    if (!Object.keys(platforms).length) {
      throw new Error('至少填写一个平台主页或账号 ID。');
    }

    const secUid = wasAdding ? getPlatform('douyin').parse(newSecUid.value) : editing.value;
    if (!secUid) {
      throw new Error('抖音主页链接或 sec_uid 无法识别，请检查。');
    }

    await saveEntry(secUid, { nickname: draft.value.nickname, platforms });
    await refresh();

    adding.value = false;
    editing.value = '';
    newSecUid.value = '';
    showToast(wasAdding ? '已添加关联' : '已保存');
  } catch (err) {
    error.value = err?.message || '保存失败';
  }
}

function askDelete(entry) {
  pendingDelete.value = entry.secUid;
}

async function confirmDelete(entry) {
  await deleteEntry(entry.secUid);
  pendingDelete.value = '';
  if (editing.value === entry.secUid) editing.value = '';
  await refresh();
  showToast('已删除');
}

async function download() {
  const data = await exportEntries();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cross-platform-assistant-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast(`已导出 ${Object.keys(data.entries).length} 条关联`);
}

async function onImport(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  try {
    const payload = JSON.parse(await file.text());
    const stats = await importEntries(payload);
    await refresh();
    showToast(
      `导入完成：新增 ${stats.added}，更新 ${stats.updated}` +
        (stats.skipped ? `，跳过 ${stats.skipped}` : '')
    );
  } catch (err) {
    showToast(`导入失败：${err?.message || '文件格式不正确'}`);
  }
}

onMounted(async () => {
  await refresh();
  loading.value = false;
});

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <div class="pop">
    <header class="header">
      <span class="logo">跨</span>
      <div>
        <div class="title">跨平台助手</div>
        <div class="count">{{ entries.length }} 位创作者</div>
      </div>
      <span class="spacer" />
      <button class="tbtn" type="button" @click="download">导出</button>
      <label class="tbtn" title="从 JSON 文件导入关联">
        导入
        <input
          id="popup-import"
          name="import"
          type="file"
          accept="application/json,.json"
          hidden
          @change="onImport"
        >
      </label>
    </header>

    <div class="toolbar">
      <input
        id="popup-search"
        v-model="query"
        class="search"
        name="search"
        type="search"
        placeholder="搜索昵称 / sec_uid / 平台账号"
        aria-label="搜索关联"
      >
      <button class="add-btn" type="button" @click="startAdd">+ 添加</button>
    </div>

    <main ref="mainEl" class="main">
      <EditorForm
        v-if="adding"
        v-model:sec-uid="newSecUid"
        :draft="draft"
        :error="error"
        title="添加关联"
        submit-label="添加"
        show-sec-uid
        @submit="submit"
        @cancel="cancel"
      />

      <div v-if="loading" class="empty">
        <p>加载中…</p>
      </div>

      <div v-else-if="!entries.length" class="empty">
        <h3>还没有关联</h3>
        <p>
          打开抖音博主主页，从面板里设置关联；<br>
          也可以点「+ 添加」手动填入主页链接。
        </p>
      </div>

      <div v-else-if="!filtered.length" class="empty">
        <p>没有匹配的关联。</p>
      </div>

      <ul v-else class="list">
        <li v-for="entry in filtered" :key="entry.secUid" class="item">
          <div class="item-top">
            <div class="who">
              <div class="name">{{ nicknameOf(entry) }}</div>
              <div class="sub">{{ shortSec(entry.secUid) }} · {{ formatTime(entry.updatedAt) }}</div>
            </div>
            <div class="acts">
              <template v-if="pendingDelete === entry.secUid">
                <button class="linkbtn danger" type="button" @click="confirmDelete(entry)">
                  确认删除
                </button>
                <button class="linkbtn" type="button" @click="pendingDelete = ''">取消</button>
              </template>
              <template v-else>
                <button class="linkbtn" type="button" @click="startEdit(entry)">编辑</button>
                <button class="linkbtn danger" type="button" @click="askDelete(entry)">删除</button>
              </template>
            </div>
          </div>

          <EditorForm
            v-if="editing === entry.secUid"
            :draft="draft"
            :error="error"
            title="编辑关联"
            @submit="submit"
            @cancel="cancel"
          />

          <div class="chips">
            <a
              v-for="link in platformLinks(entry)"
              :key="link.platform.id"
              class="chip"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              :title="`打开${link.platform.name}主页`"
            >
              <span class="dot" :style="{ background: link.platform.color }">
                {{ link.platform.short }}
              </span>
              {{ link.platform.name }}
            </a>
          </div>
        </li>
      </ul>
    </main>

    <footer class="footer">关联数据只保存在本机 · 不上传服务器</footer>
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>
