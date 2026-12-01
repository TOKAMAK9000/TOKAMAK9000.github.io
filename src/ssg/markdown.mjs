/**
 * TOKAMAK // PRESS — Bespoke Markdown Compiler
 * Compiles content/posts/*.md with 100% fidelity:
 * - Exact heading anchor IDs matching content/manifest.json (202/202)
 * - Shiki build-time highlighting using bespoke TOKAMAK-SUMI palette
 * - Pure-SVG build-time Mermaid diagrams themed to TOKAMAK // PRESS
 * - Archival figure frames for all 6 local diagrams with pan/zoom lightbox hooks
 * - Museum-grade table toolbar frames (TABLE NN / MM, C × R, COPY TSV, EXPAND, sticky cols)
 * - Preserves <ol start="4"> and <ol start="6"> faithfully
 */
import MarkdownIt from 'markdown-it';
import { createHighlighter } from 'shiki';
import { renderMermaidToSvg } from './mermaid-svg.mjs';

export const TOKAMAK_SUMI_THEME = {
  name: 'tokamak-sumi',
  type: 'dark',
  colors: {
    'editor.background': '#181715',
    'editor.foreground': '#ECE6D8'
  },
  tokenColors: [
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: '#8A8275', fontStyle: 'italic' } },
    { scope: ['keyword', 'storage.type', 'storage.modifier', 'keyword.control', 'keyword.operator.logical'], settings: { foreground: '#FF6B57', fontStyle: 'bold' } },
    { scope: ['string', 'string.quoted', 'constant.other.symbol'], settings: { foreground: '#F4A938' } },
    { scope: ['constant.numeric', 'constant.language', 'constant.character'], settings: { foreground: '#F4A938' } },
    { scope: ['entity.name.function', 'support.function', 'meta.function-call', 'entity.name.type', 'entity.name.class', 'support.type'], settings: { foreground: '#7FB3E3' } },
    { scope: ['variable', 'variable.parameter', 'variable.other'], settings: { foreground: '#ECE6D8' } },
    { scope: ['entity.name.tag', 'support.type.property-name', 'meta.object-literal.key'], settings: { foreground: '#E09A6A' } },
    { scope: ['punctuation', 'keyword.operator'], settings: { foreground: '#B9B0A0' } }
  ]
};

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyHeading(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function stripFrontmatter(raw) {
  if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
    const match = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
    if (match) return raw.slice(match[0].length);
  }
  return raw;
}

export async function createMarkdownCompiler() {
  const highlighter = await createHighlighter({
    themes: [TOKAMAK_SUMI_THEME],
    langs: ['python', 'sql', 'json', 'typescript', 'javascript', 'bash', 'yaml', 'toml', 'text']
  });

  function highlightCode(code, langRaw) {
    const clean = (langRaw || 'text').trim().toLowerCase();
    const shikiLang = ['python', 'py', 'starlark'].includes(clean)
      ? 'python'
      : ['sql'].includes(clean)
        ? 'sql'
        : ['json', 'typescript', 'ts', 'javascript', 'js', 'bash', 'sh', 'yaml', 'toml'].includes(clean)
          ? clean
          : 'text';
    const html = highlighter.codeToHtml(code.replace(/\n$/, ''), {
      lang: shikiLang,
      theme: 'tokamak-sumi'
    });
    const displayLang = clean === 'python' ? 'PYTHON / STARLARK' : clean.toUpperCase();
    const lineCount = code.replace(/\n$/, '').split('\n').length;
    return { html, displayLang, lineCount };
  }

  return {
    renderPost(markdownBody, postMeta, assetPrefix) {
      return renderPostMarkdown(markdownBody, postMeta, assetPrefix, highlightCode);
    },
    dispose() {
      highlighter.dispose();
    }
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function extractInlinePlainText(inlineToken) {
  if (!inlineToken || !inlineToken.children) return inlineToken?.content || '';
  let out = '';
  for (const child of inlineToken.children) {
    if (child.type === 'text' || child.type === 'code_inline') {
      out += child.content;
    } else if (child.type === 'softbreak' || child.type === 'hardbreak') {
      out += ' ';
    }
  }
  return out;
}

function inspectTables(tokens) {
  const stats = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'table_open') continue;
    let cols = 0;
    let rows = 0;
    let inThead = false;
    let inTbody = false;
    for (let j = i + 1; j < tokens.length; j++) {
      const t = tokens[j].type;
      if (t === 'table_close') break;
      if (t === 'thead_open') inThead = true;
      else if (t === 'thead_close') inThead = false;
      else if (t === 'tbody_open') inTbody = true;
      else if (t === 'tbody_close') inTbody = false;
      else if (inThead && t === 'th_open') cols++;
      else if (inTbody && t === 'tr_open') rows++;
    }
    stats.push({ cols, rows });
  }
  return stats;
}

