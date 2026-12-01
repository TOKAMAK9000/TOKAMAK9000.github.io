/**
 * Markdown -> HTML renderer using markdown-it, Shiki (github-dark-default),
 * build-time Mermaid SVG, responsive table wrappers, and zoomable image figures.
 */
import MarkdownIt from 'markdown-it';
import { createHighlighter } from 'shiki';
import { renderMermaidSvg } from './mermaid-svg.mjs';

const SHIKI_LANGS = [
  'sql',
  'python',
  'javascript',
  'typescript',
  'json',
  'bash',
  'shell',
  'yaml',
  'html',
  'css',
  'markdown',
  'go',
  'rust',
  'c',
  'cpp',
  'xml',
  'diff',
];

const LANG_ALIASES = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  py: 'python',
  sh: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  'c++': 'cpp',
};

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyHeading(text, usedIds) {
  const base =
    String(text)
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section';

  let id = base;
  let counter = 2;
  while (usedIds.has(id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }
  usedIds.add(id);
  return id;
}

function rewriteAssetSrc(src, root) {
  if (!src) return src;
  if (/^(?:https?:|data:|mailto:|#|\/)/i.test(src)) return src;
  if (src.startsWith('../assets/images/')) {
    return `${root}assets/images/${src.slice('../assets/images/'.length)}`;
  }
  if (src.startsWith('./assets/images/')) {
    return `${root}assets/images/${src.slice('./assets/images/'.length)}`;
  }
  if (src.startsWith('assets/images/')) {
    return `${root}${src}`;
  }
  if (src.startsWith('../media/')) {
    return `${root}media/${src.slice('../media/'.length)}`;
  }
  if (src.startsWith('./media/')) {
    return `${root}media/${src.slice('./media/'.length)}`;
  }
  if (src.startsWith('media/')) {
    return `${root}${src}`;
  }
  return src;
}

export async function createMarkdownRenderer() {
  const highlighter = await createHighlighter({
    themes: ['github-dark-default'],
    langs: SHIKI_LANGS,
  });
  const loadedLangs = new Set(SHIKI_LANGS);

  function renderCodeBlock(rawCode, rawLang) {
    const cleanCode = rawCode.replace(/\n$/, '');
    const info = (rawLang || '').trim().split(/\s+/)[0].toLowerCase();
    const mapped = LANG_ALIASES[info] || info;
    const displayLang = (info || 'text').toUpperCase();

    let codeHtml;
    if (mapped && loadedLangs.has(mapped)) {
      codeHtml = highlighter.codeToHtml(cleanCode, {
        lang: mapped,
        theme: 'github-dark-default',
      });
    } else {
      codeHtml = `<pre class="shiki github-dark-default"><code>${escapeHtml(cleanCode)}</code></pre>`;
    }

    return `<div class="code-block"><div class="code-header"><span class="code-lang">${escapeHtml(displayLang)}</span><button type="button" class="code-copy-btn">复制</button></div>${codeHtml}</div>\n`;
  }

  return {
    render(markdownBody, options = {}) {
      const root = options.root ?? '../../';
      const usedIds = new Set();
      const toc = [];
      const allHeadings = [];
      let mermaidIndex = 0;

      const md = new MarkdownIt({
        html: true,
        linkify: true,
        typographer: false,
      });

      md.core.ruler.after('inline', 'extract_headings_and_rewrite_media', (state) => {
        const tokens = state.tokens;
        for (let i = 0; i < tokens.length; i += 1) {
          const tok = tokens[i];
          if (tok.type === 'heading_open') {
            const level = Number(tok.tag.slice(1));
            const inlineTok = tokens[i + 1];
            const plainText = inlineTok
              ? inlineTok.children
                  .filter((c) => c.type === 'text' || c.type === 'code_inline')
                  .map((c) => c.content)
                  .join('')
                  .trim() || inlineTok.content.trim()
              : '';
            const id = slugifyHeading(plainText, usedIds);
            tok.attrSet('id', id);
            if (plainText) {
              allHeadings.push({ level, id, text: plainText });
              if (level === 2 || level === 3) {
                toc.push({ level, id, text: plainText });
              }
            }
          }

          if (tok.type === 'inline' && tok.children) {
            for (const child of tok.children) {
              if (child.type === 'image') {
                const src = child.attrGet('src');
                if (src) child.attrSet('src', rewriteAssetSrc(src, root));
              }
            }
          }
        }
      });

      const defaultTableOpen =
        md.renderer.rules.table_open || ((tokens, idx, opts, env, self) => self.renderToken(tokens, idx, opts));
      const defaultTableClose =
        md.renderer.rules.table_close || ((tokens, idx, opts, env, self) => self.renderToken(tokens, idx, opts));

      md.renderer.rules.table_open = (tokens, idx, opts, env, self) =>
        `<div class="table-scroll">${defaultTableOpen(tokens, idx, opts, env, self)}`;
      md.renderer.rules.table_close = (tokens, idx, opts, env, self) =>
        `${defaultTableClose(tokens, idx, opts, env, self)}</div>`;

      md.renderer.rules.fence = (tokens, idx) => {
        const token = tokens[idx];
        const info = (token.info || '').trim();
        const lang = info.split(/\s+/)[0].toLowerCase();
        if (lang === 'mermaid') {
          mermaidIndex += 1;
          const svg = renderMermaidSvg(token.content, mermaidIndex);
          return `<figure class="media-figure mermaid-figure" data-zoomable>${svg}</figure>\n`;
        }
        return renderCodeBlock(token.content, info);
      };

      md.renderer.rules.code_block = (tokens, idx) => renderCodeBlock(tokens[idx].content, 'text');

      // Unwrap standalone image paragraphs into clean <figure class="media-figure" data-zoomable>
      const defaultParagraphOpen =
        md.renderer.rules.paragraph_open || ((tokens, idx, opts, env, self) => self.renderToken(tokens, idx, opts));
      const defaultParagraphClose =
        md.renderer.rules.paragraph_close || ((tokens, idx, opts, env, self) => self.renderToken(tokens, idx, opts));

      const isStandaloneImagePara = (tokens, openIdx) => {
        const inlineTok = tokens[openIdx + 1];
        const closeTok = tokens[openIdx + 2];
        if (!inlineTok || inlineTok.type !== 'inline' || !closeTok || closeTok.type !== 'paragraph_close') {
          return false;
        }
        const meaningful = (inlineTok.children || []).filter(
          (c) => !(c.type === 'text' && !c.content.trim())
        );
        return meaningful.length === 1 && meaningful[0].type === 'image';
      };

      md.renderer.rules.paragraph_open = (tokens, idx, opts, env, self) => {
        if (isStandaloneImagePara(tokens, idx)) return '';
        return defaultParagraphOpen(tokens, idx, opts, env, self);
      };
      md.renderer.rules.paragraph_close = (tokens, idx, opts, env, self) => {
        if (idx >= 2 && tokens[idx - 2].type === 'paragraph_open' && isStandaloneImagePara(tokens, idx - 2)) {
          return '';
        }
        return defaultParagraphClose(tokens, idx, opts, env, self);
      };

      md.renderer.rules.image = (tokens, idx, opts, env, self) => {
        const tok = tokens[idx];
        const src = tok.attrGet('src') || '';
        const alt = self.renderInlineAsText(tok.children || [], opts, env);
        const imgTag = `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`;
        const meaningful = tokens.filter((c) => !(c.type === 'text' && !c.content.trim()));
        if (meaningful.length === 1 && meaningful[0] === tok) {
          return `<figure class="media-figure" data-zoomable>${imgTag}</figure>\n`;
        }
        return imgTag;
      };

      const html = md.render(markdownBody);
      return { html, toc, allHeadings };
    },
    dispose() {
      highlighter.dispose();
    },
  };
}
