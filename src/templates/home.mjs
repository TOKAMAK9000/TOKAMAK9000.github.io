/**
 * Homepage template: 2-column layout (sidebar + post feed).
 */
import { renderPage } from './layout.mjs';
import { renderSidebar, renderPostCard } from './components.mjs';

export function renderHomePage({ site, posts, categories, tags, root, assetVersion }) {
  const sidebarHtml = renderSidebar({ site, posts, categories, tags, root });
  const cardsHtml = posts.map((post) => renderPostCard(post, root)).join('\n');

  const content = `
    <div class="page-container layout-home">
      ${sidebarHtml}
      <section class="main-feed" aria-label="文章列表">
        <div class="post-list">
          ${cardsHtml}
        </div>
      </section>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: 'home',
    heroVariant: 'home',
    activeNav: 'home',
    title: '',
    description: site.description,
    content,
    assetVersion,
  });
}
