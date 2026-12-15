<script setup>
import { EDITABLE_PLATFORMS } from '../shared/platforms.js';

defineProps({
  draft: { type: Object, required: true },
  error: { type: String, default: '' },
  title: { type: String, default: '编辑关联' },
  submitLabel: { type: String, default: '保存' },
  showSecUid: { type: Boolean, default: false }
});

const emit = defineEmits(['submit', 'cancel']);
const secUid = defineModel('secUid', { type: String, default: '' });
</script>

<template>
  <form class="editor" @submit.prevent="emit('submit')">
    <div class="editor-head">{{ title }}</div>

    <label v-if="showSecUid" class="field">
      <span class="field-label">抖音主页</span>
      <input
        id="popup-secuid"
        v-model="secUid"
        name="secUid"
        type="text"
        placeholder="粘贴抖音主页链接，或填 sec_uid"
        autocomplete="off"
        spellcheck="false"
      >
    </label>

    <label class="field">
      <span class="field-label">昵称（可选）</span>
      <input
        id="popup-nickname"
        v-model="draft.nickname"
        name="nickname"
        type="text"
        maxlength="40"
        placeholder="方便在列表里辨认"
        autocomplete="off"
      >
    </label>

    <label v-for="platform in EDITABLE_PLATFORMS" :key="platform.id" class="field">
      <span class="field-label">
        <i class="dot" :style="{ background: platform.color }">{{ platform.short }}</i>
        {{ platform.name }}
        <em v-if="platform.id === 'bilibili'">动态来源</em>
      </span>
      <input
        :id="`popup-${platform.id}`"
        v-model="draft.platforms[platform.id]"
        :name="platform.id"
        type="text"
        :placeholder="platform.placeholder"
        autocomplete="off"
        spellcheck="false"
      >
    </label>

    <p v-if="error" class="editor-error">{{ error }}</p>

    <div class="editor-actions">
      <button class="btn primary" type="submit">{{ submitLabel }}</button>
      <button class="btn ghost" type="button" @click="emit('cancel')">取消</button>
    </div>
  </form>
</template>
