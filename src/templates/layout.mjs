/**
 * Base HTML document shell shared by every page in the blog.
 */
import { escapeHtml } from '../ssg/markdown.mjs';
import { ICONS, FAVICON_DATA_URI } from './icons.mjs';
import { resolveMediaUrl } from './components.mjs';

const HUE_PRESETS = [
  { hue: 46, label: '橙色' },
  { hue: 25, label: '红色' },
  { hue: 350, label: '粉色' },
];

function renderNavLinks(root, activeNav) {
  const items = [
    { id: 'home', label: '首页', href: `${root}` },
    { id: 'archives', label: '归档', href: `${root}archives/` },
    { id: 'categories', label: '分类', href: `${root}categories/` },
    { id: 'tags', label: '标签', href: `${root}tags/` },
    { id: 'about', label: '关于', href: `${root}about/` },
  ];
  return items
    .map((item) => {
      const active = activeNav === item.id;
      return `<a href="${item.href}"${active ? ' class="is-active" aria-current="page"' : ''}>${item.label}</a>`;
    })
    .join('');
}

function renderAntiFoucScript(defaultHue) {
  const safeHue = Number.isFinite(Number(defaultHue)) ? Math.round(Number(defaultHue)) : 46;
  return `<script>
(function(){
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('blog.theme');
    if (t === 'dark' || t === 'light') d.setAttribute('data-theme', t);
    var h = localStorage.getItem('blog.hue.v3');
    var hueVal = (h !== null && h !== '' && !isNaN(Number(h))) ? Math.max(0, Math.min(360, Math.round(Number(h)))) : ${safeHue};
    d.style.setProperty('--hue', String(hueVal));
    var f = localStorage.getItem('blog.font');
    if (f === 'wenkai' || f === 'sans') d.setAttribute('data-reading-font', f);
  } catch (e) {}
})();
</script>`;
}

function formatAssetQuery(assetVersion, key) {
  const version = typeof assetVersion === 'string' ? assetVersion : assetVersion?.[key];
  return version ? `?v=${encodeURIComponent(String(version))}` : '';
}

export function renderPage({
  site,
  root,
  pageType,
  heroVariant = 'compact',
  activeNav = '',
  title,
  description,
  content,
  assetVersion = null,
}) {
  const pageTitle = title ? `${title} · ${site.title}` : site.title;
  const pageDesc = description || site.description;
  const defaultHue = Number.isFinite(Number(site.defaultHue)) ? Math.round(Number(site.defaultHue)) : 46;
  const bannerSrc = resolveMediaUrl(site.resolvedBanner, root);
  const navHtml = renderNavLinks(root, activeNav);
  const resolvedVersion = assetVersion ?? site?.assetVersion ?? null;
  const tokensQuery = formatAssetQuery(resolvedVersion, 'tokens');
  const layoutQuery = formatAssetQuery(resolvedVersion, 'layout');
  const articleQuery = formatAssetQuery(resolvedVersion, 'article');
  const appQuery = formatAssetQuery(resolvedVersion, 'app');

  const hueDotsHtml = HUE_PRESETS.map(
    (p) =>
      `<button type="button" class="hue-dot${p.hue === defaultHue ? ' is-active' : ''}" data-hue="${p.hue}" title="${p.label}" aria-label="${p.label}"><span class="hue-swatch-circle" aria-hidden="true"></span><span class="hue-swatch-label">${p.label}</span></button>`
  ).join('');

  return `<!doctype html>
<html lang="zh-CN" data-theme="light" data-reading-font="sans" data-default-hue="${defaultHue}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(pageDesc)}">
  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.title)}" href="${root}rss.xml">
  ${renderAntiFoucScript(defaultHue)}
  <link rel="stylesheet" href="${root}assets/styles/tokens.css${tokensQuery}">
  <link rel="stylesheet" href="${root}assets/styles/layout.css${layoutQuery}">
  <link rel="stylesheet" href="${root}assets/styles/article.css${articleQuery}">
</head>
<body>
  <div class="ambient-stage-host" id="ambient-stage-host" aria-hidden="true"></div>
  <div class="reading-progress" id="reading-progress" aria-hidden="true"></div>
  <header class="site-header">
    <div class="site-header-inner">
      <a class="site-brand" href="${root}">
        ${ICONS.brand}
        <span>${escapeHtml(site.title)}</span>
      </a>
      <nav class="site-nav" aria-label="主导航">${navHtml}</nav>
      <div class="site-actions">
        <button type="button" id="btn-search" class="icon-btn" aria-label="搜索文章" title="搜索">${ICONS.search}</button>
        <button type="button" id="btn-hue" class="icon-btn" aria-label="主题色相" title="主题色相" aria-expanded="false" aria-controls="hue-popover">${ICONS.palette}</button>
        <button type="button" id="btn-theme" class="icon-btn" aria-label="切换明暗主题" title="切换明暗主题">${ICONS.moon}${ICONS.sun}</button>
        <button type="button" id="btn-mobile-nav" class="icon-btn mobile-menu-btn" aria-label="展开导航菜单" aria-expanded="false" aria-controls="mobile-nav-panel">${ICONS.menu}</button>
      </div>
      <div class="mobile-nav-panel" id="mobile-nav-panel" hidden>${navHtml}</div>
      <div class="hue-popover" id="hue-popover" hidden role="dialog" aria-label="主题色相">
        <div class="hue-popover-head">
          <span class="hue-popover-title">主题色相 <span id="hue-value">${defaultHue}</span></span>
          <button type="button" id="btn-hue-reset" class="hue-reset-btn">重置</button>
        </div>
        <div class="hue-presets">${hueDotsHtml}</div>
        <input type="range" id="hue-slider" class="hue-slider" min="0" max="360" step="1" value="${defaultHue}" aria-label="调整主题色相">
      </div>
    </div>
  </header>
${renderHeroAndRest({ site, root, pageType, heroVariant, bannerSrc, content, appQuery })}`;
}

