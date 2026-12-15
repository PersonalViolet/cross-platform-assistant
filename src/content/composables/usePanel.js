import { reactive } from 'vue';
import { EDITABLE_PLATFORMS } from '../../shared/platforms.js';
import { deleteMapping, loadMapping, saveEntry, saveMapping } from '../../shared/links.js';
import { describeError, friendlyMessage, requestFeed, FeedError, UID_RE } from '../lib/messaging.js';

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
  links: {},
  linkError: '',
  linkErrorKey: '',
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
  state.links = {};
  state.linkError = '';
  state.linkErrorKey = '';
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
  state.linkError = '';
  state.linkErrorKey = '';
  // 打开设置页时取消进行中的请求，避免旧响应把 phase 改回列表
  seq += 1;
  state.loading = false;
  state.loadingMore = false;
}

/** 打开「平台关联」编辑页（B 站 UID + 其他平台主页）。 */
export function showLinks() {
  state.phase = 'links';
  state.editing = true;
  state.linkError = '';
  state.linkErrorKey = '';
  state.moreError = '';
  seq += 1;
  state.loading = false;
  state.loadingMore = false;
}

export async function openPanel() {
  if (!state.secUid) return;

  state.isOpen = true;
  state.lightboxSrc = '';

  const secUid = state.secUid;
  const mapping = await loadMapping(secUid);
  if (state.secUid !== secUid || !state.isOpen) return;

  if (!mapping) {
    showSetup(false);
    return;
  }

  state.mapping = { uid: mapping.uid };
  state.links = { ...(mapping.links || {}) };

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

function displayNickname() {
  const nickname = String(state.nickname || '').trim();
  return nickname === '这位博主' ? '' : nickname;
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

    await saveMapping(secUid, uid, displayNickname());

    state.mapping = { uid };
    state.links = { ...state.links, bilibili: uid };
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

/**
 * 保存「平台关联」编辑页的全部字段。
 * B 站 UID 是动态来源，必填；其他平台留空即删除该条链接。
 * @param {Record<string, string>} values
 * @returns {Promise<boolean>}
 */
export async function submitLinks(values) {
  const secUid = state.secUid;
  if (!secUid) return false;

  state.linkError = '';
  state.linkErrorKey = '';

  const platforms = {};
  for (const platform of EDITABLE_PLATFORMS) {
    const raw = String(values?.[platform.id] ?? '').trim();

    if (!raw) {
      if (platform.id === 'bilibili') {
        state.linkError = 'B 站 UID 是查看动态的必填项，请填写，或点下方「解除全部关联」。';
        state.linkErrorKey = platform.id;
        return false;
      }
      continue;
    }

    const parsed = platform.parse(raw);
    if (!parsed) {
      state.linkError = `${platform.name}：${platform.invalidHint}`;
      state.linkErrorKey = platform.id;
      return false;
    }

    platforms[platform.id] = parsed;
  }

  const previousUid = state.mapping?.uid || '';
  const nextUid = platforms.bilibili;
  const uidChanged = nextUid !== previousUid;

  try {
    // 换 B 站账号时先确认账号存在，避免把错误 UID 写进存储
    const data = uidChanged ? await requestFeed(nextUid, '', true) : null;
    if (state.secUid !== secUid) return false;

    await saveEntry(secUid, { nickname: displayNickname(), platforms });
    if (state.secUid !== secUid) return false;

    state.links = { ...platforms };
    state.mapping = { uid: nextUid };
    state.editing = false;

    if (data) {
      state.author = data.author || null;
      state.items = data.items;
      state.offset = data.offset || '';
      state.hasMore = Boolean(data.hasMore);
      state.loadedSecUid = secUid;
    }

    if (uidChanged) {
      state.phase = state.items.length ? 'list' : 'empty';
    } else {
      await backToList();
    }
    return true;
  } catch (error) {
    if (state.secUid === secUid) {
      state.linkError = describeError(error);
      state.linkErrorKey = 'bilibili';
    }
    return false;
  }
}

export async function unlinkAccount() {
  if (!state.secUid) return;

  await deleteMapping(state.secUid);

  state.mapping = null;
  state.links = {};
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
