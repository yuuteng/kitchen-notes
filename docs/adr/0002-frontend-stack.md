# 0002 前端用 Vite + React + TypeScript + Tailwind CSS + Motion

- 状态：已接受
- 版本：1.0.0
- 日期：2026-11-27

## 背景

应用要同时在手机和电脑上用，手机优先。界面要求动画多、观感接近 iOS，但录入操作要简单。

## 决定

- 构建：Vite。纯客户端单页应用，不做服务端渲染。
- 界面：React + TypeScript，路由用 react-router-dom。
- 样式：Tailwind CSS 4（`@tailwindcss/vite`），设计令牌定义在 `src/index.css` 的 `@theme` 里。
- 动效：Motion（`motion/react`）。
- 包管理：pnpm。
- 图表：手写 SVG，不引入图表库。

布局以 1024px 为界：以下是手机布局（底部导航栏），以上是电脑布局（左侧边栏，食谱详情显示在右侧面板）。

## 理由

- 产物是静态文件，直接放 Cloudflare Pages，不需要适配层（见 0001）。
- 图表只有三四种，且要和界面的配色、动效一致。手写 SVG 的代码量小于学习并定制一个图表库。

## 后果

- 首屏内容由浏览器渲染，没有搜索引擎可读的页面。这是私人应用，不需要。
- 图表的坐标轴、刻度、空状态都要自己维护（`src/components/CoffeeCharts.tsx`）。
- 全局样式要注意 Tailwind 的层级：写在层外的规则会压过工具类。表单控件的字体重置因此放在 `@layer base` 里。
