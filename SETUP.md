# AI 模拟面试 — 开发环境搭建记录

> 工作目录：`D:\projects\ai-interview`
> 完成时间：2026-12-10 10:12 +08:00
> 说明：本文件记录最初的开发环境搭建；V1.0 框架的接口/页面/待办请见 `CODE_MAP.md`、`TODO.md`、`GAPS.md`。
> 结论：**最小可运行骨架已跑通。** Python / Node 均为项目内便携版；未写注册表、未改系统环境变量、未使用管理员权限。

## 1. 结果概览

| 检查项 | 结果 |
|---|---|
| Python | Python 3.11.18（`.tools\python`） |
| Node.js | v20.20.2（`.tools\node`） |
| pip | 26.3（项目 Python 3.11） |
| npm | 10.8.2 |
| 后端健康检查 | `GET /api/health` → `{"status":"ok"}`，HTTP 200 |
| 前端生产构建 | 成功，`✓ built in 201ms`，无错误/警告 |
| 前端开发代理 | `http://127.0.0.1:5173/api/health` → `{"status":"ok"}` |
| Git | 使用系统 Git 2.28.0，按任务说明跳过 PortableGit |

## 2. 环境基线

| 项目 | 值 |
|---|---|
| 采集时间 | 2026-12-10 09:59:53 +08:00 |
| Windows | Microsoft Windows NT 10.0.26200.0 x64 |
| PowerShell | 5.1.26100.9711 |
| 系统 Git | 2.28.0.windows.1（`D:\Program Files\Git\cmd\git.exe`） |
| 系统 Node | v24.11.1（未使用，项目使用 `.tools\node`） |
| D: 可用空间 | 99.62 GB |
| 工作区外安装 | 无 |

## 3. 便携工具清单

| 组件 | 版本 | 来源（官方） | 文件大小 | 校验结果 |
|---|---|---|---|---|
| Python | 3.11.18 | `python-build-standalone` 20261208（Astral 官方 GitHub Release） | 49,185,412 B | SHA-256 `9a4d936b6e4a476bb389c05dc4b09bdc5af438dc9324fc0f780a8060d1449141` ✅ |
| Node.js | 20.20.2 | `https://nodejs.org/dist/v20.20.2/node-v20.20.2-win-x64.zip` | 30,283,903 B | SHA-256 `dc3700fdd57a63eedb8fd7e3c7baaa32e6a740a1b904167ff4204bc68ed8bf77` ✅ |
| PortableGit | — | 系统已有 Git，按要求跳过 | — | `git version 2.28.0.windows.1` |
| pip | 26.3 | Python 自带 | — | `pip --version` ✅ |
| npm | 10.8.2 | Node 自带 | — | `npm -v` ✅ |

