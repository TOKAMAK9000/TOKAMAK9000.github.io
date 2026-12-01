# 自定义头图、头像与文章封面

把喜欢的插画或照片放进当前目录（`content/media/`），重新运行 `npm run build` 即可生效。

## 1. 自动识别站点头图与头像

直接把图片命名为以下文件名放入本目录即可（支持 `.jpg`、`.jpeg`、`.png`、`.webp`、`.avif`），无需修改配置：

- **顶部横幅头图**：`banner.jpg`（推荐横屏 16:9 或宽幅插画，宽度 `>= 1920px`）
- **侧边栏头像**：`avatar.jpg`（推荐 1:1 正方形）

> 如果你放了 Pixiv 等来源的画师作品，可以在根目录 `site.config.json` 中填写 `bannerCredit`（例如 `"画师名 / Pixiv ID"`），页面头图右下角会自动显示小小的署名水印。

## 2. 手动指定路径

也可以在 `site.config.json` 中显式填写相对路径（相对于构建后的站点根目录）：

```json
{
  "banner": "media/my-sky.webp",
  "bannerCredit": "画师名 · Pixiv",
  "avatar": "media/my-avatar.png"
}
```

## 3. 为单篇文章设置封面图

将封面图放进本目录（例如 `content/media/post-cover.jpg`），然后在对应文章的 Markdown Frontmatter 中添加：

```yaml
cover: "media/post-cover.jpg"
```

没有设置 `cover` 的文章会自动呈现简洁的无图卡片布局，无需凑图。
