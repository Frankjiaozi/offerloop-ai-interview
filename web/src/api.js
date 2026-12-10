import axios from 'axios'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 10000,
})

http.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const data = error?.response?.data
    let message = data?.message || '请求失败，请稍后重试。'
    if (!data?.message && typeof data?.detail === 'string') {
      message = data.detail
    } else if (!data?.message && Array.isArray(data?.detail)) {
      message = data.detail.map((item) => item.msg).filter(Boolean).join('；') || message
    } else if (!data && error?.message) {
      message = error.message
    }
    return Promise.reject(new Error(message))
  },
)

export const interviewApi = {
  health: () => http.get('/api/health'),
  listPosts: () => http.get('/api/posts'),
  createSession: (postId, mode = 'text') =>
    http.post('/api/sessions', { post_id: postId, mode }),
  submitAnswer: (sessionId, payload) =>
    http.post(`/api/sessions/${sessionId}/answer`, {
      content: payload.content,
      mode: payload.mode || 'text',
      duration_ms: payload.duration_ms || 0,
    }),
  finishSession: (sessionId) => http.post(`/api/sessions/${sessionId}/finish`),
  getReport: (sessionId) => http.get(`/api/sessions/${sessionId}/report`),
}

const SESSION_KEY = 'ai-interview:session'

export function saveSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}
