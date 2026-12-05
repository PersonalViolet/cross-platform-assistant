<script setup>
import { computed } from 'vue';
import { ICONS } from '../lib/icons.js';
import { refreshFeed, showSetup, state } from '../composables/usePanel.js';

const props = defineProps({
  kind: { type: String, default: 'empty' },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  showRetry: { type: Boolean, default: false },
  showEdit: { type: Boolean, default: false }
});

const art = computed(() => (props.kind === 'error' ? ICONS.error : ICONS.empty));
const editLabel = computed(() => (state.mapping ? '更换 UID' : '关联 B 站账号'));
const spaceUrl = computed(() => `https://space.bilibili.com/${state.mapping?.uid || ''}`);
</script>

<template>
  <div class="state">
    <div class="state-art" v-html="art" />
    <h3>{{ title }}</h3>
    <p>{{ message }}</p>

    <div v-if="showRetry || showEdit" class="state-actions">
      <button v-if="showRetry" class="primary" type="button" @click="refreshFeed">重新加载</button>
      <button v-if="showEdit" class="ghost" type="button" @click="showSetup(Boolean(state.mapping))">
        {{ editLabel }}
      </button>
      <a
        v-if="kind === 'error' && state.mapping"
        class="ghost"
        :href="spaceUrl"
        target="_blank"
        rel="noopener noreferrer"
      >在 B 站打开</a>
    </div>
  </div>
</template>
