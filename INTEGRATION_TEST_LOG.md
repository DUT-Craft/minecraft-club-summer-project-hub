# 前后端联调测试记录

本文件用于记录已经实际执行的联调测试，避免后续在代码、配置和运行环境均未变化时重复执行完全相同的测试。

## 重测规则

- 每次开始联调前先阅读本文件，按测试编号判断是否已覆盖。
- 仅在相关源码或配置发生变化、运行依赖发生变化、上次结果失败，或用户明确要求时重测。
- 未重测的项目必须注明沿用哪次结果，不能写成“本次重新通过”。
- 涉及敏感信息的令牌、密码和 Cookie 不写入记录。

## 2026-08-11 联调运行 `IT-20260811-01`

版本：

- 前端：`c35f1e1` + 本次 Nuxt 路由结构修复（本地静态预览重新生成，API 指向 `http://127.0.0.1:8180/api`）
- 后端：`586abb2`
- 前端地址：`http://127.0.0.1:3100`
- 后端地址：`http://127.0.0.1:8180`
- PostgreSQL：Docker `neko-preview-postgres`，健康
- Redis：Docker `neko-preview-redis`，健康

| 编号 | 测试内容 | 结果 | 证据或说明 |
| --- | --- | --- | --- |
| ENV-01 | 前端、后端、PostgreSQL、Redis 监听与健康状态 | 通过 | `3100/8180/55432/56379` 正常监听，两容器健康 |
| API-01 | 公开项目列表接口 | 通过 | 浏览器请求返回 `200` |
| API-02 | 公开想法统计接口 | 通过 | 浏览器请求返回 `200` |
| CORS-01 | 前端 `3100` 跨域调用后端 `8180` | 通过 | 响应含允许来源及凭据头 |
| UI-01 | 首页加载公开项目、想法和招募统计 | 通过 | 显示 3 个公开项目、1 个公开想法、15 个岗位 |
| UI-02 | 项目广场加载和项目卡片展示 | 通过 | 三种项目状态及负责人、岗位信息正常 |
| UI-03 | 招募中项目详情 | 通过 | 项目介绍、岗位、动态、评论和申请表正常 |
| FLOW-01 | 真实提交加入申请 | 通过 | 创建待处理申请 `#4`，后端返回 `200` |
| FLOW-02 | “我的提交”追踪申请状态 | 通过 | 成功读取申请 `#4` 为“待处理” |
| AUTH-01 | 管理员账号密码登录 | 通过 | 成功进入 `/admin/manage` |
| ADMIN-01 | 管理后台读取全部项目 | 通过 | 成功读取 3 个项目 |
| CONSOLE-01 | 首页浏览器控制台错误 | 通过 | 0 个错误、0 个警告 |
| ADMIN-02 | 管理后台项目详情及加入申请读取 | 通过 | 项目详情正常，申请 `#4` 可在待处理列表读取 |
| ROUTE-01 | 后台项目动态详情路由 | 通过 | `/admin/manage/projects/1` 正确显示详情页 |
| ROUTE-02 | 后台想法动态详情路由 | 通过 | `/admin/manage/ideas/1` 正确显示详情页 |
| ROUTE-03 | 投稿成功页路由 | 通过 | `/submit/success` 正确显示成功页空状态 |
| FILE-01 | 图片上传、保存和重新下载 | 通过 | PNG 上传 `200`、项目保存 `200`、图片下载 `200 image/png`，公开页正常显示 |
| BUILD-01 | 路由修复后的 Vue 类型检查 | 通过 | `vue-tsc --noEmit` 退出码 0 |
| BUILD-02 | 路由修复后的 Nuxt 静态生成 | 通过 | 22 个路由生成完成，退出码 0 |
| CONSOLE-02 | 完整流程最终控制台和失败请求 | 通过 | 控制台 0 错误，浏览器请求无 `4xx/5xx` |

### 本次发现并修复

- 原因：`projects.vue` 与 `projects/[id].vue`、`ideas.vue` 与 `ideas/[id].vue`、`submit.vue` 与 `submit/success.vue` 被 Nuxt 识别为父子路由，但父页面没有子路由出口。
- 修复：将三个列表/表单页面移动为对应目录下的 `index.vue`，URL 和页面内容保持不变。
- 以后重测范围：只有这些路由文件或 Nuxt 路由/静态部署配置变化时，才重新执行 `ROUTE-01` 至 `ROUTE-03`。

## 2026-08-11 全新副本可交付性运行 `IT-20260811-02`

