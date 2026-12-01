/**
 * TOKAMAK // PRESS — Master Document Layout Template
 * Persistent Top Editorial Bar, #page-shell slot, Persistent MAKI-9000 VN HUD,
 * Overdrive Active Banner, Global Footer Telemetry & Modal Containers.
 */
import { escapeHtml } from '../ssg/markdown.mjs';

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800;900&family=IBM+Plex+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&family=Noto+Sans+SC:wght@400;500;700&family=Noto+Serif+JP:wght@700;900&family=Noto+Serif+SC:wght@700;900&display=swap';

const FAVICON_SVG_URI =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect width="64" height="64" fill="#141311"/>' +
      '<rect x="3" y="3" width="58" height="58" fill="none" stroke="#D92B2B" stroke-width="2.5"/>' +
      '<circle cx="32" cy="32" r="19" fill="none" stroke="#E07800" stroke-width="5"/>' +
      '<circle cx="32" cy="32" r="9" fill="none" stroke="#FBF9F3" stroke-width="2.5"/>' +
      '<path d="M12 32h9M43 32h9M32 12v9M32 43v9" stroke="#D92B2B" stroke-width="2.5"/>' +
    '</svg>'
  );

export function renderLayout({
  title,
  description,
  basePrefix,
  pageType,
  postSlug = '',
  issueCode = '',
  readingMinutes = '',
  bodyHtml,
  author
}) {
  const b = basePrefix; // e.g. "./" on root, "../../" on /posts/<slug>/, or explicit BASE_PATH
  const fullTitle = title ? `${title} — TOKAMAK // PRESS` : 'TOKAMAK // PRESS — 托卡马克手记';
  const desc = description || author.bio;
  const pageSlugAttr = postSlug ? ` data-post-slug="${escapeHtml(postSlug)}"` : '';
  const issueAttr = issueCode ? ` data-issue-code="${escapeHtml(issueCode)}"` : '';
  const readMinAttr = readingMinutes ? ` data-reading-minutes="${escapeHtml(String(readingMinutes))}"` : '';

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="paper" data-fx="cinema">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="app-base" content="${escapeHtml(b)}" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta property="og:type" content="${pageType === 'post' ? 'article' : 'website'}" />
  <meta property="og:title" content="${escapeHtml(fullTitle)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:image" content="${escapeHtml(b)}assets/art/art-emblem-torus.png" />
  <link rel="icon" type="image/svg+xml" href="${FAVICON_SVG_URI}" />
  <link rel="alternate" type="application/rss+xml" title="TOKAMAK // PRESS RSS" href="${escapeHtml(b)}rss.xml" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link rel="stylesheet" href="${GOOGLE_FONTS_URL}" crossorigin="anonymous" />
  <link rel="stylesheet" href="${escapeHtml(b)}assets/styles/tokens.css" />
  <link rel="stylesheet" href="${escapeHtml(b)}assets/styles/editorial.css" />
  <link rel="stylesheet" href="${escapeHtml(b)}assets/styles/reading.css" />
  <link rel="stylesheet" href="${escapeHtml(b)}assets/styles/fx.css" />
</head>
<body>
  <header class="topbar" role="banner">
    <div class="topbar-inner">
      <a class="brand-lockup" href="${escapeHtml(b)}" data-nav data-nav-dir="backward">
        <span class="brand-mark"><span class="brand-full">TOKAMAK // 9000</span><span class="brand-short" aria-hidden="true">TMK//9K</span></span>
        <span class="brand-slash">/</span>
        <span class="brand-cjk">托卡马克手记</span>
      </a>
      <nav class="topbar-nav" aria-label="Primary sections">
        <a class="topbar-link" href="${escapeHtml(b)}#archive" data-nav>ARCHIVE / 08</a>
        <a class="topbar-link" href="${escapeHtml(b)}#chronicle" data-nav>GROK BUILD / 04</a>
        <a class="topbar-link" href="${escapeHtml(b)}#colophon" data-nav>COLOPHON</a>
        <a class="topbar-link" href="${escapeHtml(b)}rss.xml">RSS</a>
      </nav>
      <div class="topbar-controls">
        <div class="fx-deck" data-fx-deck role="group" aria-label="WebGL html-in-canvas FX mode">
          <button type="button" class="fx-deck-btn" data-fx-mode="overdrive" aria-pressed="false" title="Full-page html-in-canvas shader lens (O)">
            <span class="fx-deck-dot" aria-hidden="true"></span><span class="fx-label-full">OVERDRIVE</span><span class="fx-label-short" aria-hidden="true">OVR</span>
          </button>
          <button type="button" class="fx-deck-btn is-active" data-fx-mode="cinema" aria-pressed="true" title="Hero, cards, page-curl &amp; masthead shaders + native crisp article DOM (O)">
            <span class="fx-deck-dot" aria-hidden="true"></span><span class="fx-label-full">CINEMA</span><span class="fx-label-short" aria-hidden="true">CIN</span>
          </button>
          <button type="button" class="fx-deck-btn" data-fx-mode="paper" aria-pressed="false" title="Zero-motion archival print mode (O)">
            <span class="fx-deck-dot" aria-hidden="true"></span><span class="fx-label-full">PAPER</span><span class="fx-label-short" aria-hidden="true">PPR</span>
          </button>
        </div>
        <button type="button" class="ctrl-btn" data-action="toggle-theme" aria-label="Toggle Paper / Reactor theme (T)" title="Toggle theme (T)">
          <span data-theme-label>PAPER ☀</span>
        </button>
        <button type="button" class="ctrl-btn" data-action="open-search" aria-label="Search archive and 202 sections" title="Search (⌘K or /)">
          <span class="ctrl-label-hide-sm">SEARCH</span><kbd>⌘K</kbd>
        </button>
      </div>
    </div>
  </header>

  <div class="overdrive-banner" data-overdrive-banner hidden role="status" aria-live="polite">
    <span>OVERDRIVE ACTIVE · PRESS ESC OR O FOR CRISP PAPER</span>
    <button type="button" data-action="exit-overdrive">EXIT [ESC]</button>
  </div>

  <main id="page-shell" class="page-shell" data-page-shell data-page-type="${escapeHtml(pageType)}"${pageSlugAttr}${issueAttr}${readMinAttr}>
${bodyHtml}
  </main>

  <footer class="site-footer" role="contentinfo">
    <div class="site-footer-inner">
      <div>
        <strong>TOKAMAK // PRESS</strong> · 托卡马克手记 · ARCHIVE OF <strong>${escapeHtml(author.name)}</strong>
        · <a href="${escapeHtml(author.sourceBlogUrl)}" target="_blank" rel="noopener noreferrer">CNBLOGS SOURCE ↗</a>
        · <a href="${escapeHtml(b)}rss.xml">RSS FEED</a>
      </div>
      <div class="fx-telemetry-pill" data-fx-telemetry>RENDERER: BOOTING HTML-IN-CANVAS…</div>
    </div>
  </footer>

  <aside class="vn-hud" id="vn-hud" data-hic-stage="vn-hud" data-art-src="${escapeHtml(b)}assets/art/art-maki-vn-bust.png" data-emblem-src="${escapeHtml(b)}assets/art/art-emblem-torus.png" aria-label="MAKI-9000 Technical Archivist Commentary &amp; Reactor HUD">
    <button type="button" class="vn-restore-btn" data-action="toggle-vn" aria-label="Expand MAKI-9000 Commentary HUD" title="Expand MAKI-9000 HUD (M)">M9</button>
    <div class="vn-drawable" data-hic-drawable>
      <div class="vn-portrait-pane">
        <img class="vn-portrait-img" src="${escapeHtml(b)}assets/art/art-maki-vn-bust.png" alt="MAKI-9000 Archivist" width="896" height="1200" loading="eager" />
      </div>
      <div class="vn-dialogue-pane">
        <div class="vn-header">
          <span class="vn-speaker" data-vn-speaker>MAKI-9000 // ARCHIVIST</span>
          <div class="vn-controls">
            <span class="vn-counter tabular" data-vn-counter>01 / 04</span>
            <button type="button" class="vn-icon-btn" data-action="next-vn" title="Next commentary">NEXT ▸</button>
            <button type="button" class="vn-icon-btn" data-action="toggle-vn" aria-label="Collapse HUD" title="Collapse (M)">×</button>
          </div>
        </div>
        <p class="vn-text" data-vn-text>「托卡马克九〇〇〇号档案馆已上线。收录八篇 Agent Harness 核心剖析——建议从最新刊《PAC》或四框架对比特刊切入。」</p>
        <div class="vn-reactor-bar">
          <div class="reactor-minimap" data-reactor-minimap title="Article structure minimap — click to scrub"></div>
        </div>
      </div>
    </div>
  </aside>

  <div class="modal-backdrop" data-search-modal hidden>
    <div class="modal-frame" role="dialog" aria-modal="true" aria-label="Archive and Section Command Palette">
      <div class="modal-head">
        <span>⌘K // ARCHIVE &amp; 202-SECTION COMMAND PALETTE</span>
        <button type="button" class="modal-close-btn" data-action="close-search">ESC ×</button>
      </div>
      <div class="search-input-wrap">
        <input type="search" class="search-input" data-search-input placeholder="检索 8 篇专刊、202 个章节锚点、标签或关键字…" autocomplete="off" spellcheck="false" />
      </div>
      <div class="search-status" data-search-status>READY · 08 MONOGRAPHS · 202 HEADINGS</div>
      <ul class="search-results" data-search-results role="listbox"></ul>
    </div>
  </div>

  <div class="modal-backdrop" data-lightbox-modal hidden>
    <div class="modal-frame modal-frame--wide" role="dialog" aria-modal="true" aria-label="High-Resolution Diagram Inspector">
      <div class="modal-head">
        <span data-lightbox-caption>DIAGRAM INSPECTOR</span>
        <button type="button" class="modal-close-btn" data-action="close-lightbox">ESC ×</button>
      </div>
      <div class="lightbox-toolbar">
        <span data-lightbox-dims>HI-RES ARCHIVE</span>
        <div class="lightbox-zoom-controls">
          <button type="button" class="frame-btn" data-lightbox-preset="fit">FIT</button>
          <button type="button" class="frame-btn" data-lightbox-preset="1">100%</button>
          <button type="button" class="frame-btn" data-lightbox-preset="2">200%</button>
          <button type="button" class="frame-btn" data-lightbox-preset="3">300%</button>
          <button type="button" class="frame-btn" data-lightbox-step="-1" aria-label="Zoom out">−</button>
          <span class="tabular" data-lightbox-zoom>100%</span>
          <button type="button" class="frame-btn" data-lightbox-step="1" aria-label="Zoom in">+</button>
        </div>
      </div>
      <div class="lightbox-stage" data-lightbox-stage>
        <div class="lightbox-content" data-lightbox-content></div>
      </div>
    </div>
  </div>

  <div class="modal-backdrop" data-table-modal hidden>
    <div class="modal-frame modal-frame--wide" role="dialog" aria-modal="true" aria-label="Full-Viewport Technical Table Inspector">
      <div class="modal-head">
        <span data-table-modal-title>TABLE VIEW</span>
        <div class="table-toolbar-actions">
          <button type="button" class="modal-close-btn" data-action="modal-copy-tsv">COPY TSV</button>
          <button type="button" class="modal-close-btn" data-action="close-table-modal">ESC ×</button>
        </div>
      </div>
      <div class="table-modal-body" data-table-modal-body></div>
    </div>
  </div>

  <script type="module" src="${escapeHtml(b)}assets/js/main.js"></script>
</body>
</html>
`;
}
