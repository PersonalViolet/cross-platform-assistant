<script setup>
import { onBeforeUnmount, onMounted } from 'vue';
import EntryButton from './components/EntryButton.vue';
import PanelDrawer from './components/PanelDrawer.vue';
import { getProfile } from './lib/profile.js';
import { closeLightbox, closePanel, openPanel, setProfile, state } from './composables/usePanel.js';

function handleOpen() {
  // 抖音的 document.title 是异步更新的，打开时再读一次昵称更准
  const profile = getProfile();
  if (profile) setProfile(profile);
  openPanel();
}

function handleKeydown(event) {
  if (event.key !== 'Escape' || !state.isOpen) return;
  // 抖音自己也有 Esc 快捷键，先拦下来
  event.stopPropagation();
  if (state.lightboxSrc) {
    closeLightbox();
    return;
  }
  closePanel();
}

onMounted(() => document.addEventListener('keydown', handleKeydown, true));
onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown, true));
</script>

<template>
  <EntryButton v-if="state.secUid && !state.isOpen" @open="handleOpen" />
  <PanelDrawer />
</template>
