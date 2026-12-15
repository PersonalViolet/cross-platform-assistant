<script setup>
import { computed } from 'vue';
import { ICONS } from '../lib/icons.js';
import PlatformLinks from './PlatformLinks.vue';
import { closePanel, refreshFeed, showLinks, showSetup, state } from '../composables/usePanel.js';

const hasMapping = computed(() => Boolean(state.mapping));
const showCreator = computed(() => hasMapping.value && state.phase !== 'setup');
const showPlatforms = computed(
  () => hasMapping.value && !['setup', 'links'].includes(state.phase)
);

function openSettings() {
  if (hasMapping.value) showLinks();
  else showSetup(false);
}

const uid = computed(() => state.mapping?.uid || '');
const creatorName = computed(() => state.author?.name || `B站账号 · UID ${uid.value}`);
const creatorLinkText = computed(() => `space.bilibili.com/${uid.value} ↗`);
const spaceUrl = computed(() => `https://space.bilibili.com/${uid.value}`);
</script>

<template>
  <header class="head">
    <div class="head-top">
      <div class="brand">
        <span class="brand-icon" v-html="ICONS.tv" />
        <span>Bilibili</span>
      </div>
      <div class="spacer" />
      <button
        v-if="hasMapping"
        class="icon-btn"
        :class="{ 'is-loading': state.loading }"
        type="button"
        title="刷新"
        aria-label="刷新"
        :disabled="state.loading"
        @click="refreshFeed"
        v-html="ICONS.refresh"
      />
      <button
        v-if="hasMapping"
        class="icon-btn"
        type="button"
        title="平台关联"
        aria-label="平台关联"
        @click="openSettings"
        v-html="ICONS.link"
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

    <div v-if="showCreator" class="creator">
      <img
        v-if="state.author?.face"
        class="avatar"
        :src="state.author.face"
        alt=""
        width="38"
        height="38"
        referrerpolicy="no-referrer"
      >
      <div class="creator-info">
        <div class="creator-name">{{ creatorName }}</div>
        <a class="creator-link" :href="spaceUrl" target="_blank" rel="noopener noreferrer">
          {{ creatorLinkText }}
        </a>
      </div>
    </div>

    <PlatformLinks v-if="showPlatforms" />
  </header>
</template>
