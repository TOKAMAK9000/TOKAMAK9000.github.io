/**
 * TOKAMAK // PRESS — Homepage Editorial Atelier Template
 */
import { escapeHtml } from '../ssg/markdown.mjs';

function formatCharsK(n) {
  return `${(n / 1000).toFixed(1)}K`;
}

function getTrackForPost(post) {
  if (post.series?.id === 'grok-build') return 'grok-build';
  if (post.slug === 'how-grok-bot-works') return 'grok-bot';
  return 'harness-core';
}

function getCardVariant(issueNum) {
  if (issueNum === 8) return 'manga-card--lead';
  if (issueNum === 7) return 'manga-card--standard';
  if (issueNum === 6) return 'manga-card--magnum';
  if (issueNum === 5) return 'manga-card--side';
  return 'manga-card--act';
}

function renderCard(post, basePrefix, { isChronicle = false } = {}) {
  const issueNum = post.issueNum;
  const issueCode = post.issueCode;
  const variant = getCardVariant(issueNum);
  const track = getTrackForPost(post);
  const href = `${basePrefix}posts/${post.slug}/`;
  const actLabel = post.series ? `ACT ${['I', 'II', 'III', 'IV'][post.series.part - 1]} / 04` : null;

  let headerStamp = '';
  if (issueNum === 8) headerStamp = `<span class="stamp stamp--vermilion">LATEST ISSUE</span>`;
  else if (issueNum === 6) headerStamp = `<span class="stamp stamp--vermilion">SPECIAL EDITION // 48.1K</span>`;
  else if (actLabel) headerStamp = `<span class="stamp stamp--amber">${actLabel}</span>`;
  else if (issueNum === 7) headerStamp = `<span class="stamp stamp--amber">HARNESS CORE</span>`;
  else if (issueNum === 5) headerStamp = `<span class="stamp">REVERSE ENG</span>`;

  const metrics = [];
  metrics.push(`<span class="stamp tabular">${formatCharsK(post.charCount)} CHARS</span>`);
  metrics.push(`<span class="stamp tabular">${post.readingTimeMinutes} MIN</span>`);
  if (post.counts.tables > 0) {
    const cls = post.counts.tables >= 10 ? 'stamp stamp--vermilion tabular' : 'stamp tabular';
    metrics.push(`<span class="${cls}">${post.counts.tables} TABLES</span>`);
  }
  if (post.counts.mermaidBlocks > 0) {
    metrics.push(`<span class="stamp stamp--amber tabular">${post.counts.mermaidBlocks} MERMAID</span>`);
  }
  if (post.counts.images > 0) {
    metrics.push(`<span class="stamp tabular">${post.counts.images} DIAGRAMS</span>`);
  }
  if (post.counts.headings >= 25) {
    metrics.push(`<span class="stamp tabular">${post.counts.headings} SECTIONS</span>`);
  }

  return `
      <article class="manga-card ${variant}" data-hic-drawable data-post-slug="${escapeHtml(post.slug)}" data-track="${track}" data-date="${escapeHtml(post.dateOnly)}" data-issue="${escapeHtml(issueCode)}"${post.series ? ` data-series="${escapeHtml(post.series.id)}"` : ''}>
        <div class="card-header-bar">
          <span class="card-issue-code tabular">${escapeHtml(issueCode)}</span>
          ${headerStamp}
        </div>
        <div class="card-body">
          <h3 class="card-title">
            <a href="${escapeHtml(href)}" data-nav data-nav-dir="forward">${escapeHtml(post.title)}</a>
          </h3>
          <p class="card-excerpt">${escapeHtml(isChronicle ? post.summary : post.excerpt)}</p>
          <div class="card-metrics">${metrics.join('')}</div>
        </div>
        <div class="card-footer">
          <time datetime="${escapeHtml(post.dateISO)}">${escapeHtml(post.dateOnly)}</time>
          <span class="card-read-cue">OPEN DOSSIER ▸</span>
        </div>
      </article>`;
}

