<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { clearSession, interviewApi, loadSession, saveSession } from '../api'

const route = useRoute()
const router = useRouter()
const stored = loadSession()
const session = ref(
  stored
    ? { ...stored, current_question: stored.current_question || stored.first_question }
    : null,
)
const answer = ref('')
const submitting = ref(false)
const finishing = ref(false)
const error = ref('')
const notFound = ref(false)
const questionStartedAt = ref(Date.now())

const question = computed(() => session.value?.current_question || null)
const total = computed(() => session.value?.total_questions || 3)
const asked = computed(
  () => session.value?.asked ?? session.value?.progress?.asked ?? 0,
)
const progress = computed(() =>
  total.value ? Math.round((asked.value / total.value) * 100) : 0,
)
const isComplete = computed(
  () => session.value?.finished === true || session.value?.status === 'finished',
)

onMounted(() => {
  if (!session.value || session.value.session_id !== route.params.id) {
    notFound.value = true
  }
})

async function submitAnswer() {
  const content = answer.value.trim()
  if (!content) {
    error.value = '请先输入回答。'
    return
  }

  submitting.value = true
  error.value = ''
  try {
    const result = await interviewApi.submitAnswer(route.params.id, {
      content,
      mode: 'text',
      duration_ms: Date.now() - questionStartedAt.value,
    })
    session.value = {
      ...session.value,
      asked: result.progress.asked,
      total_questions: result.progress.total,
      finished: result.finished,
      status: result.status,
      current_question: result.next_question,
    }
    saveSession(session.value)
    answer.value = ''
    questionStartedAt.value = Date.now()
  } catch (err) {
    error.value = err.message
  } finally {
    submitting.value = false
  }
}

async function finish() {
  finishing.value = true
  error.value = ''
  try {
    const result = await interviewApi.finishSession(route.params.id)
    clearSession()
    router.push(`/report/${result.report_id || route.params.id}`)
  } catch (err) {
    error.value = err.message
  } finally {
    finishing.value = false
  }
}

function goHome() {
  router.push('/')
}
</script>

<template>
  <main class="page">
    <section v-if="notFound" class="empty-state">
      <h1>面试会话不存在</h1>
      <p class="muted">会话可能已过期，或页面被直接刷新。请重新选择岗位开始。</p>
      <el-button type="primary" @click="goHome">返回选岗</el-button>
    </section>

    <template v-else-if="session">
      <section class="page-heading">
        <el-tag type="warning" effect="plain" round>Fake AI · 桩数据</el-tag>
        <h1>{{ session.post.name }} · 模拟面试</h1>
        <p class="muted">
          第 {{ Math.min(asked + 1, total) }} / {{ total }} 题 ·
          回答仅用于跑通链路，不会被真实模型评分。
        </p>
      </section>

      <el-progress
        :percentage="progress"
        :stroke-width="8"
        :show-text="false"
        class="interview-progress"
      />

      <el-alert
        v-if="error"
        :title="error"
        type="error"
        show-icon
        :closable="false"
        class="page-alert"
      />

      <el-card v-if="question" shadow="never" class="question-card">
        <div class="question-meta">
          <div class="tag-row">
            <el-tag size="small" effect="plain">{{ question.category }}</el-tag>
            <el-tag size="small" type="info" effect="plain">
              {{ question.topic }} · 难度 {{ question.difficulty }}
            </el-tag>
          </div>
          <span class="muted">Q{{ question.index }} / {{ total }}</span>
        </div>
        <h2 class="question-text">{{ question.question }}</h2>

        <el-input
          v-model="answer"
          type="textarea"
          :rows="7"
          maxlength="1000"
          show-word-limit
          placeholder="按“背景—动作—结果”组织你的回答…"
        />

        <div class="answer-footer">
          <span class="muted">已答 {{ asked }} / {{ total }}</span>
          <el-button
            type="primary"
            :loading="submitting"
            :disabled="!answer.trim()"
            @click="submitAnswer"
          >
            提交回答
          </el-button>
        </div>
      </el-card>

      <el-card v-else-if="isComplete" shadow="never" class="question-card">
        <el-alert
          title="3 道题已完成"
          description="点击下方按钮结束本场面试，后端将返回 report_id 并生成固定假报告。"
          type="success"
          show-icon
          :closable="false"
        />
        <div class="complete-actions">
          <el-button @click="goHome">返回选岗</el-button>
          <el-button type="primary" :loading="finishing" @click="finish">
            生成报告
          </el-button>
        </div>
      </el-card>
    </template>
  </main>
</template>
