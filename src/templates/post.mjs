/**
 * Article reading page template: prose sheet + prev/next pager + sticky right TOC + mobile TOC drawer.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { renderPage } from './layout.mjs';
import { ICONS } from './icons.mjs';
import { resolveMediaUrl } from './components.mjs';

export function renderPostPage({ site, post, prevPost, nextPost, root, assetVersion }) {
  const coverSrc = resolveMediaUrl(post.cover, root);
  const tocLinks = post.toc
    .map(
      (item) =>
        `<a class="toc-link" href="#${escapeHtml(item.id)}" data-level="${item.level}">${escapeHtml(item.text)}</a>`
    )
    .join('\n');

  const tagsHtml = post.tags
    .map(
      (tag) =>
        `<a class="article-tag" href="${root}tags/?tag=${encodeURIComponent(tag)}"># ${escapeHtml(tag)}</a>`
    )
    .join('');

  const prevHtml = prevPost
    ? `<a class="blog-card pager-card" data-dir="prev" href="${root}posts/${prevPost.slug}/">
         <span class="pager-label">← 上一篇</span>
         <span class="pager-title">${escapeHtml(prevPost.title)}</span>
       </a>`
    : `<div class="pager-placeholder" aria-hidden="true"></div>`;

  const nextHtml = nextPost
    ? `<a class="blog-card pager-card is-next" data-dir="next" href="${root}posts/${nextPost.slug}/">
         <span class="pager-label">下一篇 →</span>
         <span class="pager-title">${escapeHtml(nextPost.title)}</span>
       </a>`
    : `<div class="pager-placeholder" aria-hidden="true"></div>`;

  const content = `
    <div class="page-container layout-post">
      <div class="post-main-col">
        <article class="blog-card article-sheet">
          ${
            coverSrc
              ? `<div class="article-cover-wrap"><img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(post.title)}" decoding="async"></div>`
              : ''
          }
          <header class="article-header">
            <div class="article-meta-top">
              <div class="article-meta-list">
                <span class="meta-item">
                  <span class="meta-icon" aria-hidden="true">${ICONS.calendar}</span>
                  <time datetime="${escapeHtml(post.dateISO)}">${escapeHtml(post.dateShort)}</time>
                </span>
                <span class="meta-item">
                  <span class="meta-icon" aria-hidden="true">${ICONS.folder}</span>
                  <a href="${root}categories/?cat=${encodeURIComponent(post.category)}">${escapeHtml(post.category)}</a>
                </span>
                <span class="meta-item">
                  <span class="meta-icon" aria-hidden="true">${ICONS.clock}</span>
                  <span>${escapeHtml(post.wordCountLabel)} · 约 ${post.readingTimeMinutes} 分钟</span>
                </span>
              </div>
              <button type="button" id="btn-reading-font" class="font-toggle-btn" aria-pressed="false">切换：霞鹜文楷</button>
            </div>
            <h1 class="article-title">${escapeHtml(post.title)}</h1>
            <div class="article-tags">${tagsHtml}</div>
          </header>
          <div class="prose" id="article-prose">
${post.html}
          </div>
        </article>

        <nav class="post-pager" aria-label="相邻文章">
          ${prevHtml}
          ${nextHtml}
        </nav>
      </div>

      <aside class="post-toc-aside" aria-label="文章目录">
        <div class="toc-sticky">
          <div class="toc-head">
            <span>文章目录</span>
            <span id="toc-progress" class="toc-progress">0%</span>
          </div>
          <nav id="toc-nav" class="toc-nav">
            ${tocLinks || '<span class="toc-empty">暂无目录</span>'}
          </nav>
          <button type="button" id="btn-back-top" class="toc-top-btn">↑ 返回顶部</button>
        </div>
      </aside>
    </div>

    <button type="button" id="btn-mobile-toc" class="mobile-toc-fab" aria-label="打开文章目录" aria-expanded="false" aria-controls="mobile-toc-drawer">目录</button>
    <div id="mobile-toc-drawer" class="mobile-toc-drawer" hidden role="dialog" aria-modal="true" aria-label="文章目录">
      <div class="mobile-toc-backdrop" data-toc-close></div>
      <div class="mobile-toc-panel">
        <div class="mobile-toc-head">
          <span>文章目录</span>
          <button type="button" class="icon-btn" data-toc-close aria-label="关闭目录">${ICONS.close}</button>
        </div>
        <nav class="mobile-toc-body">
          ${tocLinks || '<span class="toc-empty">暂无目录</span>'}
        </nav>
      </div>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: 'post',
    heroVariant: 'compact',
    activeNav: '',
    title: post.title,
    description: post.excerpt,
    content,
    assetVersion,
  });
}
