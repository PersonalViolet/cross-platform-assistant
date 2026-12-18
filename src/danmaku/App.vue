<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ICONS } from '../content/lib/icons.js';
import { formatDanmakuTime } from '../shared/danmaku.js';
import {
  closePicker,
  clearSenderFilter,
  closePanel,
  hideHover,
  keepHover,
  openPickedCandidate,
  openPanel,
  picker,
  refreshDanmaku,
  scheduleHideHover,
  selectSender,
  state,
  viewHoverUser,
  viewItemSender
} from './composables/useDanmaku.js';

const bodyEl = ref(null);
const showCount = ref(150);

const platformName = computed(() =>
  state.context?.platform === 'bilibili' ? 'B站' : '抖音'
);

const title = computed(() => {
  if (state.video?.title) return state.video.title;
  if (state.pageTitle) return state.pageTitle;
  return state.context?.platform === 'bilibili'
    ? `B站视频 ${state.context?.bvid || `av${state.context?.aid || ''}`}`
    : '抖音视频';
});

const senderCount = computed(
  () => new Set(state.items.map((item) => item.senderKey || 'unknown')).size
);

const senders = computed(() => {
  const map = new Map();
  for (const item of state.items) {
    const key =
      item.senderKey ||
      (item.mid
        ? `mid:${item.mid}`
        : item.userId
          ? `douyin:${item.userId}`
          : item.midHash
            ? `hash:${item.midHash}`
            : 'unknown');
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        count: 0,
        mid: item.mid || '',
        userId: item.userId || '',
        midHash: item.midHash || '',
        name: item.userName || item.senderName || ''
      };
      map.set(key, entry);
    }
    entry.count += 1;
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, 12);
});

function senderLabel(sender) {
  if (sender?.name) return sender.name;
  if (sender?.mid) return `UID ${sender.mid}`;
  if (sender?.userId) return `用户 ${sender.userId}`;
  if (sender?.midHash) return `hash ${sender.midHash}`;
  if (typeof sender === 'string') {
    const mid = sender.startsWith('mid:') ? sender.slice(4) : '';
    if (mid) return `UID ${mid}`;
    const userId = sender.startsWith('douyin:') ? sender.slice(7) : '';
    if (userId) return `用户 ${userId}`;
    const hash = sender.startsWith('hash:') ? sender.slice(5) : '';
    if (hash) return `hash ${hash}`;
  }
  return '未知发送者';
}

const filtered = computed(() => {
  const keyword = state.query.trim().toLowerCase();
  return state.items.filter((item) => {
    if (state.filterSender && item.senderKey !== state.filterSender) return false;
    if (!keyword) return true;
    const haystack = [
      item.content,
      item.mid,
      item.midHash,
      item.userId,
      item.senderKey,
      item.senderName,
      item.userName
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(keyword);
  });
});

const visibleItems = computed(() => filtered.value.slice(0, showCount.value));

const emptyTitle = computed(() =>
  state.context?.platform === 'douyin' ? '还没有捕获到弹幕' : '暂时没有弹幕'
);

const emptyMessage = computed(() => {
  if (state.context?.platform === 'douyin') {
    return state.hint
      ? '抖音弹幕由页面按时间段加载。请确认视频正在播放，或拖动进度条、打开弹幕列表后再看；页面请求弹幕后会自动出现在这里。'
      : '等待页面加载弹幕… 如果一直没有出现，可以播放视频或拖动进度条触发弹幕请求。';
  }
  return '这个视频可能没有公开弹幕，或者 B 站接口暂时没有返回数据。稍等几秒再点“重新加载”试试。';
});

const footerText = computed(() =>
  state.context?.platform === 'douyin'
    ? '同文弹幕可能来自不同用户，请核对播放时间'
    : '相同标识可能对应多个账号，反查结果仅供参考'
);

function spaceUrl(mid) {
  return `https://space.bilibili.com/${encodeURIComponent(mid)}`;
}

function formatDate(value) {
  const n = Number(value);
  if (!n) return '';
  const date = new Date(n > 1e12 ? n : n * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function itemKey(item) {
  return (
    item.id ||
    `${item.progress}:${item.content}:${item.mid || item.userId || item.midHash || ''}`
  );
}

function handleKeydown(event) {
  if (event.key !== 'Escape' || !state.isOpen) return;
  if (picker.open) {
    event.stopPropagation();
    closePicker();
    return;
  }
  event.stopPropagation();
  closePanel();
}

const hoverLabel = computed(() => {
  if (state.hover.platform === 'bilibili' && !state.hover.uid) return '查看候选';
  if (state.hover.platform === 'douyin' && state.hover.ambiguous) return '同文弹幕';
  return '查看发送者';
});

const hoverStyle = computed(() => {
  const margin = 10;
  const width = 128;
  const height = 38;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.min(Math.max(margin, state.hover.x - width / 2), Math.max(margin, viewportWidth - width - margin));
  const top = Math.min(Math.max(margin, state.hover.y + 68 > viewportHeight ? state.hover.y - 60 : state.hover.y + 25), Math.max(margin, viewportHeight - height - margin));
  return { left: `${left}px`, top: `${top}px` };
});

watch(
  () => [state.contextKey, state.filterSender, state.query],
  () => {
    showCount.value = 150;
  }
);

watch(
  () => state.contextKey,
  async () => {
    await nextTick();
    if (bodyEl.value) bodyEl.value.scrollTop = 0;
  }
);

onMounted(() => document.addEventListener('keydown', handleKeydown, true));
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown, true);
});
</script>

