<script setup>
import { computed } from 'vue';
import VideoCard from './VideoCard.vue';
import ImageGrid from './ImageGrid.vue';
import LinkCard from './LinkCard.vue';

const props = defineProps({
  orig: { type: Object, required: true }
});

const empty = computed(() => {
  const orig = props.orig;
  return !orig.text && !orig.video && !orig.images?.length && !orig.live && !orig.link;
});
</script>

<template>
  <div class="orig">
    <div class="orig-head">转发自 {{ orig.authorName ? `@${orig.authorName}` : 'B 站用户' }}</div>
    <div v-if="orig.text" class="text">{{ orig.text }}</div>
    <VideoCard v-if="orig.video" :video="orig.video" />
    <ImageGrid v-else-if="orig.images?.length" :images="orig.images" />
    <VideoCard v-if="orig.live" :video="orig.live" live />
    <LinkCard v-if="orig.link" :link="orig.link" />
    <div v-if="empty" class="text">原动态内容不可见</div>
  </div>
</template>