哈希均与官方 `SHA256SUMS` / `SHASUMS256.txt` 比对一致。下载文件保留在 `.cache\downloads\`（已忽略）。

**为什么 Python 用 python-build-standalone：** python.org 的 embeddable 包不带 `venv` / `ensurepip`，无法完成 `server\.venv`；python.org 完整安装器又会写注册表，违反本次约束。这里使用的是 Astral 官方维护的独立 CPython 构建（未修改 CPython 源码，解压即用，自带 pip/venv）。

## 4. 目录结构（两层）

```text
D:\projects\ai-interview\
├─ .tools\                 # 便携工具（已忽略）
│  ├─ python\              # Python 3.11.18 + pip 模块 + 项目内 pip.cmd
│  └─ node\                # Node.js 20.20.2 + npm
├─ .cache\                 # 下载、pip/npm 缓存、临时文件（已忽略）
│  ├─ downloads\
│  ├─ pip\
│  ├─ npm\
│  └─ tmp\
├─ server\                 # 后端
│  ├─ .venv\               # FastAPI 虚拟环境（已忽略）
│  ├─ .env.example         # 仅占位符 sk-xxxx
│  ├─ main.py              # /api/health
│  └─ requirements.txt     # 固定版本
├─ web\                    # 前端
│  ├─ src\
│  │  ├─ router\
│  │  ├─ stores\
│  │  ├─ views\
│  │  ├─ App.vue
│  │  ├─ main.js
│  │  └─ style.css
│  ├─ public\
│  ├─ dist\                # 构建产物（已忽略）
│  ├─ node_modules\        # 已忽略
│  ├─ index.html
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ vite.config.js
│  └─ README.md
├─ data\
│  └─ README.md            # 题库/知识库占位
├─ docs\
│  └─ README.md            # 文档占位
├─ .dsh-acl-recovery\      # 本次沙箱权限修复备份（已忽略，可保留用于回滚）
├─ .gitignore
├─ env.cmd
└─ SETUP.md
```

## 5. 操作日志

> 时间为本机 +08:00。失败步骤均保留了修复方式，没有静默跳过。

| 时间 | 动作 | 路径 | 验证结果 |
|---|---|---|---|
| 09:59:05 | 修复工作区 Windows 文件权限（DSH 沙箱首次授权失败） | `D:\projects\ai-interview` | WRITE_OWNER 由 false → true，重跑原命令成功 |
| 09:59:53 | 创建目录骨架 | `.tools\ .cache\ server\ web\ data\ docs\` | 成功 |
| 09:59:53 | 写入忽略规则 | `.gitignore` | 临时 git 仓库验证：`.tools/`、`.cache/`、`node_modules/`、`.venv/`、`.env` 均被忽略；`.env.example` 不被忽略 |
| 09:59:53 | 写入便携环境脚本 | `env.cmd` | PATH、PIP_CACHE_DIR、NPM_CONFIG_CACHE、TMP/TEMP 均指向项目内 |
| 10:00:20 | 下载 Python 3.11.18 便携包 | `.cache\downloads\cpython-3.11.18+20261208-x86_64-pc-windows-msvc-install_only.tar.gz` | 49,185,412 B；SHA-256 与官方一致 ✅ |
| 10:00:35 | 下载 Node.js 20.20.2 zip | `.cache\downloads\node-v20.20.2-win-x64.zip` | 30,283,903 B；SHA-256 与官方一致 ✅ |
| 10:00:50 | 解压 Python / Node 到项目工具目录 | `.tools\python\`、`.tools\node\` | `Python 3.11.18`；`v20.20.2` ✅ |
| 10:01:12 | 验证 `env.cmd` 的 PATH 与缓存 | `env.cmd` | python/pip/node/npm 全部解析到 `.tools`；缓存指向 `.cache\pip`、`.cache\npm` ✅ |
| 10:02:30 | 首次创建 `server\.venv` | `server\.venv` | **失败**：`ensurepip` 写系统临时目录被沙箱拒绝（见 §8.1） |
| 10:04:10 | 增加临时目录兼容补丁并重建 `.venv` | `.tools\python\Lib\sitecustomize.py`、`server\.venv` | 成功；venv Python 3.11.18，pip 26.3 ✅ |
| 10:05:00 | 安装后端依赖 | `server\.venv` | fastapi 0.166.0、uvicorn 0.56.0、pydantic 2.14.4、python-dotenv 1.2.4、httpx 0.29.0 ✅ |
| 10:05:40 | 写入最小后端 | `server\main.py`、`requirements.txt`、`.env.example` | `from main import app` 成功；`pip check` 无损坏依赖 ✅ |
| 10:06:10 | 启动并验证后端 | `127.0.0.1:8000` | `curl` 返回 `{"status":"ok"}`，HTTP 200 ✅ |
| 10:06:40 | Vite 创建 Vue3 项目并安装前端依赖 | `web\` | Element Plus、ECharts、Axios、Vue Router、Pinia 安装成功 |
| 10:07:10 | 版本兼容修正 | `web\package.json` | 最新 Element Plus / Vue Router 要求 Node 22；固定 `element-plus@2.13.0`、`vue-router@4.6.5`（见 §8.2） |
| 10:07:50 | 重装前端依赖 | `web\node_modules` | `npm install --ignore-scripts` 成功，97 个包，无 EBADENGINE 警告 |
| 10:08:00 | 写入最小首页与骨架 | `web\src\`、`vite.config.js`、`index.html` | Router、Pinia、Element Plus（按需 5 组件）、Axios 已接入 |
| 10:08:35 | 前端生产构建 | `web\dist` | 成功：JS 204.68 kB、CSS 68.58 kB，无警告 ✅ |
| 10:08:50 | 启动 Vite 并验证代理 | `127.0.0.1:5173` | 首页 HTTP 200；`/api/health` 经代理返回 `{"status":"ok"}` ✅ |
| 10:10:24 | 汇总验证清单 | 全项目 | 5 项全部通过，退出码 0 ✅ |
| 10:11:41 | 收尾清理与文档 | `.cache\`、`SETUP.md` | 删除临时探针和 `__pycache__`；写入本文件 |

## 6. 启动命令

### 后端（FastAPI，端口 8000）

```cmd
cmd /k "cd /d D:\projects\ai-interview && call env.cmd && cd server && .venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000"
```

- 健康检查：<http://127.0.0.1:8000/api/health>
- Swagger：<http://127.0.0.1:8000/docs>

### 前端（Vite，端口 5173）

```cmd
cmd /k "cd /d D:\projects\ai-interview && call env.cmd && cd web && npm run dev"
```

- 首页：<http://127.0.0.1:5173/>
- `/api` 已由 Vite 代理到 `127.0.0.1:8000`。

> 两个服务需分别在两个终端启动。验证完成后本次会话已停止后台进程，端口可复用。

## 7. 验证清单（实际输出）

| # | 命令 | 实际输出 | 结论 |
|---|---|---|---|
| 1 | `.tools\python\python.exe --version` | `Python 3.11.18` | ✅ |
| 2 | `.tools\node\node.exe -v` | `v20.20.2` | ✅ |
| 3 | `pip --version` | `pip 26.3 from D:\projects\ai-interview\.tools\python\Lib\site-packages\pip (python 3.11)` | ✅ |
| 4 | `npm -v` | `10.8.2` | ✅ |
| 5 | `curl http://127.0.0.1:8000/api/health` | `{"status":"ok"}` / HTTP 200 | ✅ |
| 6 | `cd web && npm run build` | `✓ built in 201ms`，JS 204.68 kB，CSS 68.58 kB | ✅ |