目的：模拟朋友首次从远端下载并运行，验证仓库不依赖本机已有的 `node_modules`、构建缓存、JDK、数据库配置或 `.env`。

### 远端默认分支复现

| 编号 | 测试内容 | 结果 | 证据或说明 |
| --- | --- | --- | --- |
| DIST-REMOTE-01 | 核对远端默认分支版本 | 失败 | 前端默认分支为 `c35f1e1`，不含本地路由修复；后端默认分支为旧提交 `b2c1e33`，不是已联调的 `586abb2` |
| DIST-REMOTE-02 | 全新克隆前端后执行 `npm ci` | 失败 | `package.json` 与 `package-lock.json` 不同步，报告 `cac`、`commander`、`picomatch` 等版本冲突 |
| DIST-REMOTE-03 | 全新克隆后端默认分支后直接执行 `bootRun` | 失败 | 缺少运行配置，JDBC URL 保留为未解析的 `${DB_URL}`，应用退出码 1 |

### 修复后干净副本验收

版本：

- 前端：`c35f1e1` + 路由修复 + 可交付性修复
- 后端：`586abb2` + Docker 开发环境 + Gradle 仓库可用性修复
- 验收副本不含：`.git`、`.env`、`node_modules`、`.nuxt`、`.output`、`build`、本机数据库数据
- 验收端口：前端 `3310`、后端 `8280`，用于避开已有服务

| 编号 | 测试内容 | 结果 | 证据或说明 |
| --- | --- | --- | --- |
| DIST-01 | 从无依赖、无配置、无构建产物副本开始验收 | 通过 | 副本确认不含 `node_modules`、`.env` 和后端 `build` |
| DIST-02 | 前端全新执行 `npm ci` | 通过 | 安装 810 个包，Nuxt 类型生成成功，退出码 0，审计为 0 个漏洞 |
| DOCKER-01 | `docker compose config` 配置解析 | 通过 | PostgreSQL、Redis、后端、卷、环境变量和健康依赖均成功解析 |
| DOCKER-02 | Docker 内使用 JDK 25 构建后端 | 通过 | 官方插件源曾发生 TLS 中断；加入国内镜像优先、官方源回退、缓存和有限重试后，`bootJar` 构建成功 |
| DOCKER-03 | Compose 首次创建并启动全部服务 | 通过 | PostgreSQL 与 Redis 为 `healthy`，后端容器启动并监听测试端口 `8280` |
| HEALTH-01 | 后端 Actuator 健康检查 | 通过 | 首次因未配置 SMTP 返回 `503`；开发 Compose 禁用非必需邮件探针后，DB、Redis 和整体状态均为 `UP` |
| DEV-01 | 前端首次开发模式启动 | 通过 | 明确关闭 Nuxt 遥测后无首次交互阻塞，开发服务器正常监听 `3310` |
| HTTP-01 | 首页、项目列表和想法墙 HTTP 响应 | 通过 | 干净环境首次首页进行 Vite 懒编译，完成后 `/`、`/mall`、`/ideas` 均返回 `200` |
| CORS-02 | 干净副本前端访问 Docker 后端 | 通过 | 公开项目接口返回 `200`、3 个项目，并返回允许 `http://127.0.0.1:3310` 的 CORS 头 |
| BROWSER-01 | 真实浏览器打开干净副本首页 | 通过 | 标题与“已有 3 个公开项目”正常显示；两个公开 API 请求均为 `200`；控制台 0 错误、0 警告 |
| BUILD-03 | 干净安装后的 Vue 类型检查 | 通过 | `vue-tsc --noEmit` 退出码 0 |
| BUILD-04 | 干净安装后的 Nuxt 静态生成 | 通过 | 22 个路由生成完成，退出码 0 |
| CONFIG-01 | 生产静态包 API 地址断言 | 通过 | 生产包包含线上 API 地址，未包含本地验收地址或默认本地开发地址 |

### 本次修复

- 同步前端锁文件，并声明兼容的 Node.js 与 npm 版本。
- 开发模式默认连接本地后端，生产生成默认使用线上 HTTPS API。
- 关闭 Nuxt 首次遥测询问，避免首次启动等待交互。
- 后端增加 Dockerfile、Compose 和 `.dockerignore`，朋友只需 Docker Desktop 即可准备 JDK 25、PostgreSQL 和 Redis。
- Gradle 使用国内镜像优先、官方仓库回退，并在 Docker 构建中使用缓存和有限重试。
- Docker 开发环境关闭非必需 SMTP 健康探针，生产配置不变。
- 前后端 README 增加首次运行版本要求和准确命令。

