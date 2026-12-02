/**
 * Shared UI components: Sidebar (Profile + Categories + Tags) and Post Card.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { ICONS } from './icons.mjs';

export function resolveMediaUrl(mediaPath, root) {
  if (!mediaPath) return '';
  if (/^(?:https?:|data:|\/)/i.test(mediaPath)) return mediaPath;
  return `${root}${mediaPath.replace(/^\.\//, '')}`;
}

export function renderSidebar({ site, posts, categories, tags, root }) {
  const avatarSrc = resolveMediaUrl(site.resolvedAvatar, root);
  const monogram = (site.author || site.title || 'T').slice(0, 1).toUpperCase();

  const categoryRows = categories
    .map(
      (cat) => `
        <a class="category-row" href="${root}categories/?cat=${encodeURIComponent(cat.name)}">
          <span>${escapeHtml(cat.name)}</span>
          <span class="count-chip">${cat.count}</span>
        </a>`
    )
    .join('');

  const tagPills = tags
    .map(
      (tag) =>
        `<a class="tag-pill" href="${root}tags/?tag=${encodeURIComponent(tag.name)}">${escapeHtml(tag.name)}</a>`
    )
    .join('');

  return `
    <aside class="site-sidebar" aria-label="侧边栏">
      <div class="blog-card profile-card">
        <div class="profile-avatar-wrap">
          ${
            avatarSrc
              ? `<img class="profile-avatar" src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(site.author)}" decoding="async">`
              : `<div class="profile-avatar-placeholder" aria-hidden="true">${escapeHtml(monogram)}</div>`
          }
        </div>
        <div class="profile-name">${escapeHtml(site.author)}</div>
        <div class="profile-accent-bar" aria-hidden="true"></div>
        <p class="profile-bio">${escapeHtml(site.bio)}</p>
        <div class="profile-stats">
          <a class="profile-stat" href="${root}archives/">
            <strong class="profile-stat-num">${posts.length}</strong>
            <span class="profile-stat-label">文章</span>
          </a>
          <a class="profile-stat" href="${root}categories/">
            <strong class="profile-stat-num">${categories.length}</strong>
            <span class="profile-stat-label">分类</span>
          </a>
          <a class="profile-stat" href="${root}tags/">
            <strong class="profile-stat-num">${tags.length}</strong>
            <span class="profile-stat-label">标签</span>
          </a>
        </div>
        <div class="profile-links">
          ${
            site.github
              ? `<a class="profile-link" href="${escapeHtml(site.github)}" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub">${ICONS.github}</a>`
              : ''
          }
          ${
            site.email
              ? `<a class="profile-link" href="mailto:${escapeHtml(site.email)}" aria-label="邮箱" title="${escapeHtml(site.email)}">${ICONS.mail}</a>`
              : ''
          }
          <a class="profile-link" href="${root}rss.xml" aria-label="RSS 订阅" title="RSS 订阅">${ICONS.rss}</a>
        </div>
      </div>

      <div class="blog-card sidebar-card">
        <h2 class="sidebar-heading">分类</h2>
        <div class="category-list">${categoryRows}</div>
      </div>

      <div class="blog-card sidebar-card">
        <h2 class="sidebar-heading">标签</h2>
        <div class="tag-cloud">${tagPills}</div>
      </div>
    </aside>`;
}

export function renderPostCard(post, root) {
  const coverSrc = resolveMediaUrl(post.cover, root);
  const hasCover = Boolean(coverSrc);
  const postHref = `${root}posts/${post.slug}/`;
  const tagsHtml = post.tags
    .slice(0, 4)
    .map(
      (tag) =>
        `<a class="post-tag" href="${root}tags/?tag=${encodeURIComponent(tag)}"># ${escapeHtml(tag)}</a>`
    )
    .join('');

  return `
    <article class="blog-card post-card" data-has-cover="${hasCover ? 'true' : 'false'}" data-category="${escapeHtml(post.category)}" data-tags="${escapeHtml(post.tags.join('|'))}">
      <div class="post-card-body">
        <h2 class="post-card-title">
          <a href="${postHref}">${escapeHtml(post.title)}</a>
        </h2>
        <div class="post-card-meta">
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
        <p class="post-card-excerpt">${escapeHtml(post.excerpt)}</p>
        <div class="post-card-tags">${tagsHtml}</div>
      </div>
      ${
        hasCover
          ? `<a class="post-card-cover" href="${postHref}" aria-label="${escapeHtml(post.title)}"><img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(post.title)}" loading="lazy" decoding="async"></a>`
          : `<a class="post-card-enter" href="${postHref}" aria-label="阅读文章：${escapeHtml(post.title)}">${ICONS.chevronRight}</a>`
      }
    </article>`;
}
