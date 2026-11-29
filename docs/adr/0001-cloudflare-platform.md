# 0001 全部运行在 Cloudflare 免费额度上

- 状态：已接受
- 版本：1.0.0
- 日期：2026-11-27

## 背景

这是一个家庭和朋友之间使用的个人应用，需要：存结构化记录、存照片、把一段文字交给 AI 整理成字段。要求长期不花钱，也不想维护服务器。

## 决定

所有部分都放在 Cloudflare：

- **Pages**：托管前端静态文件。
- **Pages Functions**：全部接口写在一个文件 `functions/api/[[path]].ts` 里，由它按路径分发。
- **D1**（SQLite）：存记录。
- **R2**：存照片。
- **Workers AI**：文字整理，模型 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`，失败时退到 `@cf/meta/llama-3.1-8b-instruct-fast`。

访问地址用 Cloudflare 提供的免费域名 `kitchen-notes-c3i.pages.dev`。

## 理由

- 数据库、对象存储、AI 都有免费额度，且在同一个平台内通过绑定直接调用，不需要管理密钥。
- 否决 Supabase：免费项目闲置后会被暂停，需要人工恢复。
- 否决 Vercel 与 Next.js：Next.js 部署到 Cloudflare 要多一层适配，这个应用用不到服务端渲染。
- 否决 GitHub Pages：只能放静态文件，接口、数据库、照片仍要另找地方。
- 接口只有十几个，单文件路由比引入框架更容易读。

## 后果

- 免费额度是整个 Cloudflare 账号共享的，其中 Workers AI 为每天 10,000 neurons。账号下项目变多时要留意。
- 强依赖 Cloudflare。迁移到别处需要重写接口层的绑定调用，并导出 D1 与 R2 的数据。
- D1 是 SQLite：不能原地修改 `CHECK` 约束，改约束要重建表（见 0011）。
