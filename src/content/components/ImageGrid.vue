<script setup>
import { computed, ref } from 'vue';
import { openLightbox } from '../composables/usePanel.js';

const props = defineProps({
  images: { type: Array, required: true }
});

// B 站封面图偶尔 404：加载失败就把它从网格里摘掉，和重构前行为一致
const failed = ref([]);

const visible = computed(() =>
  props.images.slice(0, 9).filter((image) => !failed.value.includes(image.url))
);

function onError(url) {
  if (!failed.value.includes(url)) failed.value = [...failed.value, url];
}
</script>

<template>
  <div v-if="visible.length" class="imgs" :data-count="visible.length">
    <img
      v-for="(image, index) in visible"
      :key="image.url"
      class="card-img"
      :src="image.url"
      :alt="`动态图片 ${index + 1}`"
      width="800"
      height="600"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="onError(image.url)"
      @click="openLightbox(image.url)"
    >
  </div>
</template>
