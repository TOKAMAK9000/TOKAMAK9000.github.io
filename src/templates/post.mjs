/**
 * TOKAMAK // PRESS — Monograph Article Page Template
 * Masthead (Set-Piece #4), 3-Zone Desktop Reading Layout, Sacred 760px Prose Sheet
 * (Set-Piece #6 OVERDRIVE target), Right Sticky TOC & Typography Controls,
 * 4-Part Grok Build Series Navigator, Prev/Next Cards, Mobile Outline Drawer.
 */
import { escapeHtml } from '../ssg/markdown.mjs';

function formatMastheadLead(post) {
  let raw = String(post.excerpt || post.summary || '').replace(/\s+/g, ' ').trim();
  // Strip redundant leading duplicate title or attribution boilerplate if present
  raw = raw
    .replace(/^Grok Build 是如何工作的（[一二三四]）[：:][^。\s]+\s*/u, '')
    .replace(/^Grok Bot 0\.18 技术架构解析[：:][^。\s]+\s*/u, '')
    .replace(/^copiloted by [^。.\s]+[.\s]*/i, '')
    .trim();
  const maxLen = 124;
  if (raw.length <= maxLen) return raw;
  const slice = raw.slice(0, maxLen);
  const stopIdx = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('；'), slice.lastIndexOf('！'));
  if (stopIdx >= 55) return slice.slice(0, stopIdx + 1);
  return `${slice.replace(/[，、：\s]+$/, '')}…`;
}

function renderTocItems(headings) {
  const tocHeadings = headings.filter((h) => h.level >= 2 && h.level <= 4);
  if (!tocHeadings.length) {
    return `<li class="toc-item"><a href="#article-top">正文开始</a></li>`;
  }
  return tocHeadings
    .map(
      (h) =>
        `<li class="toc-item toc-item--l${h.level}"><a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`
    )
    .join('\n');
}

function renderSeriesNavigator(post, grokSeriesPosts, basePrefix) {
  if (!post.series || post.series.id !== 'grok-build') return '';
  const items = grokSeriesPosts
    .map((p) => {
      const partRoman = ['I', 'II', 'III', 'IV'][(p.series?.part || 1) - 1] || String(p.series?.part);
      const isCur = p.slug === post.slug;
      const label = `<span class="stamp ${isCur ? 'stamp--vermilion' : ''}">ACT ${partRoman}</span><span>${escapeHtml(p.title)}</span>`;
      if (isCur) {
        return `<li><div class="is-current" aria-current="page">${label}</div></li>`;
      }
      const dir = (p.series?.part || 0) < (post.series?.part || 0) ? 'backward' : 'forward';
      return `<li><a href="${escapeHtml(basePrefix)}posts/${escapeHtml(p.slug)}/" data-nav data-nav-dir="${dir}">${label}</a></li>`;
    })
    .join('\n');

  return `
    <details class="series-dossier" open>
      <summary>
        <span>GROK BUILD CHRONICLE // PART ${post.series.part} OF ${post.series.total}</span>
        <span class="stamp stamp--amber">SERIES DOSSIER ▾</span>
      </summary>
      <ol class="series-steps">
${items}
      </ol>
    </details>`;
}