### 后续重测范围

- `package.json`、`package-lock.json`、Node.js/Nuxt 版本变化时重测 `DIST-02`、`DEV-01`、`BUILD-03`、`BUILD-04`。
- Dockerfile、Compose、Gradle 配置或 JDK 版本变化时重测 `DOCKER-01` 至 `HEALTH-01`。
- API 默认地址或 CORS 配置变化时重测 `CORS-02`、`BROWSER-01`、`CONFIG-01`。
- 业务代码未变化时，不重复 `IT-20260811-01` 中的投稿、登录、文件上传等流程。
## 2026-08-12 Backend merge verification `BACKEND-20260812-01`

Scope: backend merge finalization. The frontend has no source or configuration change in this pass, so the prior frontend acceptance results remain applicable and were not repeated.

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| BACKEND-BUILD-01 | Clean backend compile, unit tests, and runnable package | Passed | `./gradlew.bat clean test bootJar --no-daemon` completed successfully: 9 tasks executed, exit code 0. |
| BACKEND-POLICY-01 | Service-layer password validation | Passed | `UserService.createUser` now invokes `PasswordPolicy.validate` before encoding and persistence; the validation test passed in the full suite. |
| BACKEND-HYGIENE-01 | Git whitespace validation | Passed after one comment whitespace cleanup | `git diff --check` has no remaining whitespace errors. |

Retest rule: rerun `BACKEND-BUILD-01` when backend Kotlin, Gradle, or production configuration changes. Rerun frontend acceptance only when frontend code, API contract, Docker integration, or runtime configuration changes.
## 2026-08-12 Remote master compatibility check `REMOTE-20260812-01`

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| REMOTE-BUILD-01 | Current `DUT-Craft/NekoProjectBackend` master builds independently | Passed | Commit `9dd76dc`; `./gradlew.bat clean test bootJar --no-daemon` completed successfully. |
| REMOTE-RUNTIME-01 | Current master local runtime | Passed | Started on an isolated port; Flyway V1-V6 completed, `/actuator/health` returned 200, and `/api/public/home` returned 200. |
| CONTRACT-01 | Compatibility with this workspace's `minecraft-club-project-hub` frontend | Incompatible | Frontend requires `/api/project/object-items`, `/api/project/minds`, and `/api/admin/object-items`; remote master exposes the separate main-site contract under `/api/public/**` and `/api/admin/content/**`. |
| PR-02-01 | Legacy backend PR against current master | Conflicting by design | PR #2 contains the former `fun.utf8.nekoprojectbackend` project. Current master has migrated to `top.foxball.nekomainsite`; merging both would restore a second, conflicting backend. |

Retest rule: do not rerun this check unless either remote master or the frontend API contract changes. Do not merge PR #2 into the current master without an explicit migration plan.

## 2026-08-12 Backend delivery verification `BACKEND-20260812-02`

Scope: the API-compatible `nekoBackend` repository. The checks below were run after
adding its reproducible Docker startup files and fixing the health endpoint JSON
negotiation. Existing frontend UI checks were not repeated because frontend source and
configuration did not change.

| ID | Check | Result | Evidence |
| --- | --- | --- | --- |
| BACKEND-BUILD-02 | Clean Kotlin compile, tests, and runnable package | Passed | `gradlew.bat clean test bootJar --no-daemon` completed with 19 tests and 9 tasks. |
| DOCKER-CONFIG-02 | Compose configuration validation | Passed | `docker compose config` resolved PostgreSQL, Redis, backend environment, volumes, and port mapping. |
| DOCKER-BOOT-02 | Fresh Docker image build and service startup | Passed | A new image built from source; PostgreSQL and Redis became healthy and backend started on isolated port `8281`. |
| API-DOCKER-02 | Public project API from the fresh stack | Passed | `GET /api/project/object-items?status=IN_PROGRESS` returned `200` with seeded project data. |
| HEALTH-DOCKER-02 | Default health response | Passed | `GET /actuator/health` returned `200` with DB and Redis `UP`; the local mail probe is disabled unless explicitly enabled. |
| CORS-DOCKER-02 | Frontend development origin preflight | Passed | `OPTIONS` from `http://127.0.0.1:3000` returned `200`, the requested origin, and credentials enabled. |

Retest rule: rerun `BACKEND-BUILD-02` after Kotlin, Gradle, or test configuration
changes. Rerun `DOCKER-CONFIG-02` through `CORS-DOCKER-02` after Docker, runtime
configuration, API contract, or CORS changes.