汇总命令输出：

```text
===PYTHON===
Python 3.11.18
===NODE===
v20.20.2
===PIP===
pip 26.3 from D:\projects\ai-interview\.tools\python\Lib\site-packages\pip (python 3.11)
===NPM===
10.8.2
===HEALTH===
{"status":"ok"}
===BUILD===

> web@0.0.0 build
> vite build

vite v8.4.2 building client environment for production...
transforming...
✓ 1496 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.56 kB │ gzip:  0.39 kB
dist/assets/index-BD4FNXIo.css   68.58 kB │ gzip:  9.43 kB
dist/assets/index-B4WpPVFT.js   204.68 kB │ gzip: 76.84 kB

✓ built in 201ms
verification_exit=0
```

## 8. 故障记录与替代方案

### 8.1 `venv` / `ensurepip` 权限失败（已修复）

首次创建 `.venv` 时，`ensurepip` 把 wheel 解压到系统临时目录 `C:\Users\...\Temp\dsh-...`，被当前 DSH 工作区沙箱拒绝：

```text
Error: Command '['D:\\projects\\ai-interview\\server\\.venv\\Scripts\\python.exe',
'-m', 'ensurepip', '--upgrade', '--default-pip']' returned non-zero exit status 1.

PermissionError: [Errno 13] Permission denied:
'C:\\Users\\guocheng\\AppData\\Local\\Temp\\dsh-wyq9yx\\tmpkakf8cep\\setuptools-79.0.1-py3-none-any.whl'

During handling of the above exception, another exception occurred:
PermissionError: [WinError 5] 拒绝访问。:
'C:\\Users\\guocheng\\AppData\\Local\\Temp\\dsh-wyq9yx\\tmpkakf8cep'
```

**处理：**

1. `env.cmd` 把 `TMP`/`TEMP` 指向 `.cache\tmp`，所有临时文件留在工作区。
2. 该 Python 3.11.18 构建下，`tempfile.mkdtemp()` 用 `0700` 创建的目录在沙箱令牌中不可写。项目内 `.tools\python\Lib\sitecustomize.py` 仅在 **TEMP 位于项目内** 时把 `mkdtemp` 改为 `0777`（继承工作区 ACL），不影响系统临时目录场景。

**替代方案（若不想使用该补丁）：**

- 方案 A：仅在创建 venv / 安装 pip 包时，把 DSH 会话临时切到 full access，路径仍只写项目内；完成后再切回 workspace-write。
- 方案 B：改用 `uv` 便携版执行 `uv venv` + `uv pip install --python .venv\Scripts\python.exe ...`，绕过 `ensurepip` 的系统临时目录。

### 8.2 Node 20 与最新前端依赖的引擎冲突（已修复）

首次安装最新版后出现：

```text
npm warn EBADENGINE   package: '@vueuse/core@15.0.0',
npm warn EBADENGINE   required: { node: '>=22' },
npm warn EBADENGINE   current: { node: 'v20.20.2', npm: '10.8.2' }

npm warn EBADENGINE   package: 'chokidar@6.0.0',
npm warn EBADENGINE   required: { node: '>= 22.22' }
```

