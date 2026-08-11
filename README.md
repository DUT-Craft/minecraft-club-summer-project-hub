# Minecraft Club Summer Project Hub

猫娘社 Minecraft 夏令营项目站前端。访客可以浏览公开项目和想法墙、投稿项目或想法、评论项目、申请加入项目，并在“我的提交”中用匿名追踪码查看处理状态。项目负责人使用项目控制密码管理自己的项目；账号管理员使用后端 JWT 管理项目、想法和项目运营内容。

## 技术栈

- Nuxt 4
- Vue 3
- TypeScript
- Tailwind CSS
- Naive UI

前端只负责页面和后端 API 调用，项目数据、审核状态、账号和文件均由 `NekoProjectBackend` 提供，不使用本地 JSON 数据目录。

## 页面

- `/`：项目站首页
- `/mall`：公开项目列表
- `/ideas`：公开想法墙
- `/projects/:id`：项目详情、动态、评论和加入申请
- `/submit`：项目投稿和想法投稿
- `/submit/success`：项目投稿成功信息
- `/submissions`：当前浏览器保存的匿名投稿追踪记录
- `/admin`：项目负责人密码入口和管理员账号登录
- `/admin/projects/:id`：项目负责人管理页
- `/admin/manage`：管理员控制台
- `/admin/manage/projects`、`/admin/manage/ideas`：管理员列表和详情页

## 本地运行

先安装依赖：

```powershell
npm install
```

开发服务器：

```powershell
npm run dev
```

默认地址为 `http://localhost:3000`。API 地址由 `NUXT_PUBLIC_API_BASE` 设置；本地联调时可临时设置为本地后端的 `/api` 地址，静态部署时必须使用浏览器可访问的线上后端地址，例如：

```text
NUXT_PUBLIC_API_BASE=https://api.project.doh.ink/api
```

生产静态文件：

```powershell
npm run generate
```

生成目录为 `.output/public`。`esa.jsonc` 已配置为 ESA 单页应用部署方式。

## 认证约定

- 匿名投稿状态使用响应中的追踪码，并通过 `X-Submission-Tracking-Token` 请求头查询。
- 项目负责人会话只保存在当前浏览器标签页的 `sessionStorage`，控制密码不会进入 URL。
- 管理员访问令牌保存在当前标签页的 `sessionStorage`，刷新令牌由后端 HttpOnly Cookie 管理。
- 管理员退出时会请求后端注销接口，然后清除本地会话。

## 提交前检查

```powershell
npm run generate
npx vue-tsc --noEmit
npm audit --omit=dev
```

不要提交 `.env`、`.env.local`、`node_modules/`、`.nuxt/`、`.output/`、`data/`、测试截图或日志。后端生产配置、数据库迁移和账号安全要求见后端仓库的 README。
