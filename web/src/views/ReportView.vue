<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { interviewApi } from '../api'
import ScoreRadar from '../components/ScoreRadar.vue'

const route = useRoute()
const router = useRouter()
const report = ref(null)
const loading = ref(true)
const error = ref('')

const generatedAt = computed(() =>
  report.value
    ? new Date(report.value.generated_at).toLocaleString('zh-CN', { hour12: false })
    : '',
)

async function loadReport() {
  loading.value = true
  error.value = ''
  try {
    report.value = await interviewApi.getReport(route.params.id)
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function goHome() {
  router.push('/')
}

onMounted(loadReport)
</script>

<template>
  <main class="page">
    <p v-if="loading" class="muted">正在生成报告…</p>

    <section v-else-if="error" class="empty-state">
      <h1>报告暂不可用</h1>
      <p class="muted">{{ error }}</p>
      <el-button type="primary" @click="goHome">返回选岗</el-button>
    </section>

    <template v-else-if="report">
      <section class="page-heading">
        <el-tag type="warning" effect="plain" round>Fake AI · 固定假报告</el-tag>
        <h1>{{ report.post_name }} · 面试报告</h1>
        <p class="muted">
          {{ report.generated_by }} · {{ generatedAt }} · 共 {{ report.qa.length }} 题
        </p>
      </section>

      <el-row :gutter="16" class="report-overview">
        <el-col :xs="24" :md="8">
          <el-card shadow="never" class="score-card">
            <span class="score-label">综合得分</span>
            <el-progress
              type="circle"
              :percentage="report.total_score"
              :width="132"
              :stroke-width="10"
            >
              <template #default>
                <strong class="score-value">{{ report.total_score }}</strong>
              </template>
            </el-progress>
            <span class="muted">五维加权 · 满分 100</span>
          </el-card>
        </el-col>
        <el-col :xs="24" :md="16">
          <el-card shadow="never" class="radar-card">
            <h2>能力雷达</h2>
            <ScoreRadar :dimensions="report.dimensions" />
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="report-section">
        <h2>能力维度</h2>
        <div
          v-for="dimension in report.dimensions"
          :key="dimension.key"
          class="dimension-row"
        >
          <div class="dimension-head">
            <span>{{ dimension.name }} · 权重 {{ Math.round(dimension.weight * 100) }}%</span>
            <span class="muted">{{ dimension.score }} / 100</span>
          </div>
          <el-progress :percentage="dimension.score" :stroke-width="8" />
        </div>
      </el-card>

      <el-row :gutter="16" class="report-section">
        <el-col :xs="24" :md="12">
          <el-card shadow="never">
            <h2>亮点</h2>
            <ul class="plain-list">
              <li v-for="item in report.highlights" :key="item">{{ item }}</li>
            </ul>
          </el-card>
        </el-col>
        <el-col :xs="24" :md="12">
          <el-card shadow="never">
            <h2>不足</h2>
            <ul class="plain-list">
              <li v-for="item in report.weaknesses" :key="item">{{ item }}</li>
            </ul>
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="report-section">
        <h2>改进建议</h2>
        <div
          v-for="item in report.suggestions"
          :key="item.point"
          class="suggestion-item"
        >
          <strong>{{ item.point }}</strong>
          <p>{{ item.action }}</p>
          <span class="muted">{{ item.resource }}</span>
        </div>
      </el-card>

      <el-card shadow="never" class="report-section">
        <h2>逐题回顾</h2>
        <div v-for="item in report.qa" :key="item.question_id" class="review-item">
          <div class="review-head">
            <span>{{ item.question_id }}</span>
            <el-tag size="small" type="success" effect="plain">{{ item.score }} 分</el-tag>
          </div>
          <p class="review-question">{{ item.question }}</p>
          <blockquote class="review-answer">{{ item.answer }}</blockquote>
          <p class="muted">{{ item.comment }}</p>
        </div>
      </el-card>

      <el-card shadow="never" class="report-section">
        <h2>知识点覆盖</h2>
        <div class="coverage-row">
          <el-tag
            v-for="item in report.coverage"
            :key="item.topic"
            type="info"
            effect="plain"
          >
            {{ item.topic }}：命中 {{ item.hit }} / 缺失 {{ item.miss }}
          </el-tag>
        </div>
      </el-card>

      <div class="report-actions">
        <el-button type="primary" @click="goHome">再面一次</el-button>
      </div>
    </template>
  </main>
</template>
