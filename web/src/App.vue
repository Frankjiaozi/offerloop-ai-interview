<script setup>
import { RouterView } from 'vue-router'
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="brand">
        <span class="brand-mark">AI</span>
        <span>AI 模拟面试</span>
      </div>
      <el-tag type="warning" effect="plain" round>framework v1.0 · fake data</el-tag>
    </header>

    <RouterView />

    <footer class="app-footer">
      <span>FastAPI · Vue 3 · 当前链路使用固定假数据，未连接真实模型</span>
      <strong class="disclaimer">AI 评价仅供参考，不作为任何正式评价依据。</strong>
    </footer>
  </div>
</template>
