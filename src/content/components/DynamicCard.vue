<script setup>
import { computed } from 'vue';
import { ICONS } from '../lib/icons.js';
import { formatCount } from '../lib/format.js';
import ArticleBlock from './ArticleBlock.vue';
import VideoCard from './VideoCard.vue';
import ImageGrid from './ImageGrid.vue';
import LinkCard from './LinkCard.vue';
import OriginalBlock from './OriginalBlock.vue';

const props = defineProps({
  item: { type: Object, required: true }
});

const stats = computed(() => props.item.stats || { like: 0, comment: 0, forward: 0 });
</script>

<template>
  <article class="card">
    <div class="meta">
      <span class="tag">{{ item.label }}</span>
      <span v-if="item.pubTime" class="time">{{ item.pubTime }}</span>
      <span v-if="item.topic" class="topic">#{{ item.topic }}</span>
    </div>

    <ArticleBlock v-if="item.article" :article="item.article" />
    <div v-else-if="item.text" class="text">{{ item.text }}</div>

    <VideoCard v-if="item.video" :video="item.video" />
    <VideoCard v-if="item.live" :video="item.live" live />
    <ImageGrid v-if="!item.video && !item.article && item.images?.length" :images="item.images" />
    <LinkCard v-if="item.link" :link="item.link" />

    <OriginalBlock v-if="item.orig" :orig="item.orig" />
    <div v-else-if="item.label === '转发'" class="orig-empty">原动态已删除或不可见</div>

    <div class="stats">
      <span class="stat"><span v-html="ICONS.like" />{{ formatCount(stats.like) }}</span>
      <span class="stat"><span v-html="ICONS.comment" />{{ formatCount(stats.comment) }}</span>
      <span class="stat"><span v-html="ICONS.forward" />{{ formatCount(stats.forward) }}</span>
      <a
        v-if="item.url"
        class="open-link"
        :href="item.url"
        target="_blank"
        rel="noopener noreferrer"
      >查看原动态 ↗</a>
    </div>
  </article>
</template>
