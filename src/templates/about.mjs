/**
 * About page template.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { renderPage } from './layout.mjs';
import { renderSidebar } from './components.mjs';

export function renderAboutPage({ site, posts, categories, tags, aboutTitle, aboutDesc, aboutHtml, root, assetVersion }) {
  const sidebarHtml = renderSidebar({ site, posts, categories, tags, root });

  const content = `
    <div class="page-container layout-home">
      ${sidebarHtml}
      <section class="main-feed" aria-label="关于页面">
        <article class="blog-card article-sheet">
          <header class="article-header">
            <h1 class="article-title">${escapeHtml(aboutTitle || '关于')}</h1>
          </header>
          <div class="prose">
${aboutHtml}
          </div>
        </article>
      </section>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: 'about',
    heroVariant: 'compact',
    activeNav: 'about',
    title: aboutTitle || '关于',
    description: aboutDesc || `关于 ${site.title}`,
    content,
    assetVersion,
  });
}
