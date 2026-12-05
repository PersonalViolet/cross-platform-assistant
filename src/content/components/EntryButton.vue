<script setup>
import { ICONS } from '../lib/icons.js';

const emit = defineEmits(['open']);
</script>

<template>
  <button class="float-entry" type="button" aria-haspopup="dialog" @click="emit('open')">
    <span v-html="ICONS.tv" />
    <span>Bilibili</span>
  </button>
</template>
