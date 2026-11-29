# 0009 推送 `main` 后由 GitHub Actions 自动部署

- 状态：已接受
- 版本：1.0.0
- 日期：2026-11-27

## 背景

代码放在 GitHub 公开仓库 `yuuteng/kitchen-notes`。希望改完代码推送后自动上线，不用手动执行命令。

## 决定

- `.github/workflows/deploy.yml` 在每次推送 `main` 时运行：安装依赖、构建、对线上 D1 执行未应用的迁移、把 `dist` 部署到 Cloudflare Pages。
- 需要两个仓库密钥：`CLOUDFLARE_API_TOKEN`（权限：Cloudflare Pages Edit、D1 Edit）和 `CLOUDFLARE_ACCOUNT_ID`。
- 没有配置令牌时只构建、不部署，并给出警告。
- 数据库改动一律写成 `migrations/` 下按编号排序的 SQL 文件，不直接改线上库。
- 仍可手动部署：`pnpm db:migrate` 然后 `pnpm deploy`。

## 理由

- Pages 项目最初是用“直接上传”方式创建的，这种项目不能改成 Cloudflare 自带的 Git 集成，所以用 GitHub Actions 加 API 令牌实现同样的效果。
- 迁移先于部署执行：新表结构对旧代码是兼容的（只增列），这样部署过程中不会出现代码找不到列的情况。

## 后果

- 推送到 `main` 就是上线，没有预发布环境。有风险的改动要先在本地用 `pnpm preview` 验证。
- 迁移一旦在线上执行就不能撤回。涉及重建表的迁移，执行前先导出数据库备份（`wrangler d1 export`）。
- API 令牌只存在 GitHub 仓库密钥里，不写入代码，也不出现在聊天记录中。
