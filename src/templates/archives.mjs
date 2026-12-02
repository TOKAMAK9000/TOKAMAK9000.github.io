/**
 * Archives page template: clean chronological timeline grouped by year.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { renderPage } from './layout.mjs';
import { renderSidebar } from './components.mjs';

export function renderArchivesPage({ site, posts, categories, tags, root, assetVersion }) {
  const sidebarHtml = renderSidebar({ site, posts, categories, tags, root });

  const byYear = new Map();
  for (const post of posts) {
    const year = post.year || '未知';
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(post);
  }

  const groupsHtml = [...byYear.entries()]
    .map(([year, items]) => {
      const listHtml = items
        .map(
          (post) => `
            <a class="archive-item" href="${root}posts/${post.slug}/">
              <span class="archive-date">${escapeHtml(post.monthDay)}</span>
              <span class="archive-title">${escapeHtml(post.title)}</span>
              <span class="archive-cat">${escapeHtml(post.category)}</span>
            </a>`
        )
        .join('');

      return `
        <section class="archive-year-group">
          <div class="archive-year-row">
            <h2 class="archive-year">${escapeHtml(year)}</h2>
            <span class="archive-count">共 ${items.length} 篇</span>
          </div>
          <div class="archive-list">${listHtml}</div>
        </section>`;
    })
    .join('');

  const content = `
    <div class="page-container layout-home">
      ${sidebarHtml}
      <section class="main-feed" aria-label="文章归档">
        <div class="blog-card archive-sheet">
          <h1 class="page-heading">归档</h1>
          <p class="page-sub">目前一共记录了 ${posts.length} 篇文章。</p>
          ${groupsHtml}
        </div>
      </section>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: 'archives',
    heroVariant: 'compact',
    activeNav: 'archives',
    title: '归档',
    description: `${site.title} 的全部文章归档`,
    content,
    assetVersion,
  });
}
