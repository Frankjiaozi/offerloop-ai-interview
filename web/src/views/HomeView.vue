<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { interviewApi, saveSession } from '../api'

const router = useRouter()
const posts = ref([])
const loading = ref(true)
const creating = ref('')
const error = ref('')

async function loadPosts() {
  loading.value = true
  error.value = ''
  try {
    const data = await interviewApi.listPosts()
    posts.value = data.items || []
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function choosePost(post) {
  creating.value = post.id
  error.value = ''
  try {
    const session = await interviewApi.createSession(post.id, 'text')
    saveSession({ ...session, current_question: session.first_question })
    router.push(`/interview/${session.session_id}`)
  } catch (err) {
    error.value = err.message
  } finally {
    creating.value = ''
  }
}

onMounted(loadPosts)
</script>

<template>
  <main class="page">
    <section class="page-heading">
      <el-tag type="warning" effect="plain" round>Fake AI · 桩数据</el-tag>
      <h1>选择目标岗位</h1>
      <p class="muted">
        当前不连接真实模型。选岗后会创建一场 3 题模拟面试，回答与报告均来自固定假数据。
      </p>
    </section>

    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="page-alert"
    />

    <p v-if="loading" class="muted">正在加载岗位…</p>

    <el-row v-else :gutter="16">
      <el-col v-for="post in posts" :key="post.id" :xs="24" :md="8">
        <el-card shadow="hover" class="post-card">
          <div class="post-card-head">
            <h2>{{ post.name }}</h2>
            <el-tag size="small" type="primary" effect="plain">{{ post.level }}</el-tag>
          </div>
          <p class="post-description">{{ post.desc }}</p>
          <div class="tag-row">
            <el-tag
              v-for="tag in post.tags"
              :key="tag"
              size="small"
              type="info"
              effect="plain"
            >
              {{ tag }}
            </el-tag>
          </div>
          <div class="post-card-footer">
            <span class="muted">{{ post.question_count }} 道题 · 约 {{ post.duration_min }} 分钟</span>
            <el-button
              type="primary"
              :loading="creating === post.id"
              :disabled="Boolean(creating) && creating !== post.id"
              @click="choosePost(post)"
            >
              开始面试
            </el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <p v-if="!loading && !error && posts.length === 0" class="muted">
      暂无岗位数据，请检查后端 `/api/posts`。
    </p>
  </main>
</template>
