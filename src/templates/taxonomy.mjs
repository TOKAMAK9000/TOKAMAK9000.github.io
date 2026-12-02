/**
 * Taxonomy pages template (shared by /categories/ and /tags/) with interactive client filtering.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { renderPage } from './layout.mjs';
import { renderSidebar, renderPostCard } from './components.mjs';

export function renderTaxonomyPage({ kind, site, posts, categories, tags, root, assetVersion }) {
  const isCategory = kind === 'categories';
  const heading = isCategory ? '分类' : '标签';
  const items = isCategory ? categories : tags;
  const sidebarHtml = renderSidebar({ site, posts, categories, tags, root });

  const pillsHtml = items
    .map(
      (item) => `
        <button type="button" class="filter-pill" data-filter-value="${escapeHtml(item.name)}">
          <span>${isCategory ? '' : '# '}${escapeHtml(item.name)}</span>
          <span class="count-chip">${item.count}</span>
        </button>`
    )
    .join('');

  const cardsHtml = posts.map((post) => renderPostCard(post, root)).join('\n');

  const content = `
    <div class="page-container layout-home">
      ${sidebarHtml}
      <section class="main-feed" aria-label="${heading}筛选">
        <div class="blog-card taxonomy-card" data-taxonomy-kind="${isCategory ? 'category' : 'tag'}">
          <h1 class="page-heading">${heading}</h1>
          <p class="page-sub">共 ${items.length} 个${heading}，${posts.length} 篇文章。</p>
          <div class="taxonomy-pills">
            <button type="button" class="filter-pill is-active" data-filter-all>
              <span>全部</span>
              <span class="count-chip">${posts.length}</span>
            </button>
            ${pillsHtml}
          </div>
        </div>
        <div class="post-list">
          ${cardsHtml}
        </div>
      </section>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: kind,
    heroVariant: 'compact',
    activeNav: kind,
    title: heading,
    description: `按${heading}浏览 ${site.title} 的文章`,
    content,
    assetVersion,
  });
}
