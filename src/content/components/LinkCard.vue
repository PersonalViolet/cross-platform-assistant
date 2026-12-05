<script setup>
defineProps({
  link: { type: Object, required: true }
});
</script>

<template>
  <a class="linkcard" :href="link.url || '#'" target="_blank" rel="noopener noreferrer">
    <img
      v-if="link.cover"
      :src="link.cover"
      alt=""
      width="68"
      height="50"
      loading="lazy"
      referrerpolicy="no-referrer"
    >
    <div class="linkcard-text">
      <div class="linkcard-title">{{ link.title || '在 B 站查看' }}</div>
      <div class="linkcard-desc">B 站内容 ↗</div>
    </div>
  </a>
</template>