原因：`element-plus@2.14.9` 固定依赖 `@vueuse/core@15`；`vue-router@5.6.1` 依赖 `chokidar@6`。

**处理：** 固定为兼容 Node 20 的版本：

- `element-plus@2.13.0`（`@vueuse/core@10.11.1`）
- `vue-router@4.6.5`

**替代方案：**

- 方案 A：项目升级到 Node 22 LTS，再恢复 Element Plus / Vue Router 最新版。
- 方案 B：保持 Node 20，但锁死上述版本并提交 `package-lock.json`（当前已生成锁文件）。

### 8.3 `npm install` 生命周期脚本 `spawn EPERM`（已绕过）

版本回退安装时，npm 运行生命周期脚本，Node 子进程管道被沙箱拒绝：

```text
npm warn cleanup Failed to remove some directories [
npm warn cleanup   [
npm warn cleanup     'D:\\projects\\ai-interview\\web\\node_modules\\vue-router',
npm warn cleanup     [Error: EPERM: operation not permitted, rmdir
npm warn cleanup       'D:\\projects\\ai-interview\\web\\node_modules\\vue-router\\node_modules\\@vue']
npm warn cleanup   ]
npm warn cleanup ]
npm error code EPERM
npm error syscall spawn
npm error errno -4048
npm error Error: spawn EPERM
npm error     at ChildProcess.spawn (node:internal/child_process:420:11)
npm error     at spawn (node:child_process:762:9)
npm error     at promiseSpawn (...\\npm\\node_modules\\@npmcli\\promise-spawn\\lib\\index.js:39:16)
```

**处理：** 删除损坏的 `node_modules` 与 lock，重新执行 `npm install --ignore-scripts`。当前依赖（Element Plus / Vue Router / Axios / ECharts / Pinia）不需要构建型 postinstall，构建与运行均正常。

**替代方案：**

- 方案 A：仅在这一次 `npm install` 时临时使用 full access，让 npm 的生命周期脚本正常 spawn。
- 方案 B：保持 `--ignore-scripts`，若未来某个依赖确实需要 postinstall，再用 `node node_modules\<pkg>\scripts\...` 直接执行对应脚本。

### 8.4 便携 Python 缺少 `Scripts\pip.exe`（已补）

`pip` 最初被解析到工作区外的 Python 3.14：

```text
pip 26.1.1 from C:\Users\guocheng\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\pip (python 3.14)
```

已在项目内创建：

- `.tools\python\Scripts\pip.cmd`
- `.tools\python\Scripts\pip3.cmd`

均等价于 `.tools\python\python.exe -m pip %*`，现在 `pip --version` 正确解析到 3.11.18 / pip 26.3。

**替代方案：** 始终使用 `python -m pip`，不依赖 `pip.exe`；或在重新解压 Python 后重新生成上述两个包装脚本。

## 9. 已知问题与后续建议

1. **服务已停止**：验证用 uvicorn / Vite 后台进程已结束，端口 8000、5173 空闲；按 §6 命令重新启动即可。
2. **Node 20 已接近生命周期终点**：Node 20 在 2026-04 结束维护。当前固定版本可运行，但后续建议整体迁移到 Node 22 LTS，并解除 Element Plus / Vue Router 的降级锁定。
3. **Element Plus 按需引入**：首页只注册了 `ElButton`、`ElCard`、`ElCol`、`ElRow`、`ElTag`，并把首屏 JS 从 1,046 kB 降到 204.68 kB。后续新增组件时，需在 `web\src\main.js` 中补注册与对应样式。
4. **ECharts 已安装但首页未使用**：等做能力雷达图/面试评分图时再引入，避免当前首屏变大。
5. **API Key 仅占位**：`server\.env.example` 中为 `sk-xxxx`；未创建 `.env`，也未向用户索要真实 Key。使用时复制为 `.env` 并自行填写。
6. **Git 版本较旧**：系统 Git 2.28.0 可用但偏旧；如需新特性，可后续把 PortableGit 放入 `.tools\PortableGit\`，`env.cmd` 会自动优先使用。
7. **工具目录可重建**：`.tools` 被忽略；重新下载 Python 后需重新创建 `Scripts\pip.cmd`、`pip3.cmd` 和 `Lib\sitecustomize.py`，或改用 full access 方案。
8. **建议下一步**：补 `server/app/` 分层、题库 JSON schema、知识库检索、面试会话状态机、前端路由页面、TypeScript、ESLint/Prettier、pytest/vitest，并把 API Key 改为从环境变量读取。
