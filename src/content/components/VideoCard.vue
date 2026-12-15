<script setup>
import { ICONS } from '../lib/icons.js';

defineProps({
  video: { type: Object, required: true },
  live: { type: Boolean, default: false }
});
</script>

<template>
  <a class="video" :href="video.url || '#'" target="_blank" rel="noopener noreferrer">
    <div class="video-cover">
      <img
        v-if="video.cover"
        :src="video.cover"
        alt=""
        width="640"
        height="360"
        decoding="async"
        referrerpolicy="no-referrer"
      >
      <span v-if="live" class="live-badge">{{ video.status || '直播' }}</span>
      <template v-else>
        <div class="play">
          <span v-html="ICONS.play" />
        </div>
        <span v-if="video.duration" class="duration">{{ video.duration }}</span>
      </template>
    </div>

    <div class="video-info">
      <div class="video-title">{{ video.title || (live ? 'B 站直播' : 'B 站视频') }}</div>
      <div v-if="live || video.play || video.danmaku" class="video-meta">
        <template v-if="live">
          <span>{{ video.status || '直播中' }}</span>
        </template>
        <template v-else>
          <span v-if="video.play">{{ video.play }} 播放</span>
          <span v-if="video.danmaku">{{ video.danmaku }} 弹幕</span>
        </template>
      </div>
    </div>
  </a>
</template>
