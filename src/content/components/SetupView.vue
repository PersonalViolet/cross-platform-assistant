<script setup>
import { nextTick, onMounted, ref } from 'vue';
import { ICONS } from '../lib/icons.js';
import { backToList, state, submitUid, unlinkAccount } from '../composables/usePanel.js';

const inputEl = ref(null);
const uidInput = ref(state.mapping?.uid || '');
const submitting = ref(false);

onMounted(async () => {
  await nextTick();
  // 等抽屉滑入动画开始后再聚焦，避免移动端键盘把面板顶起来
  setTimeout(() => {
    inputEl.value?.focus({ preventScroll: true });
  }, 60);
});

async function onSubmit() {
  if (submitting.value) return;
  submitting.value = true;
  try {
    await submitUid(uidInput.value);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="setup">
    <div class="setup-art" v-html="ICONS.tv" />

    <h3>{{ state.editing ? '更换关联的 B 站账号' : '关联这位博主的 B 站账号' }}</h3>
    <p>
      抖音与 B 站的博主由你手动关联，扩展不会自动推测。为「{{ state.nickname }}」填入对应的 B
      站 UID 即可；保存后还能在面板顶部补充小红书、微博等主页链接。
    </p>

    <form class="uid-form" @submit.prevent="onSubmit">
      <input
        id="dy-bili-uid"
        ref="inputEl"
        v-model="uidInput"
        class="uid-input"
        type="text"
        name="dy-bili-uid"
        inputmode="numeric"
        autocomplete="off"
        placeholder="B 站 UID，如 546195"
        maxlength="20"
        aria-label="B站 UID"
        :disabled="submitting"
      >
      <button class="primary" type="submit" :disabled="submitting">
        {{ submitting ? '加载中…' : state.mapping ? '更新并查看' : '保存并查看' }}
      </button>
    </form>

    <p v-if="state.setupError" class="setup-err">{{ state.setupError }}</p>

    <div class="setup-tip">
      打开 B 站个人主页，地址形如 space.bilibili.com/546195，末尾的数字就是 UID。关联关系只保存在本机浏览器。
    </div>

    <a
      class="setup-link"
      href="https://www.bilibili.com"
      target="_blank"
      rel="noopener noreferrer"
    >去 B 站找这位博主 ↗</a>

    <button v-if="state.mapping" class="ghost" type="button" @click="backToList">返回动态列表</button>
    <button v-if="state.mapping" class="ghost setup-unlink" type="button" @click="unlinkAccount">
      解除全部关联
    </button>
  </div>
</template>
