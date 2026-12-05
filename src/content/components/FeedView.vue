<script setup>
import DynamicCard from './DynamicCard.vue';
import { loadMore, state } from '../composables/usePanel.js';
</script>

<template>
  <DynamicCard v-for="item in state.items" :key="item.id || item.url" :item="item" />

  <div v-if="state.moreError" class="inline-error">{{ state.moreError }}</div>

  <button
    v-if="state.hasMore"
    class="more"
    type="button"
    :disabled="state.loadingMore"
    @click="loadMore"
  >
    {{ state.loadingMore ? '加载中…' : '加载更多' }}
  </button>
  <div v-else class="end">已经到底啦 · B站动态</div>
</template>