function renderHeroAndRest({ site, root, pageType, heroVariant, bannerSrc, content, appQuery }) {
  const heroOverlay =
    heroVariant === 'home'
      ? `<h1 class="hero-title">${escapeHtml(site.title)}</h1>
         <p class="hero-subtitle">${escapeHtml(site.subtitle)}</p>`
      : `<div class="hero-spacer" aria-hidden="true"></div>`;

  const creditHtml =
    bannerSrc && site.bannerCredit
      ? `<span class="hero-credit">${escapeHtml(site.bannerCredit)}</span>`
      : '';

  return `
  <section class="site-hero" data-hero-variant="${escapeHtml(heroVariant)}" data-hic-hero>
    <div class="hero-visual" data-hero-drawable>
      ${
        bannerSrc
          ? `<img class="hero-img" src="${escapeHtml(bannerSrc)}" alt="" decoding="async">`
          : `<div class="hero-sky" aria-hidden="true"></div>`
      }
    </div>
    <div class="hero-overlay">${heroOverlay}</div>
    ${creditHtml}
    <div class="hero-wave" aria-hidden="true">
      <svg viewBox="0 0 1440 96" preserveAspectRatio="none">
        <path d="M0,48 C240,92 480,14 720,48 C960,82 1200,18 1440,52 L1440,96 L0,96 Z" fill="var(--page-bg)" fill-opacity="0.38"/>
        <path d="M0,62 C280,26 540,90 840,54 C1100,22 1280,74 1440,58 L1440,96 L0,96 Z" fill="var(--page-bg)" fill-opacity="0.68"/>
        <path d="M0,72 C320,40 620,94 960,64 C1180,44 1340,76 1440,68 L1440,96 L0,96 Z" fill="var(--page-bg)"/>
      </svg>
    </div>
  </section>

  <main class="page-shell" id="page-shell" data-page-type="${escapeHtml(pageType)}" data-root="${escapeHtml(root)}">
${content}
  </main>

  <footer class="site-footer">
    <div class="site-footer-inner">
      <span>© ${escapeHtml(site.copyrightYear)} ${escapeHtml(site.author)} · 个人博客</span>
      <span aria-hidden="true">·</span>
      <a href="${root}rss.xml">RSS 订阅</a>
    </div>
  </footer>

  <div id="search-modal" class="search-modal" hidden role="dialog" aria-modal="true" aria-label="搜索文章">
    <div class="search-backdrop" data-search-close></div>
    <div class="search-panel">
      <div class="search-head">
        ${ICONS.search}
        <input type="search" id="search-input" placeholder="搜索文章标题、摘要、标签或目录..." autocomplete="off">
        <button type="button" id="btn-search-close" class="icon-btn" aria-label="关闭搜索">${ICONS.close}</button>
      </div>
      <div id="search-results"></div>
      <div id="search-status">输入关键词搜索文章</div>
    </div>
  </div>

  <div id="lightbox" class="lightbox" hidden role="dialog" aria-modal="true" aria-label="图片预览">
    <div class="lightbox-backdrop"></div>
    <div class="lightbox-toolbar">
      <button type="button" id="lb-zoom-out" aria-label="缩小">−</button>
      <span id="lb-zoom-val">100%</span>
      <button type="button" id="lb-zoom-in" aria-label="放大">+</button>
      <button type="button" id="lb-reset" aria-label="重置缩放">重置</button>
      <button type="button" id="lb-close" aria-label="关闭预览">×</button>
    </div>
    <div class="lightbox-stage">
      <div class="lightbox-content"></div>
    </div>
  </div>

  <script type="module" src="${root}assets/js/app.js${appQuery}"></script>
</body>
</html>
`;
}
