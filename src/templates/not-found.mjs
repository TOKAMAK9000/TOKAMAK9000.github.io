/**
 * Clean 404 page template.
 */
import { renderPage } from './layout.mjs';

export function renderNotFoundPage({ site, root, assetVersion }) {
  const content = `
    <div class="page-container layout-centered">
      <div class="blog-card not-found-card">
        <div class="not-found-code">404</div>
        <h1 class="not-found-title">页面不存在</h1>
        <p class="not-found-desc">你访问的页面可能已经移动、改名或暂时找不到了。</p>
        <a class="btn-primary" href="${root}">返回首页</a>
      </div>
    </div>`;

  return renderPage({
    site,
    root,
    pageType: '404',
    heroVariant: 'compact',
    activeNav: '',
    title: '页面不存在',
    description: '404 页面不存在',
    content,
    assetVersion,
  });
}
