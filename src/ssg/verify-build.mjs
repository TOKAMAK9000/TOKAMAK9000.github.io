/**
 * TOKAMAK // PRESS — Build Output Fidelity & Anti-AI-Slop Verifier
 * Verifies every static artifact in dist/ against content/manifest.json & DESIGN_SPEC.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/manifest.json'), 'utf8'));

let failures = 0;
function check(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    failures++;
  } else {
    console.log(`  [PASS] ${msg}`);
  }
}

function decodeHtmlEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function countCjk(s) {
  const m = s.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g);
  return m ? m.length : 0;
}

console.log('[TOKAMAK // VERIFY] Auditing dist/ output...');

for (const reqFile of ['index.html', '404.html', 'search-index.json', 'rss.xml', '.nojekyll']) {
  check(fs.existsSync(path.join(DIST, reqFile)), `Core file exists: dist/${reqFile}`);
}

const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const hook of [
  'data-theme="paper"',
  'data-fx="cinema"',
  'crossorigin="anonymous"',
  'data-hic-stage="hero"',
  'data-hic-stage="manga-cards"',
  'data-hic-stage="vn-hud"',
  'data-hic-drawable',
  'data-hic-collider',
  'data-fx-deck',
  'data-action="toggle-theme"',
  'data-action="open-search"',
  'data-search-modal',
  'data-lightbox-modal',
  'data-table-modal',
  'data-overdrive-banner'
]) {
  check(indexHtml.includes(hook), `Homepage contract hook present: ${hook}`);
}
check(!indexHtml.includes('<canvas'), 'No static <canvas> wrapping semantic HTML at build time');

let totalTables = 0;
let totalCodes = 0;
let totalMermaids = 0;
let totalImgs = 0;
let totalHeadings = 0;
let totalCjk = 0;

for (const post of manifest.posts) {
  const htmlPath = path.join(DIST, 'posts', post.slug, 'index.html');
  check(fs.existsSync(htmlPath), `Post exists: dist/posts/${post.slug}/index.html`);
  const html = fs.readFileSync(htmlPath, 'utf8');
  const proseMatch = html.match(/<div class="prose-body">([\s\S]*?)<\/div>\s*<nav class="article-nav-footer"/);
  check(Boolean(proseMatch), `Prose body extracted cleanly: ${post.slug}`);
  const prose = proseMatch ? proseMatch[1] : '';

  // Strip tags & mermaid/table toolbars to count exact body CJK chars
  const proseNoChrome = prose
    .replace(/<div class="tech-table-toolbar">[\s\S]*?<\/div>\s*<\/div>/g, '')
    .replace(/<div class="code-frame-bar">[\s\S]*?<\/div>\s*<\/div>/g, '')
    .replace(/<span class="diagram-zoom-chip">[\s\S]*?<\/span>/g, '')
    .replace(/<figcaption class="diagram-caption">[\s\S]*?<\/figcaption>/g, '')
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, '');
  const cjk = countCjk(decodeHtmlEntities(proseNoChrome));
  // For grok-build-04, SVG labels hold CJK inside the 2 mermaid blocks too; include prose text inside <text>
  const svgTexts = [...prose.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((x) => x[1]).join('');
  const cjkWithMermaid = cjk + countCjk(decodeHtmlEntities(svgTexts));
  totalCjk += cjkWithMermaid;

  const tables = (prose.match(/<figure class="tech-table-frame"/g) || []).length;
  const codes = (prose.match(/<figure class="code-frame"/g) || []).length;
  const mermaids = (prose.match(/<figure class="diagram-frame diagram-frame--mermaid"/g) || []).length;
  const imgs = (prose.match(/<img /g) || []).length;
  const headingIds = [...prose.matchAll(/<h[1-6][^>]*\bid="([^"]+)"/g)].map((m) => m[1]);

  totalTables += tables;
  totalCodes += codes;
  totalMermaids += mermaids;
  totalImgs += imgs;
  totalHeadings += headingIds.length;

  check(tables === post.counts.tables, `${post.slug}: tables ${tables}/${post.counts.tables}`);
  check(codes === post.counts.codeBlocks, `${post.slug}: code blocks ${codes}/${post.counts.codeBlocks}`);
  check(mermaids === post.counts.mermaidBlocks, `${post.slug}: mermaid SVGs ${mermaids}/${post.counts.mermaidBlocks}`);
  check(imgs === post.counts.images, `${post.slug}: images ${imgs}/${post.counts.images}`);
  check(headingIds.length === post.headings.length, `${post.slug}: headings ${headingIds.length}/${post.headings.length}`);
  check(!prose.includes('img2024.cnblogs.com'), `${post.slug}: zero external cnblogs image hotlinks`);
  check(html.includes('data-hic-stage="masthead"') && html.includes('data-hic-stage="overdrive"'), `${post.slug}: masthead & overdrive hooks present`);

  if (post.slug === 'grok-build-04-tool-list-and-subagents') {
    check(prose.includes('<ol start="4">'), 'grok-build-04 preserves <ol start="4">');
    check(!prose.includes('<foreignObject'), 'grok-build-04 Mermaid SVGs contain zero <foreignObject>');
  }
  if (post.slug === 'grok-build-02-model-invocation') {
    check(prose.includes('<ol start="6">'), 'grok-build-02 preserves <ol start="6">');
  }
}

check(totalTables === 48, `Total tables across 8 posts: ${totalTables}/48`);
check(totalCodes === 9, `Total Shiki code blocks across 8 posts: ${totalCodes}/9`);
check(totalMermaids === 2, `Total Mermaid SVGs across 8 posts: ${totalMermaids}/2`);
check(totalImgs === 6, `Total local diagrams across 8 posts: ${totalImgs}/6`);
check(totalHeadings === 202, `Total headings across 8 posts: ${totalHeadings}/202`);
check(totalCjk >= 81900, `Total CJK characters preserved in rendered HTML: ${totalCjk} (manifest source: ${manifest.totals.totalCjkChars})`);

// Check local images & anti-AI-slop CSS guardrails
const distImgs = fs.readdirSync(path.join(DIST, 'assets/images'));
check(distImgs.length === 6, `dist/assets/images contains all 6 diagrams (${distImgs.length})`);

const cssDir = path.join(DIST, 'assets/styles');
const allCss = fs.readdirSync(cssDir).map((f) => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('\n').toLowerCase();
for (const banned of ['#0f172a', '#1e293b', '#a855f7', '#06b6d4', 'backdrop-filter']) {
  check(!allCss.includes(banned), `Anti-AI-Slop CSS clean of banned pattern: ${banned}`);
}

const searchIndex = JSON.parse(fs.readFileSync(path.join(DIST, 'search-index.json'), 'utf8'));
const indexedHeadings = searchIndex.posts.reduce((acc, p) => acc + p.headings.length, 0);
check(searchIndex.posts.length === 8 && indexedHeadings === 202, `search-index.json indexes 8 posts & ${indexedHeadings}/202 headings`);
check(!fs.readFileSync(path.join(DIST, 'search-index.json'), 'utf8').includes('&quot;'), 'search-index.json has zero literal &quot; HTML entities');
check(!indexHtml.includes('&amp;quot;'), 'index.html has zero double-escaped &amp;quot; entities');
check(indexHtml.includes('rel="icon" type="image/svg+xml"'), 'Inline SVG favicon present in <head>');

if (failures > 0) {
  console.error(`\n[TOKAMAK // VERIFY] FAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log('\n[TOKAMAK // VERIFY] ALL CHECKS PASSED (0 errors).');
