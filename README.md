# tokamak9000 个人博客

一个简洁清爽的静态个人博客（[tokamak9000.github.io](https://tokamak9000.github.io/)），采用原生 Node.js 构建，支持主题色相自由调节、明暗模式、中文全文搜索、霞鹜文楷阅读字体切换与响应式排版。

## 快速开始

需要 **Node.js >= 20**：

```bash
npm ci                 # 安装依赖
npm run build          # 构建静态站点到 dist/
npm run serve          # 本地预览 http://127.0.0.1:4173/
npm run verify:content # 校验文章内容完整性与链接有效性
```

也支持子路径预览：

```bash
node src/ssg/serve.mjs --port 4173 --base /blog/
```

## 写一篇新文章

在 `content/posts/` 下新建任意 `.md` 文件（例如 `content/posts/2026-12-my-note.md`），写好 Frontmatter 和正文即可，无需手动登记索引：

```markdown
---
title: "文章标题"
date: "2026-12-05 20:30"
category: "技术笔记"
tags:
  - "Agent"
  - "笔记"
cover: "media/optional-cover.jpg"
---

这里开始写正文内容……
```

- `slug` 省略时会自动使用文件名。
- `excerpt`、字数统计与预计阅读时间省略时会自动根据正文生成。
- `cover` 为可选项，不填时首页会自动展示简洁的无封面卡片。

## 更换头图与头像

把图片放进 `content/media/` 目录即可：

- `content/media/banner.jpg`（支持 `.jpg`/`.png`/`.webp`/`.avif`）：自动作为顶部头图。
- `content/media/avatar.jpg`：自动作为侧边栏头像。
- 可在 `site.config.json` 中填写 `bannerCredit` 标注画师署名，或修改 `defaultHue` 更改默认主题色相。

更多说明见 [content/media/README.md](content/media/README.md)。

## 部署到 GitHub Pages

项目已配置 `.github/workflows/deploy.yml`：每次推送到 `main` 分支后，GitHub Actions 会自动执行 `npm run build`、`npm run verify:content` 并将 `dist/` 发布到 GitHub Pages。