<template>
  <button
    v-if="state.context && !state.isOpen"
    class="float-entry dm-entry"
    type="button"
    aria-haspopup="dialog"
    @click="openPanel"
  >
    <span v-html="ICONS.danmaku" />
    <span>弹幕发送者</span>
  </button>

  <div
    class="drawer dm-drawer"
    :class="{ open: state.isOpen }"
    role="dialog"
    aria-label="弹幕发送者"
    :inert="!state.isOpen"
    @mouseenter="hideHover"
  >
    <header class="head dm-head">
      <div class="head-top">
        <div class="brand">
          <span class="brand-icon" v-html="ICONS.danmaku" />
          <span>弹幕发送者</span>
        </div>
        <span class="dm-platform">{{ platformName }}</span>
        <div class="spacer" />
        <button
          class="icon-btn"
          :class="{ 'is-loading': state.loading }"
          type="button"
          title="刷新"
          aria-label="刷新"
          :disabled="state.loading"
          @click="refreshDanmaku"
          v-html="ICONS.refresh"
        />
        <button
          class="icon-btn"
          type="button"
          title="关闭 (Esc)"
          aria-label="关闭"
          @click="closePanel"
          v-html="ICONS.close"
        />
      </div>
      <div class="dm-video">
        <div class="dm-video-title" :title="title">{{ title }}</div>
        <div class="dm-video-sub">
          {{ state.items.length }} 条弹幕 · {{ senderCount }} {{ platformName === 'B站' ? '个弹幕标识' : '位发送者' }}
        </div>
      </div>
    </header>

    <div ref="bodyEl" class="body">
      <template v-if="state.isOpen">
        <template v-if="state.loading">
          <div v-for="index in 3" :key="index" class="card skel">
            <div class="sk-line sk-tag" />
            <div class="sk-line sk-text" />
            <div class="sk-line sk-text short" />
          </div>
        </template>

        <div v-else-if="state.errorText" class="state">
          <div class="state-art" v-html="ICONS.error" />
          <h3>弹幕加载失败</h3>
          <p>{{ state.errorText }}</p>
          <div class="state-actions">
            <button class="primary" type="button" @click="refreshDanmaku">重新加载</button>
          </div>
        </div>

        <div v-else-if="!state.items.length" class="state">
          <div class="state-art" v-html="ICONS.empty" />
          <h3>{{ emptyTitle }}</h3>
          <p>{{ emptyMessage }}</p>
          <div v-if="state.context?.platform === 'bilibili'" class="state-actions">
            <button class="primary" type="button" @click="refreshDanmaku">重新加载</button>
          </div>
        </div>

        <template v-else>
          <div class="dm-toolbar">
            <input
              v-model="state.query"
              class="dm-search"
              type="search"
              name="danmaku-search"
              placeholder="搜索弹幕内容或发送者"
              aria-label="搜索弹幕"
            >
            <span class="dm-result-count">{{ filtered.length }} / {{ state.items.length }}</span>
          </div>

          <div v-if="senders.length" class="dm-senders" aria-label="发送者统计">
            <button
              v-for="sender in senders"
              :key="sender.key"
              class="dm-sender-chip"
              :class="{ active: state.filterSender === sender.key }"
              type="button"
              :title="`只看 ${senderLabel(sender)} 发送的弹幕`"
              @click="selectSender(sender.key)"
            >
              <span class="dm-sender-label">{{ senderLabel(sender) }}</span>
              <span class="dm-sender-count">{{ sender.count }}</span>
            </button>
          </div>

          <div v-if="state.filterSender" class="dm-filter-bar">
            <span>正在查看：{{ senderLabel(state.filterSender) }}</span>
            <button class="dm-linkbtn" type="button" @click="clearSenderFilter">清除筛选</button>
          </div>

          <div v-if="state.senderLoading" class="dm-sender-card">
            正在加载发送者资料…
          </div>
          <div v-else-if="state.senderCard" class="dm-sender-card">
            <img
              v-if="state.senderCard.face"
              class="dm-sender-avatar"
              :src="state.senderCard.face"
              alt=""
              width="36"
              height="36"
              referrerpolicy="no-referrer"
            >
            <div class="dm-sender-info">
              <div class="dm-sender-name">
                {{ state.senderCard.name || `UID ${state.senderCard.mid}` }}
              </div>
              <div class="dm-sender-sign">{{ state.senderCard.sign || `UID ${state.senderCard.mid}` }}</div>
            </div>
            <a
              class="dm-linkbtn"
              :href="spaceUrl(state.senderCard.mid)"
              target="_blank"
              rel="noopener noreferrer"
            >打开主页 ↗</a>
          </div>

          <div class="dm-list">
            <div v-for="item in visibleItems" :key="itemKey(item)" class="dm-item">
              <span class="dm-time">{{ formatDanmakuTime(item.progress) }}</span>
              <div class="dm-main">
                <div class="dm-text">{{ item.content }}</div>
                <div class="dm-meta">
                  <span class="dm-uid">
                    <template v-if="item.mid">UID {{ item.mid }}</template>
                    <template v-else-if="item.userId">
                      {{ item.userName || `用户 ID ${item.userId}` }}
                    </template>
                    <template v-else>hash {{ item.midHash || '—' }}</template>
                  </span>
                  <span class="dm-actions">
                    <button class="dm-view-btn" type="button" @click="viewItemSender(item)">
                      {{ item.midHash ? '查看候选' : '查看用户' }}
                    </button>
                    <button
                      class="dm-linkbtn"
                      type="button"
                      @click="selectSender(item.senderKey)"
                    >{{ item.midHash ? '同标识' : '只看TA' }}</button>
                  </span>
                  <span v-if="item.ctime" class="dm-date">{{ formatDate(item.ctime) }}</span>
                </div>
              </div>
            </div>
          </div>

          <button
            v-if="visibleItems.length < filtered.length"
            class="more"
            type="button"
            @click="showCount += 150"
          >
            显示更多（剩余 {{ filtered.length - visibleItems.length }} 条）
          </button>
          <div v-else class="end">已显示全部 {{ filtered.length }} 条弹幕</div>
        </template>
      </template>
    </div>

    <footer class="foot">{{ footerText }}</footer>
  </div>

  <div
    v-if="state.hover.visible"
    class="dm-hover-anchor" :data-platform="state.hover.platform"
    :style="hoverStyle"
    @mouseenter="keepHover"
    @mouseleave="scheduleHideHover(180)"
  >
    <button
      class="dm-hover-btn"
      type="button"
      :disabled="state.hover.busy"
      @mouseenter="keepHover"
      @mouseleave="scheduleHideHover(180)"
      @click="viewHoverUser"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <circle cx="10" cy="7" r="4"/>
        <path d="M3 21v-2a7 6 0 0 1 12-4M16 20l5-5m-5 0h5v5"/>
      </svg>
      {{ state.hover.busy ? '正在查找…' : hoverLabel }}
    </button>
    <div v-if="state.hover.error" class="dm-hover-error">{{ state.hover.error }}</div>
  </div>

  <div v-if="picker.open" class="dm-picker-mask" @click.self="closePicker">
    <div class="dm-picker" role="dialog" aria-label="选择弹幕发送者">
      <div class="dm-picker-head">
        <span>{{ picker.error ? '查找发送者' : '可能的发送者' }}</span>
        <button
          class="icon-btn"
          type="button"
          title="关闭"
          aria-label="关闭"
          @click="closePicker"
          v-html="ICONS.close"
        />
      </div>
      <div v-if="picker.error" class="dm-picker-error">{{ picker.error }}</div>
      <div v-else class="dm-picker-list">
        <button
          v-for="candidate in picker.candidates"
          :key="candidate.mid"
          class="dm-picker-item"
          type="button"
          @click="openPickedCandidate(candidate.mid)"
        >
          <img
            v-if="candidate.face"
            class="dm-sender-avatar"
            :src="candidate.face"
            alt=""
            width="34"
            height="34"
            referrerpolicy="no-referrer"
          >
          <span class="dm-picker-info">
            <span class="dm-picker-name">{{ candidate.name || `UID ${candidate.mid}` }}</span>
            <span class="dm-picker-sub">UID {{ candidate.mid }}</span>
          </span>
        </button>
      </div>
      <div v-if="!picker.error" class="dm-picker-tip">
        弹幕标识可能重复，即使只找到一个账号也无法确认身份。点击账号可查看主页。
      </div>
    </div>
  </div>
</template>
