<script setup>
import { computed } from 'vue';
import { EDITABLE_PLATFORMS, getPlatform } from '../../shared/platforms.js';
import { showLinks, state } from '../composables/usePanel.js';

/** 平台名片：抖音（当前页）+ 已关联的其他平台主页。 */
const items = computed(() => {
  const result = [];

  const douyin = getPlatform('douyin');
  if (state.secUid) {
    result.push({ platform: douyin, url: douyin.profileUrl(state.secUid), active: false });
  }

  for (const platform of EDITABLE_PLATFORMS) {
    const id = state.links?.[platform.id];
    if (!id) continue;
    result.push({
      platform,
      url: platform.profileUrl(id),
      active: platform.id === 'bilibili'
    });
  }

  return result;
});
</script>

<template>
  <div class="platforms" aria-label="已关联的平台主页">
    <a
      v-for="item in items"
      :key="item.platform.id"
      class="platform-chip"
      :class="{ active: item.active }"
      :href="item.url"
      target="_blank"
      rel="noopener noreferrer"
      :title="`打开${item.platform.name}主页`"
    >
      <span class="platform-dot" :style="{ background: item.platform.color }">
        {{ item.platform.short }}
      </span>
      <span>{{ item.platform.name }}</span>
    </a>

    <button
      class="platform-chip platform-add"
      type="button"
      title="关联更多平台"
      @click="showLinks"
    >
      <span class="platform-plus">+</span>
      <span>关联</span>
    </button>
  </div>
</template>