export function renderHomePage({ posts, totals, author, basePrefix }) {
  const b = basePrefix;
  const mainPosts = posts.filter((p) => !p.series); // VOL.08, VOL.07, VOL.06, VOL.05
  const grokChronicle = posts
    .filter((p) => p.series?.id === 'grok-build')
    .sort((a, z) => (a.series?.part || 0) - (z.series?.part || 0)); // I -> II -> III -> IV

  const latestPost = posts[0];
  const magnumPost = posts.find((p) => p.slug === 'four-agent-harnesses-comparison') || posts[2];

  const mainCardsHtml = mainPosts.map((p) => renderCard(p, b)).join('\n');
  const chronicleCardsHtml = grokChronicle
    .map((p) => renderCard(p, b, { isChronicle: true }))
    .join('\n');

  return `
    <section class="hero-stage drafting-surface" data-hic-stage="hero" data-art-src="${escapeHtml(b)}assets/art/art-hero-atelier.png">
      <div class="hero-art-backdrop" aria-hidden="true">
        <img class="hero-art-img" src="${escapeHtml(b)}assets/art/art-hero-atelier.png" alt="MAKI-9000 at the Tokamak Press Atelier" width="1376" height="768" loading="eager" />
      </div>
      <div class="hero-drawable" data-hic-drawable>
        <div class="hero-spine" aria-hidden="true">
          <span class="vertical-rail">托卡马克九〇〇〇・技術紀要・二〇二六</span>
          <span class="stamp stamp--vermilion">08</span>
        </div>
        <div class="hero-copy">
          <div class="hero-kicker">
            <span class="stamp stamp--vermilion">TOKAMAK // PRESS</span>
            <span class="stamp">VOL.01 — VOL.08</span>
            <span class="stamp stamp--amber">W3C HTML-IN-CANVAS EDITION</span>
          </div>
          <h1 class="hero-title" data-hic-collider>Agent Harness <span class="hero-title-accent">解析手记</span></h1>
          <p class="hero-subtitle">
            ${escapeHtml(author.name)} 的系统工程技术特刊：以源码级实证剖析 PAC 程序化编排、可扩展 Harness 架构、四框架 48.1K 字深度横评与 Grok Build 编年史。
          </p>
          <div class="hero-stats" data-hic-collider aria-label="Archive metrics">
            <div class="hero-stat"><span class="hero-stat-val tabular">0${totals.posts}</span><span class="hero-stat-lbl">MONOGRAPHS</span></div>
            <div class="hero-stat"><span class="hero-stat-val tabular">${formatCharsK(totals.totalChars)}</span><span class="hero-stat-lbl">CHARS</span></div>
            <div class="hero-stat"><span class="hero-stat-val tabular">${totals.tables}</span><span class="hero-stat-lbl">TABLES</span></div>
            <div class="hero-stat"><span class="hero-stat-val tabular">0${totals.mermaidBlocks}</span><span class="hero-stat-lbl">MERMAID</span></div>
            <div class="hero-stat"><span class="hero-stat-val tabular">0${totals.images}</span><span class="hero-stat-lbl">DIAGRAMS</span></div>
          </div>
          <div class="hero-actions">
            <a class="cta-primary" href="${escapeHtml(b)}posts/${escapeHtml(latestPost.slug)}/" data-nav data-nav-dir="forward" data-hic-collider>START LATEST // ${escapeHtml(latestPost.issueCode)} ▸</a>
            <a class="cta-secondary" href="${escapeHtml(b)}posts/${escapeHtml(magnumPost.slug)}/" data-nav data-nav-dir="forward" data-hic-collider>48K SPECIAL // ${escapeHtml(magnumPost.issueCode)}</a>
          </div>
        </div>
        <div aria-hidden="true"></div>
      </div>
    </section>

    <div class="hazard-divider" aria-hidden="true"></div>

    <section class="archive-section" id="archive" aria-labelledby="archive-heading">
      <div class="section-header">
        <div class="section-heading-group">
          <span class="section-kicker">SECTION 01 // FEATURED MONOGRAPHS</span>
          <h2 class="section-title" id="archive-heading">主刊档案 · ISSUE VOL.08 → VOL.05</h2>
        </div>
        <span class="stamp tabular" data-archive-count>04 SHOWN</span>
      </div>

      <div class="filter-strip" role="region" aria-label="Filter and sort issues">
        <div class="filter-tabs" role="group" aria-label="Topic tracks">
          <button type="button" class="filter-tab is-active" data-filter="all" aria-pressed="true">ALL · 08</button>
          <button type="button" class="filter-tab" data-filter="harness-core" aria-pressed="false">HARNESS CORE · 03</button>
          <button type="button" class="filter-tab" data-filter="grok-build" aria-pressed="false">GROK BUILD SERIES · 04</button>
          <button type="button" class="filter-tab" data-filter="grok-bot" aria-pressed="false">GROK BOT · 01</button>
        </div>
        <div class="sort-controls">
          <button type="button" class="sort-btn" data-action="toggle-sort" data-sort-state="newest">SORT: NEWEST ↓</button>
        </div>
      </div>

      <div class="manga-grid" id="archive-grid" data-archive-grid data-hic-stage="manga-cards">
${mainCardsHtml}
      </div>
    </section>

    <div class="hazard-divider" aria-hidden="true"></div>

    <section class="chronicle-section halftone-band" id="chronicle" aria-labelledby="chronicle-heading">
      <div class="section-header">
        <div class="section-heading-group">
          <span class="section-kicker">SECTION 02 // FOUR-PART CHRONICLE (VOL.01 → VOL.04)</span>
          <h2 class="section-title" id="chronicle-heading">Grok Build 是如何工作的 · 四卷编年史</h2>
        </div>
        <span class="stamp stamp--vermilion">39 TABLES · 2 MERMAID · 6 DIAGRAMS</span>
      </div>

      <div class="chronicle-banner">
        <div class="chronicle-art-wrap">
          <img class="chronicle-art-img" src="${escapeHtml(b)}assets/art/art-series-grok-build.png" alt="Grok Build Four-Part Technical Chronicle Spread" width="1376" height="768" loading="lazy" />
        </div>
        <div class="chronicle-banner-meta">
          <div class="chronicle-sequence">
            <span class="stamp stamp--ink">READING ORDER</span>
            <span>ACT I: 三层循环</span><span>→</span>
            <span>ACT II: 模型调用</span><span>→</span>
            <span>ACT III: compact 与会话减负</span><span>→</span>
            <span>ACT IV: 工具表与 sub agents</span>
          </div>
          <a class="frame-btn" href="${escapeHtml(b)}posts/${escapeHtml(grokChronicle[0].slug)}/" data-nav data-nav-dir="forward">BEGIN AT ACT I ▸</a>
        </div>
      </div>

      <div class="manga-grid chronicle-grid" data-hic-stage="manga-cards">
${chronicleCardsHtml}
      </div>
    </section>

    <div class="hazard-divider" aria-hidden="true"></div>

    <section class="colophon-section" id="colophon" aria-labelledby="colophon-heading">
      <div class="colophon-grid">
        <div class="colophon-emblem-box">
          <img class="colophon-emblem-img" src="${escapeHtml(b)}assets/art/art-emblem-torus.png" alt="Tokamak 9000 Ex-Libris Torus Seal" width="1024" height="1024" loading="lazy" />
          <span class="stamp">EX LIBRIS // 9000</span>
        </div>
        <div class="colophon-bio">
          <span class="section-kicker">AUTHOR DOSSIER &amp; COLOPHON</span>
          <h2 id="colophon-heading">${escapeHtml(author.name)} · 托卡马克手记</h2>
          <p>${escapeHtml(author.bio)}</p>
          <p style="font-size: 13.5px; color: var(--ink-muted);">
            全站由零外部主题框架的手写静态站点生成器编译，严格保留原博客全部 8 篇技术长文、81,934 个汉字、48 张技术对比表、9 段语法高亮代码块、2 张矢量化 Mermaid 流程图与 6 张本地高分辨率架构图；视觉引擎基于 2026 W3C <code>html-in-canvas</code> WebGL2 渐进增强，并始终捍卫长文阅读的原生 DOM 锐度。
          </p>
          <div class="colophon-links">
            <a class="ctrl-btn" href="${escapeHtml(author.sourceBlogUrl)}" target="_blank" rel="noopener noreferrer">CNBLOGS ARCHIVE ↗</a>
            <a class="ctrl-btn" href="${escapeHtml(b)}rss.xml">RSS FEED</a>
            <span class="fx-telemetry-pill" data-fx-telemetry>RENDERER: INITIALIZING…</span>
          </div>
        </div>
        <div class="colophon-shortcuts">
          <h3>KEYBOARD ERGONOMICS</h3>
          <ul class="shortcut-list">
            <li><span>Archive &amp; 202 Sections</span><span><kbd>⌘K</kbd> / <kbd>/</kbd></span></li>
            <li><span>Paper / Reactor Theme</span><kbd>T</kbd></li>
            <li><span>Cycle FX Mode</span><kbd>O</kbd></li>
            <li><span>Toggle MAKI-9000 HUD</span><kbd>M</kbd></li>
            <li><span>Prev / Next Issue</span><span><kbd>[</kbd> <kbd>]</kbd></span></li>
            <li><span>Home / Top</span><span><kbd>G H</kbd> · <kbd>G T</kbd></span></li>
            <li><span>Close Modal / Exit FX</span><kbd>ESC</kbd></li>
          </ul>
        </div>
      </div>
    </section>
  `;
}
