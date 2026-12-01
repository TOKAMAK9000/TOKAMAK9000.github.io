/**
 * Build verification script for dist/.
 * Validates required pages/assets, 81,934/81,934 CJK fidelity, 48 tables, 9 code blocks,
 * 2 Mermaid SVGs (0 foreignObject), 0 cnblogs hotlinks, 0 broken internal links, and 0 legacy jargon.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import { parseFrontmatter } from './frontmatter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const POSTS_DIR = path.join(ROOT_DIR, 'content', 'posts');
const IMAGES_DIR = path.join(ROOT_DIR, 'content', 'assets', 'images');

const FORBIDDEN_JARGON = [
  'COLOPHON',
  'MAGI-PRESS',
  'OVERDRIVE',
  'MAKI-9000',
  'DOUJINSHI',
  'TOKAMAK // PRESS',
];

const errors = [];
function assert(cond, msg) {
  if (!cond) errors.push(msg);
}

function listFilesRecursive(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function countCjk(text) {
  const m = text.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g);
  return m ? m.length : 0;
}

function extractProseHtml(pageHtml) {
  const marker = '<div class="prose" id="article-prose">';
  const start = pageHtml.indexOf(marker);
  if (start === -1) return null;
  const from = start + marker.length;
  // Locate matching </article> right after prose container
  const articleEnd = pageHtml.indexOf('</article>', from);
  if (articleEnd === -1) return null;
  const slice = pageHtml.slice(from, articleEnd);
  const lastDiv = slice.lastIndexOf('</div>');
  return lastDiv === -1 ? slice : slice.slice(0, lastDiv);
}

function checkRequiredFiles() {
  const required = [
    'index.html',
    'archives/index.html',
    'categories/index.html',
    'tags/index.html',
    'about/index.html',
    '404.html',
    'rss.xml',
    'search-index.json',
    '.nojekyll',
  ];
  for (const rel of required) {
    assert(fs.existsSync(path.join(DIST_DIR, rel)), `Missing required output: dist/${rel}`);
  }

  const srcImages = fs.readdirSync(IMAGES_DIR).filter((f) => !f.startsWith('.'));
  assert(srcImages.length === 6, `Expected 6 local article images, found ${srcImages.length}`);
  for (const img of srcImages) {
    assert(
      fs.existsSync(path.join(DIST_DIR, 'assets', 'images', img)),
      `Missing copied image: dist/assets/images/${img}`
    );
  }
}

function checkPostsFidelity() {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false });
  const postFiles = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md')).sort();
  assert(postFiles.length >= 8, `Expected at least 8 posts, found ${postFiles.length}`);

  let expectedTotalCjk = 0;
  let actualTotalCjk = 0;
  let totalTables = 0;
  let totalCodeBlocks = 0;
  let totalMermaidSvgs = 0;

  for (const file of postFiles) {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { data: fm, body } = parseFrontmatter(raw);
    const slug = String(fm.slug || file.replace(/\.md$/i, '')).trim();
    const outPath = path.join(DIST_DIR, 'posts', slug, 'index.html');
    assert(fs.existsSync(outPath), `Missing built post page: dist/posts/${slug}/index.html`);
    if (!fs.existsSync(outPath)) continue;

    const html = fs.readFileSync(outPath, 'utf8');
    const prose = extractProseHtml(html);
    assert(prose !== null, `Missing #article-prose container in ${slug}`);
    if (prose === null) continue;

    const refHtml = md.render(body);
    const refCjk = countCjk(refHtml.replace(/<[^>]+>/g, ''));
    // Exclude injected UI button labels inside .code-header when verifying article body CJK
    const proseWithoutUi = prose.replace(/<div class="code-header">[\s\S]*?<\/div>/g, '');
    const builtCjk = countCjk(proseWithoutUi.replace(/<[^>]+>/g, ''));

    expectedTotalCjk += refCjk;
    actualTotalCjk += builtCjk;
    assert(
      builtCjk === refCjk,
      `CJK mismatch in ${slug}: built=${builtCjk}, expected=${refCjk}`
    );

    totalTables += (prose.match(/<table\b/g) || []).length;
    totalCodeBlocks += (prose.match(/<div class="code-block">/g) || []).length;
    totalMermaidSvgs += (prose.match(/<svg class="mermaid-svg"/g) || []).length;
  }

  assert(
    expectedTotalCjk === 81934 && actualTotalCjk === 81934,
    `Total CJK fidelity mismatch: built=${actualTotalCjk}, expected=${expectedTotalCjk} (target 81934)`
  );
  assert(totalTables === 48, `Expected 48 tables across posts, found ${totalTables}`);
  assert(totalCodeBlocks === 9, `Expected 9 code blocks across posts, found ${totalCodeBlocks}`);
  assert(totalMermaidSvgs === 2, `Expected 2 Mermaid SVGs across posts, found ${totalMermaidSvgs}`);

  return { actualTotalCjk, expectedTotalCjk, totalTables, totalCodeBlocks, totalMermaidSvgs, postCount: postFiles.length };
}

function checkLinksAndHygiene() {
  const allFiles = listFilesRecursive(DIST_DIR);
  const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
  let checkedInternalRefs = 0;

  for (const filePath of htmlFiles) {
    const relFile = path.relative(DIST_DIR, filePath);
    const dirOfFile = path.dirname(filePath);
    const html = fs.readFileSync(filePath, 'utf8');

    assert(!/<foreignObject\b/i.test(html), `Found <foreignObject> in ${relFile}`);
    assert(!/cnblogs\.com/i.test(html), `Found cnblogs hotlink/reference in ${relFile}`);

    // Validate all internal href & src attributes
    for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(?:https?:|mailto:|tel:|data:|javascript:|#)/i.test(target)) continue;
      const cleanPath = target.split('#')[0].split('?')[0];
      if (!cleanPath) continue;
      checkedInternalRefs += 1;
      const resolved = cleanPath.startsWith('/')
        ? path.join(DIST_DIR, cleanPath.slice(1))
        : path.resolve(dirOfFile, cleanPath);

      const ok =
        (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) ||
        (fs.existsSync(path.join(resolved, 'index.html')) &&
          fs.statSync(path.join(resolved, 'index.html')).isFile());
      assert(ok, `Broken internal reference "${target}" in ${relFile}`);
    }
  }

  // Check zero legacy English jargon across HTML, CSS, JS, JSON, XML
  const textExts = new Set(['.html', '.css', '.js', '.json', '.xml']);
  for (const filePath of allFiles) {
    if (!textExts.has(path.extname(filePath).toLowerCase())) continue;
    const relFile = path.relative(DIST_DIR, filePath);
    const content = fs.readFileSync(filePath, 'utf8');
    const upper = content.toUpperCase();
    for (const term of FORBIDDEN_JARGON) {
      assert(!upper.includes(term), `Forbidden legacy jargon "${term}" found in dist/${relFile}`);
    }
  }

  // Validate search-index.json
  const idxPath = path.join(DIST_DIR, 'search-index.json');
  if (fs.existsSync(idxPath)) {
    const idxRaw = fs.readFileSync(idxPath, 'utf8');
    assert(!/&(?:quot|#39|amp|lt|gt);/.test(idxRaw), 'Undecoded HTML entity found in search-index.json');
    const items = JSON.parse(idxRaw);
    assert(Array.isArray(items) && items.length >= 8, `Expected >=8 items in search-index.json`);
  }

  return { htmlCount: htmlFiles.length, checkedInternalRefs };
}

checkRequiredFiles();
const stats = checkPostsFidelity();
const linkStats = checkLinksAndHygiene();

if (errors.length > 0) {
  console.error(`Verification FAILED with ${errors.length} error(s):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `Verification PASSED: ${stats.postCount} posts, ${stats.actualTotalCjk}/${stats.expectedTotalCjk} CJK chars, ` +
    `${stats.totalTables} tables, ${stats.totalCodeBlocks} code blocks, ${stats.totalMermaidSvgs} Mermaid SVGs (0 foreignObject), ` +
    `${linkStats.htmlCount} HTML pages, ${linkStats.checkedInternalRefs} internal refs checked, 0 cnblogs links, 0 legacy jargon.`
);