export function renderPostPage({
  post,
  renderedHtml,
  headings,
  prevPost,
  nextPost,
  grokSeriesPosts,
  basePrefix
}) {
  const b = basePrefix;
  const tocHtml = renderTocItems(headings);
  const seriesHtml = renderSeriesNavigator(post, grokSeriesPosts, b);
  const charsK = `${(post.charCount / 1000).toFixed(1)}K`;

  const tagsHtml = (post.tags || [])
    .map((t) => `<span class="stamp">${escapeHtml(t)}</span>`)
    .join('');

  const seriesStamp = post.series
    ? `<span class="stamp stamp--amber">GROK BUILD // ACT ${['I', 'II', 'III', 'IV'][post.series.part - 1]}</span>`
    : post.issueNum === 6
      ? `<span class="stamp stamp--indigo">MAGNUM OPUS // 48.1K</span>`
      : `<span class="stamp">MONOGRAPH</span>`;

  const prevCardHtml = prevPost
    ? `<a class="nav-monograph-card" href="${escapeHtml(b)}posts/${escapeHtml(prevPost.slug)}/" data-nav data-nav-dir="backward" rel="prev">
        <span class="nav-monograph-dir">◂ PREV // ${escapeHtml(prevPost.issueCode)}</span>
        <span class="nav-monograph-title">${escapeHtml(prevPost.title)}</span>
      </a>`
    : `<a class="nav-monograph-card" href="${escapeHtml(b)}" data-nav data-nav-dir="backward">
        <span class="nav-monograph-dir">◂ ARCHIVE INDEX</span>
        <span class="nav-monograph-title">返回全部 8 篇技术专刊目录</span>
      </a>`;

  const nextCardHtml = nextPost
    ? `<a class="nav-monograph-card" href="${escapeHtml(b)}posts/${escapeHtml(nextPost.slug)}/" data-nav data-nav-dir="forward" rel="next">
        <span class="nav-monograph-dir">NEXT // ${escapeHtml(nextPost.issueCode)} ▸</span>
        <span class="nav-monograph-title">${escapeHtml(nextPost.title)}</span>
      </a>`
    : `<a class="nav-monograph-card" href="${escapeHtml(b)}#chronicle" data-nav data-nav-dir="backward">
        <span class="nav-monograph-dir">CHRONICLE // INDEX ▸</span>
        <span class="nav-monograph-title">浏览 Grok Build 四卷编年史与全站目录</span>
      </a>`;

  return `
    <header class="article-masthead drafting-surface" id="article-top" data-hic-stage="masthead" data-issue-code="${escapeHtml(post.issueCode)}">
      <div class="masthead-drawable" data-hic-drawable>
        <div class="masthead-top-rule">
          <a class="masthead-back" href="${escapeHtml(b)}" data-nav data-nav-dir="backward">◂ ARCHIVE // INDEX</a>
          <div class="masthead-serials">
            <span class="stamp stamp--vermilion">${escapeHtml(post.issueCode)}</span>
            ${seriesStamp}
            <span class="stamp tabular">${charsK} CHARS</span>
            ${post.counts.tables > 0 ? `<span class="stamp tabular">${post.counts.tables} TABLES</span>` : ''}
            ${post.counts.mermaidBlocks > 0 ? `<span class="stamp stamp--amber tabular">${post.counts.mermaidBlocks} MERMAID</span>` : ''}
            ${post.counts.images > 0 ? `<span class="stamp tabular">${post.counts.images} DIAGRAMS</span>` : ''}
          </div>
        </div>
        <h1 class="article-title">${escapeHtml(post.title)}</h1>
        <p class="article-summary-lead">${escapeHtml(formatMastheadLead(post))}</p>
        <div class="masthead-meta-bar">
          <span class="masthead-meta-item">AUTHOR <strong>${escapeHtml(post.author)}</strong></span>
          <span class="masthead-meta-item">DATE <time datetime="${escapeHtml(post.dateISO)}"><strong>${escapeHtml(post.date)}</strong></time></span>
          <span class="masthead-meta-item">EST. <strong>~${post.readingTimeMinutes} MIN</strong></span>
          <span class="masthead-meta-item">SECTIONS <strong>${headings.length}</strong></span>
          <div class="masthead-tags">${tagsHtml}</div>
        </div>
      </div>
    </header>

    <div class="article-layout">
      <aside class="article-spine-rail" aria-label="Issue spine and reading progress">
        <span class="vertical-rail">托卡马克手记・${escapeHtml(post.issueCode)}・${escapeHtml(post.dateOnly)}</span>
        <div class="plasma-gauge" aria-hidden="true">
          <div class="plasma-gauge-fill"></div>
        </div>
        <span class="plasma-gauge-pct tabular" data-reading-percent>0%</span>
      </aside>

      <article class="article-sheet" data-hic-stage="overdrive">
        <div class="article-drawable" data-hic-drawable>
          ${seriesHtml}
          <div class="prose-body">
${renderedHtml}
          </div>
          <nav class="article-nav-footer" aria-label="Adjacent monographs">
            ${prevCardHtml}
            ${nextCardHtml}
          </nav>
          <div class="article-source-colophon">
            <span>SOURCE ARCHIVE: <a href="${escapeHtml(post.sourceUrl)}" target="_blank" rel="noopener noreferrer">cnblogs.com/tokamak9000/p/${escapeHtml(post.id)} ↗</a></span>
            <span class="tabular">${post.cjkCharCount.toLocaleString('en-US')} CJK CHARS · ${post.counts.tables} TABLES · ${headings.length} HEADINGS</span>
          </div>
        </div>
      </article>

      <aside class="article-toc-rail" aria-label="Article outline and reading controls">
        <div class="reader-tools-card" aria-label="Typography and table controls">
          <div class="reader-tools-row">
            <span>PROSE SIZE</span>
            <div class="reader-tools-btns">
              <button type="button" class="frame-btn" data-action="font-dec" aria-label="Decrease font size">A-</button>
              <button type="button" class="frame-btn tabular" data-action="font-reset" data-prose-size-readout title="Reset to 17px">17px</button>
              <button type="button" class="frame-btn" data-action="font-inc" aria-label="Increase font size">A+</button>
            </div>
          </div>
          <div class="reader-tools-row">
            <span>TABLE LANE</span>
            <button type="button" class="frame-btn" data-action="toggle-wide" aria-pressed="false">WIDE TABLE MODE</button>
          </div>
        </div>

        <div class="toc-card" data-toc>
          <div class="toc-header">
            <span>§ OUTLINE (${headings.length})</span>
            <span class="toc-progress tabular" data-reading-progress>0% · ~${post.readingTimeMinutes} MIN LEFT</span>
          </div>
          <nav class="toc-scroll" aria-label="Table of contents">
            <ul class="toc-list">
${tocHtml}
            </ul>
          </nav>
        </div>
      </aside>
    </div>

    <button type="button" class="mobile-outline-trigger" data-action="toggle-outline" aria-expanded="false">§ OUTLINE (${headings.length})</button>

    <div class="mobile-outline-drawer" data-outline-drawer hidden>
      <div class="mobile-outline-panel" role="dialog" aria-modal="true" aria-label="Mobile table of contents">
        <div class="toc-header">
          <span>§ OUTLINE // ${escapeHtml(post.issueCode)}</span>
          <button type="button" class="frame-btn" data-action="close-outline">× CLOSE</button>
        </div>
        <nav class="toc-scroll" aria-label="Mobile table of contents">
          <ul class="toc-list">
${tocHtml}
          </ul>
        </nav>
      </div>
    </div>
  `;
}
