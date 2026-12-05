<script setup>
import { ICONS } from '../lib/icons.js';

defineProps({
  src: { type: String, required: true }
});

const emit = defineEmits(['close']);
</script>

<template>
  <div class="lightbox" role="dialog" aria-modal="true" aria-label="查看大图" @click="emit('close')">
    <img :src="src" alt="动态大图" referrerpolicy="no-referrer">
    <button
      class="lightbox-close"
      type="button"
      title="关闭"
      aria-label="关闭"
      @click.stop="emit('close')"
      v-html="ICONS.close"
    />
  </div>
</template>
