<template>
  <div v-for="index in 3" :key="index" class="card skel">
    <div class="sk-line sk-tag" />
    <div class="sk-line sk-title" />
    <div class="sk-line sk-text" />
    <div class="sk-line sk-text short" />
    <div v-if="index === 1" class="sk-block" />
  </div>
</template>
