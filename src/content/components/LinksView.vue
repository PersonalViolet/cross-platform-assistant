<script setup>
import { reactive, ref } from 'vue';
import { EDITABLE_PLATFORMS, getPlatform } from '../../shared/platforms.js';
import { backToList, state, submitLinks, unlinkAccount } from '../composables/usePanel.js';

const platforms = EDITABLE_PLATFORMS;
const draft = reactive(
  Object.fromEntries(EDITABLE_PLATFORMS.map((platform) => [platform.id, state.links?.[platform.id] || '']))
);
const saving = ref(false);
const douyinUrl = state.secUid ? getPlatform('douyin').profileUrl(state.secUid) : '';

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    await submitLinks(draft);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="links">
    <h3>平台关联</h3>
    <p>
      为「{{ state.nickname }}」维护各平台主页。抖音由当前页面确定；其他平台填账号 ID，或直接粘贴主页链接。
    </p>

    <div class="links-current">
      <span class="platform-dot" style="background: #fe2c55">抖</span>
      <div class="links-current-info">
        <div class="links-current-name">抖音 · {{ state.nickname }}</div>
        <a class="creator-link" :href="douyinUrl" target="_blank" rel="noopener noreferrer">
          {{ douyinUrl }}
        </a>
      </div>
    </div>

    <div class="link-rows">
      <div
        v-for="platform in platforms"
        :key="platform.id"
        class="link-row"
        :class="{ bad: state.linkErrorKey === platform.id }"
      >
        <span class="platform-dot" :style="{ background: platform.color }">
          {{ platform.short }}
        </span>
        <div class="link-field">
          <label :for="`dy-link-${platform.id}`">
            {{ platform.name }}
            <em v-if="platform.id === 'bilibili'">动态来源 · 必填</em>
          </label>
          <input
            :id="`dy-link-${platform.id}`"
            v-model="draft[platform.id]"
            class="link-input"
            type="text"
            :placeholder="platform.placeholder"
            autocomplete="off"
            spellcheck="false"
            :disabled="saving"
          >
        </div>
      </div>
    </div>

    <p v-if="state.linkError" class="setup-err">{{ state.linkError }}</p>

    <div class="links-actions">
      <button class="primary" type="button" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存' }}
      </button>
      <button class="ghost" type="button" :disabled="saving" @click="backToList">返回</button>
    </div>

    <div class="setup-tip">
      关联关系只保存在本机浏览器，不会上传；扩展不会自动猜测账号。
    </div>

    <button class="ghost setup-unlink" type="button" :disabled="saving" @click="unlinkAccount">
      解除全部关联
    </button>
  </div>
</template>
