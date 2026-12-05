import { reactive } from 'vue';
import { describeError, friendlyMessage, requestFeed, FeedError, UID_RE } from '../lib/messaging.js';
import { deleteMapping, loadMapping, saveMapping } from '../lib/storage.js';

/**
 * 面板的唯一状态源。
 *
 * 重构前所有状态散在 content.js 的闭包变量里，靠 renderXxx() 手动同步 DOM；
 * 现在改成一份 reactive state，组件只负责按状态渲染。
 *
 * phase: idle（未打开）→ setup / loading / list / empty / error
 */
export const state = reactive({
  secUid: '',
  nickname: '',
  isOpen: false,
  phase: 'idle',
  editing: false,
  mapping: null,
  author: null,
  items: [],
  offset: '',
  hasMore: false,
  loading: false,
  loadingMore: false,
  loadedSecUid: '',
  errorText: '',
  moreError: '',
  setupError: '',
  lightboxSrc: ''
});

/** 请求序号：切换博主 / 关闭面板后，旧请求的结果直接丢弃。 */
let seq = 0;

function resetFeed() {
  state.phase = 'idle';
  state.editing = false;
  state.mapping = null;
  state.author = null;
  state.items = [];
  state.offset = '';
  state.hasMore = false;
  state.loading = false;
  state.loadingMore = false;
  state.loadedSecUid = '';
  state.errorText = '';
  state.moreError = '';
  state.setupError = '';
  state.lightboxSrc = '';
}

/** 抖音 SPA 路由变化后同步当前博主；换了博主就整体重置。 */
export function setProfile(profile) {
  if (!profile) {
    clearProfile();
    return;
  }

  if (state.secUid !== profile.secUid) {
    state.secUid = profile.secUid;
    state.isOpen = false;
    seq += 1;
    resetFeed();
  }

  state.nickname = profile.nickname;
}

export function clearProfile() {
  state.secUid = '';
  state.nickname = '';
  state.isOpen = false;
  seq += 1;
  resetFeed();
}

export function showSetup(editing = false) {
  state.phase = 'setup';
  state.editing = editing;
  state.setupError = '';
  state.moreError = '';
}

export async function openPanel() {
  if (!state.secUid) return;

  state.isOpen = true;
  state.lightboxSrc = '';

  const secUid = state.secUid;
  const mapping = await loadMapping(secUid);
  if (state.secUid !== secUid || !state.isOpen) return;

  state.mapping = mapping;

  if (!mapping) {
    showSetup(false);
    return;
  }

  if (state.loadedSecUid === secUid && state.items.length) {
    state.phase = 'list';
    return;
  }

  await loadFeed();
}

export function closePanel() {
  state.isOpen = false;
  state.lightboxSrc = '';
  state.loading = false;
  state.loadingMore = false;
  seq += 1;
}

export function openLightbox(src) {
  if (src) state.lightboxSrc = src;
}

export function closeLightbox() {
  state.lightboxSrc = '';
}

/**
 * @param {{ force?: boolean, more?: boolean }} [options]
 */
export async function loadFeed({ force = false, more = false } = {}) {
  if (!state.mapping) {
    showSetup(false);
    return;
  }
  if (state.loading || state.loadingMore) return;

  const seqAtStart = ++seq;
  const secUid = state.secUid;
  const uid = state.mapping.uid;

  state.moreError = '';

  if (more) {
    state.loadingMore = true;
  } else {
    state.loading = true;
    state.errorText = '';
    state.phase = 'loading';
  }

  try {
    const data = await requestFeed(uid, more ? state.offset : '', force);
    if (seqAtStart !== seq || state.secUid !== secUid) return;

    if (more) {
      const seen = new Set(state.items.map((item) => item.id));
      state.items = state.items.concat(data.items.filter((item) => !seen.has(item.id)));
    } else {
      state.items = data.items;
    }

    state.offset = data.offset || '';
    state.hasMore = Boolean(data.hasMore);
    if (data.author) state.author = data.author;
    state.loadedSecUid = secUid;
    state.phase = state.items.length ? 'list' : 'empty';
  } catch (error) {
    if (seqAtStart !== seq || state.secUid !== secUid) return;

    if (more) {
      state.moreError = friendlyMessage(error);
    } else {
      state.errorText = describeError(error);
      state.phase = 'error';
    }
  } finally {
    if (seqAtStart === seq) {
      state.loading = false;
      state.loadingMore = false;
    }
  }
}

export function loadMore() {
  if (!state.mapping || !state.hasMore || state.loading || state.loadingMore) return;
  loadFeed({ more: true });
}

export async function refreshFeed() {
  if (!state.mapping) return;
  await loadFeed({ force: true });
}

/** @returns {Promise<boolean>} 是否保存成功 */
export async function submitUid(rawUid) {
  const uid = String(rawUid ?? '').trim();
  if (!UID_RE.test(uid)) {
    state.setupError = friendlyMessage(new FeedError('BAD_UID'));
    return false;
  }

  const secUid = state.secUid;
  if (!secUid) return false;

  state.setupError = '';

  try {
    const data = await requestFeed(uid, '', true);
    if (state.secUid !== secUid) return false;

    await saveMapping(secUid, uid);

    state.mapping = { uid };
    state.author = data.author || null;
    state.items = data.items;
    state.offset = data.offset || '';
    state.hasMore = Boolean(data.hasMore);
    state.loadedSecUid = secUid;
    state.editing = false;
    state.phase = state.items.length ? 'list' : 'empty';
    return true;
  } catch (error) {
    if (state.secUid === secUid) state.setupError = describeError(error);
    return false;
  }
}

export async function unlinkAccount() {
  if (!state.secUid) return;

  await deleteMapping(state.secUid);

  state.mapping = null;
  state.author = null;
  state.items = [];
  state.offset = '';
  state.hasMore = false;
  state.loadedSecUid = '';
  state.loading = false;
  state.loadingMore = false;
  seq += 1;

  showSetup(false);
}

export async function backToList() {
  if (state.items.length) {
    state.phase = 'list';
    return;
  }
  if (state.mapping) await loadFeed();
}
