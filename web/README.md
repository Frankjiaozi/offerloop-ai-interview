# AI 模拟面试 — Web

Vue 3 + Vite 8 前端，已接入 Element Plus、Vue Router、Pinia、Axios、ECharts。

## 命令

```cmd
cd /d D:\projects\ai-interview
env.cmd
cd web
npm run dev       :: http://127.0.0.1:5173
npm run build     :: 产物写入 dist\
npm run preview   :: 预览生产构建
```

开发服务器把 `/api` 代理到 `http://127.0.0.1:8000`。

## 页面

- `/` — 岗位选择：`src/views/HomeView.vue`
- `/interview/:id` — 3 题对话：`src/views/InterviewView.vue`
- `/report/:id` — 5 维报告 + 雷达图：`src/views/ReportView.vue`

## 关键文件

- `src/api.js` — Axios 封装、统一错误、会话 sessionStorage
- `src/components/ScoreRadar.vue` — ECharts 五维雷达
- `src/router/index.js` — 三条路由
- `vite.config.js` — 端口与 `/api` 代理
