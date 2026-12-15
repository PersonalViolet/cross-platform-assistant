<script setup>
import { nextTick, ref, watch } from 'vue';
import PanelHeader from './PanelHeader.vue';
import SetupView from './SetupView.vue';
import LinksView from './LinksView.vue';
import SkeletonView from './SkeletonView.vue';
import StatusView from './StatusView.vue';
import FeedView from './FeedView.vue';
import Lightbox from './Lightbox.vue';
import { closeLightbox, state } from '../composables/usePanel.js';

const bodyEl = ref(null);

// 切换视图（首次加载 / 刷新 / 换博主）时回到顶部；「加载更多」不改变 phase，滚动位置自然保留
watch(
  () => state.phase,
  async () => {
    await nextTick();
    if (bodyEl.value) bodyEl.value.scrollTop = 0;
  }
);
</script>

<template>
  <div
    class="drawer"
    :class="{ open: state.isOpen }"
    role="dialog"
    aria-label="B站动态"
    :inert="!state.isOpen"
  >
    <PanelHeader />

    <div ref="bodyEl" class="body">
      <template v-if="state.isOpen">
        <SetupView v-if="state.phase === 'setup'" />
        <LinksView v-else-if="state.phase === 'links'" />
        <SkeletonView v-else-if="state.phase === 'loading'" />
        <StatusView
          v-else-if="state.phase === 'empty'"
          kind="empty"
          title="暂时没有动态"
          message="这个 B 站账号可能还没有公开动态，也可能刚好被 B 站风控拦下了。稍等几秒再点“重新加载”试试。"
          show-retry
          show-edit
        />
        <StatusView
          v-else-if="state.phase === 'error'"
          kind="error"
          title="动态加载失败"
          :message="state.errorText"
          show-retry
          show-edit
        />
        <FeedView v-else-if="state.phase === 'list'" />
      </template>
    </div>

    <footer class="foot">关联与缓存仅存本机 · 动态来自 B 站公开接口</footer>

    <Lightbox v-if="state.lightboxSrc" :src="state.lightboxSrc" @close="closeLightbox" />
  </div>
</template>
