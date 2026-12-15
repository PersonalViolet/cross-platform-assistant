<script setup>
defineProps({
  article: { type: Object, required: true }
});
</script>

<template>
  <div>
    <img
      v-if="article.cover"
      class="article-cover"
      :src="article.cover"
      alt=""
      width="800"
      height="420"
      decoding="async"
      referrerpolicy="no-referrer"
    >
    <div v-if="article.title" class="card-title article-title">{{ article.title }}</div>
    <div v-if="article.desc" class="text">{{ article.desc }}</div>
  </div>
</template>