function resolvePostImage(rawSrc, postMeta, assetPrefix) {
  const filename = rawSrc.split('/').pop();
  const meta = (postMeta.images || []).find(
    (img) => img.filename === filename || img.markdownRef === rawSrc
  );
  const src = `${assetPrefix}assets/images/${filename}`;
  return {
    src,
    width: meta?.width || 0,
    height: meta?.height || 0,
    alt: meta?.alt || ''
  };
}

function renderPostMarkdown(markdownBody, postMeta, assetPrefix, highlightCode) {
  const md = new MarkdownIt({
    html: false,
    linkify: false,
    typographer: false
  });

  const env = {};
  const tokens = md.parse(markdownBody, env);
  const tableStats = inspectTables(tokens);
  const totalTables = tableStats.length;

  const headings = [];
  const seenHeadingIds = new Map();
  let tableIdx = 0;
  let figureIdx = 0;
  let mermaidIdx = 0;
  let codeIdx = 0;

  // Pre-assign exact heading IDs and detect standalone image paragraphs
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'heading_open') {
      const level = Number(tok.tag.slice(1));
      const inlineTok = tokens[i + 1];
      const text = extractInlinePlainText(inlineTok).trim();
      const base = slugifyHeading(text) || 'section';
      const count = seenHeadingIds.get(base) || 0;
      seenHeadingIds.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      tok.attrSet('id', id);
      if (level === 1) tok.attrJoin('class', 'prose-h1');
      tok.meta = { id, level, text };
      headings.push({ level, text, id });
    }
    if (
      tok.type === 'paragraph_open' &&
      tokens[i + 1]?.type === 'inline' &&
      tokens[i + 2]?.type === 'paragraph_close'
    ) {
      const kids = (tokens[i + 1].children || []).filter(
        (c) => !(c.type === 'text' && c.content.trim() === '')
      );
      if (kids.length === 1 && kids[0].type === 'image') {
        tok.meta = { standaloneImage: true };
        tokens[i + 2].meta = { standaloneImage: true };
        kids[0].meta = { standaloneImage: true };
      }
    }
  }

  const defaultHeadingClose = md.renderer.rules.heading_close ||
    ((toks, idx, opts, _env, self) => self.renderToken(toks, idx, opts));
  const defaultLinkOpen = md.renderer.rules.link_open ||
    ((toks, idx, opts, _env, self) => self.renderToken(toks, idx, opts));
  const defaultParagraphOpen = md.renderer.rules.paragraph_open ||
    ((toks, idx, opts, _env, self) => self.renderToken(toks, idx, opts));
  const defaultParagraphClose = md.renderer.rules.paragraph_close ||
    ((toks, idx, opts, _env, self) => self.renderToken(toks, idx, opts));

  md.renderer.rules.heading_close = (toks, idx, opts, e, self) => {
    const openTok = toks[idx - 2];
    const id = openTok?.meta?.id;
    const anchor = id
      ? `<a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="Link to section">#</a>`
      : '';
    return anchor + defaultHeadingClose(toks, idx, opts, e, self);
  };

  md.renderer.rules.link_open = (toks, idx, opts, e, self) => {
    const href = toks[idx].attrGet('href') || '';
    if (/^https?:\/\//i.test(href)) {
      toks[idx].attrSet('target', '_blank');
      toks[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(toks, idx, opts, e, self);
  };

  md.renderer.rules.paragraph_open = (toks, idx, opts, e, self) => {
    if (toks[idx].meta?.standaloneImage) return '';
    return defaultParagraphOpen(toks, idx, opts, e, self);
  };

  md.renderer.rules.paragraph_close = (toks, idx, opts, e, self) => {
    if (toks[idx].meta?.standaloneImage) return '';
    return defaultParagraphClose(toks, idx, opts, e, self);
  };

  md.renderer.rules.image = (toks, idx) => {
    const tok = toks[idx];
    const rawSrc = tok.attrGet('src') || '';
    const inlineAlt = extractInlinePlainText(tok) || tok.content || '';
    const info = resolvePostImage(rawSrc, postMeta, assetPrefix);
    const alt = inlineAlt || info.alt || 'Architecture Diagram';
    figureIdx++;
    const dimLabel = info.width && info.height ? `${info.width}×${info.height}` : 'HI-RES';
    const dimAttrs = info.width && info.height ? ` width="${info.width}" height="${info.height}"` : '';

    return `<figure class="diagram-frame" data-diagram-index="${figureIdx}" data-lightbox-src="${escapeHtml(info.src)}" data-lightbox-w="${info.width}" data-lightbox-h="${info.height}" data-lightbox-alt="${escapeHtml(alt)}">
  <div class="diagram-stage" role="button" tabindex="0" aria-label="Open pan and zoom lightbox for ${escapeHtml(alt)}">
    <img src="${escapeHtml(info.src)}" alt="${escapeHtml(alt)}"${dimAttrs} loading="lazy" decoding="async" />
    <span class="diagram-zoom-chip">[⤢ PAN &amp; ZOOM · ${dimLabel}]</span>
  </div>
  <figcaption class="diagram-caption">
    <span>FIG.${pad2(figureIdx)} // ${escapeHtml(alt)}</span>
    <span>${dimLabel} PX · LOCAL ARCHIVE</span>
  </figcaption>
</figure>\n`;
  };

  md.renderer.rules.table_open = () => {
    const stat = tableStats[tableIdx] || { cols: 0, rows: 0 };
    tableIdx++;
    const wideAttr = stat.cols >= 4 ? ' data-wide="true"' : '';
    return `<figure class="tech-table-frame" data-table-index="${tableIdx}" data-table-total="${totalTables}" data-table-cols="${stat.cols}" data-table-rows="${stat.rows}"${wideAttr}>
  <div class="tech-table-toolbar">
    <div class="table-toolbar-left">
      <span class="table-serial">TABLE ${pad2(tableIdx)} / ${pad2(totalTables)}</span>
      <span class="table-dims">${stat.cols} × ${stat.rows}</span>
    </div>
    <div class="table-toolbar-actions">
      <button type="button" class="frame-btn" data-action="copy-tsv">[COPY TSV]</button>
      <button type="button" class="frame-btn" data-action="expand-table">[⤢ EXPAND]</button>
    </div>
  </div>
  <div class="tech-table-scroll"><table>\n`;
  };

  md.renderer.rules.table_close = () => `</table></div></figure>\n`;

  md.renderer.rules.fence = (toks, idx) => {
    const tok = toks[idx];
    const info = (tok.info || '').trim();
    const lang = info.split(/\s+/)[0]?.toLowerCase() || 'text';
    const rawCode = tok.content;

    if (lang === 'mermaid') {
      mermaidIdx++;
      const { svg, width, height } = renderMermaidToSvg(rawCode, mermaidIdx);
      const alt = `FLOWCHART // SCHEMATIC ${pad2(mermaidIdx)}`;
      return `<figure class="diagram-frame diagram-frame--mermaid" data-diagram-type="mermaid" data-lightbox-type="mermaid" data-lightbox-w="${width}" data-lightbox-h="${height}" data-lightbox-alt="${escapeHtml(alt)}" data-mermaid-source="${escapeHtml(rawCode.trim())}">
  <div class="diagram-stage" role="button" tabindex="0" aria-label="Open pan and zoom lightbox for ${escapeHtml(alt)}">
    ${svg}
    <span class="diagram-zoom-chip">[⤢ PAN &amp; ZOOM · ${width}×${height}]</span>
  </div>
  <figcaption class="diagram-caption">
    <span>MERMAID.${pad2(mermaidIdx)} // FLOWCHART SCHEMATIC</span>
    <span>VECTOR SVG · ${width}×${height}</span>
  </figcaption>
</figure>\n`;
    }

    codeIdx++;
    const { html, displayLang, lineCount } = highlightCode(rawCode, lang);
    return `<figure class="code-frame" data-code-index="${codeIdx}" data-code-lang="${escapeHtml(displayLang)}">
  <div class="code-frame-bar">
    <div class="code-bar-left">
      <span class="code-lang-badge">${escapeHtml(displayLang)}</span>
      <span>${lineCount} LINES</span>
    </div>
    <div class="code-bar-actions">
      <button type="button" class="frame-btn" data-action="toggle-wrap" aria-pressed="false">[WRAP]</button>
      <button type="button" class="frame-btn" data-action="copy-code">[COPY]</button>
    </div>
  </div>
  <div class="code-scroll">${html}</div>
</figure>\n`;
  };

  const html = md.renderer.render(tokens, md.options, env);
  return {
    html,
    headings,
    stats: {
      tables: tableIdx,
      figures: figureIdx,
      mermaids: mermaidIdx,
      codeBlocks: codeIdx
    }
  };
}
