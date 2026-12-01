/**
 * TOKAMAK // PRESS — 100% Bespoke Static Site Generator
 * Zero third-party blog themes/frameworks. Compiles content/manifest.json +
 * content/posts/*.md into a self-contained, relative-safe, same-origin dist/ bundle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMarkdownCompiler, stripFrontmatter } from './ssg/markdown.mjs';
import { renderLayout } from './templates/layout.mjs';
import { renderHomePage } from './templates/home.mjs';
import { renderPostPage } from './templates/post.mjs';
import { renderNotFoundPage } from './templates/not-found.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT_DIR, 'content');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const SITE_ORIGIN = (process.env.SITE_ORIGIN || 'https://tokamak9000.github.io').replace(/\/+$/, '');
const RAW_BASE_PATH = (process.env.BASE_PATH || '').trim();
const EXPLICIT_BASE = RAW_BASE_PATH
  ? (RAW_BASE_PATH.endsWith('/') ? RAW_BASE_PATH : `${RAW_BASE_PATH}/`)
  : '';

function baseForDepth(depth) {
  if (EXPLICIT_BASE) return EXPLICIT_BASE;
  return depth === 0 ? './' : '../'.repeat(depth);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return 0;
  ensureDir(dest);
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(from, to);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
      count++;
    }
  }
  return count;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeHtmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

function buildRssXml(posts, author) {
  const siteUrl = `${SITE_ORIGIN}${EXPLICIT_BASE || '/'}`;
  const feedUrl = `${siteUrl}rss.xml`;
  const lastBuild = new Date(posts[0]?.publishedUTC || Date.now()).toUTCString();

  const items = posts
    .map((p) => {
      const link = `${siteUrl}posts/${p.slug}/`;
      const pubDate = new Date(p.publishedUTC || p.dateISO).toUTCString();
      const cats = (p.tags || [])
        .map((t) => `      <category>${escapeXml(t)}</category>`)
        .join('\n');
      return `    <item>
      <title>${escapeXml(`[${p.issueCode}] ${p.title}`)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(p.excerpt || p.summary)}</description>
${cats}
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>TOKAMAK // PRESS — ${escapeXml(author.name)}</title>
    <link>${escapeXml(siteUrl)}</link>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
    <description>${escapeXml(author.bio)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

async function build() {
  const t0 = performance.now();
  const manifest = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'manifest.json'), 'utf8'));
  const author = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'author.json'), 'utf8'));

  // Enrich posts with canonical VOL.08 -> VOL.01 issue metadata & decode raw entities
  const totalPosts = manifest.posts.length;
  const posts = manifest.posts.map((p) => {
    const issueNum = totalPosts - (p.order - 1);
    return {
      ...p,
      title: decodeHtmlEntities(p.title),
      excerpt: decodeHtmlEntities(p.excerpt),
      summary: decodeHtmlEntities(p.summary),
      issueNum,
      issueCode: `VOL.${String(issueNum).padStart(2, '0')}`
    };
  });

  const grokSeriesPosts = posts
    .filter((p) => p.series?.id === 'grok-build')
    .sort((a, b) => (a.series?.part || 0) - (b.series?.part || 0));

  // Reset dist/ cleanly
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  const compiler = await createMarkdownCompiler();
  const searchPosts = [];
  const buildMetrics = { tables: 0, codeBlocks: 0, mermaids: 0, figures: 0, headings: 0 };

  try {
    const postBasePrefix = baseForDepth(2); // ../../ unless BASE_PATH is explicitly set

    for (let idx = 0; idx < posts.length; idx++) {
      const post = posts[idx];
      const mdPath = path.join(CONTENT_DIR, post.markdownPath);
      const rawMd = fs.readFileSync(mdPath, 'utf8');
      const bodyMd = stripFrontmatter(rawMd);

      const compiled = compiler.renderPost(bodyMd, post, postBasePrefix);
      buildMetrics.tables += compiled.stats.tables;
      buildMetrics.codeBlocks += compiled.stats.codeBlocks;
      buildMetrics.mermaids += compiled.stats.mermaids;
      buildMetrics.figures += compiled.stats.figures;
      buildMetrics.headings += compiled.headings.length;

      // Determine adjacent prev/next monographs (chronological within Grok Build, issue-ordered otherwise)
      let prevPost = null;
      let nextPost = null;
      if (post.series?.id === 'grok-build') {
        const sIdx = grokSeriesPosts.findIndex((p) => p.slug === post.slug);
        prevPost = sIdx > 0 ? grokSeriesPosts[sIdx - 1] : null;
        nextPost = sIdx < grokSeriesPosts.length - 1 ? grokSeriesPosts[sIdx + 1] : posts[idx - 1] || null;
      } else {
        prevPost = posts[idx + 1] || null; // older issue
        nextPost = posts[idx - 1] || null; // newer issue
      }

      const pageBody = renderPostPage({
        post,
        renderedHtml: compiled.html,
        headings: compiled.headings,
        prevPost,
        nextPost,
        grokSeriesPosts,
        basePrefix: postBasePrefix
      });

      const fullHtml = renderLayout({
        title: `${post.issueCode} · ${post.title}`,
        description: post.summary || post.excerpt,
        basePrefix: postBasePrefix,
        pageType: 'post',
        postSlug: post.slug,
        issueCode: post.issueCode,
        readingMinutes: post.readingTimeMinutes,
        bodyHtml: pageBody,
        author
      });

      const outDir = path.join(DIST_DIR, 'posts', post.slug);
      ensureDir(outDir);
      fs.writeFileSync(path.join(outDir, 'index.html'), fullHtml, 'utf8');

      searchPosts.push({
        id: post.id,
        order: post.order,
        issueCode: post.issueCode,
        slug: post.slug,
        url: `posts/${post.slug}/`,
        title: post.title,
        date: post.date,
        dateOnly: post.dateOnly,
        excerpt: post.excerpt,
        summary: post.summary,
        tags: post.tags,
        series: post.series,
        charCount: post.charCount,
        readingTimeMinutes: post.readingTimeMinutes,
        counts: post.counts,
        headings: compiled.headings
      });
    }

    // Homepage (dist/index.html)
    const rootBase = baseForDepth(0);
    const homeHtml = renderLayout({
      title: 'Agent Harness 解析手记',
      description: author.bio,
      basePrefix: rootBase,
      pageType: 'home',
      bodyHtml: renderHomePage({ posts, totals: manifest.totals, author, basePrefix: rootBase }),
      author
    });
    fs.writeFileSync(path.join(DIST_DIR, 'index.html'), homeHtml, 'utf8');

    // 404 Page (dist/404.html)
    const notFoundHtml = renderLayout({
      title: '404 SIGNAL LOST',
      description: 'Requested monograph dossier could not be found.',
      basePrefix: rootBase,
      pageType: '404',
      bodyHtml: renderNotFoundPage({ basePrefix: rootBase }),
      author
    });
    fs.writeFileSync(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf8');

    // Search index, RSS feed, .nojekyll
    fs.writeFileSync(
      path.join(DIST_DIR, 'search-index.json'),
      JSON.stringify({ generatedAt: new Date().toISOString(), totals: manifest.totals, posts: searchPosts }, null, 2),
      'utf8'
    );
    fs.writeFileSync(path.join(DIST_DIR, 'rss.xml'), buildRssXml(posts, author), 'utf8');
    fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

    // Copy local static assets (images, art, styles, js)
    const imgCount = copyDirRecursive(path.join(CONTENT_DIR, 'assets', 'images'), path.join(DIST_DIR, 'assets', 'images'));
    const artCount = copyDirRecursive(path.join(SRC_DIR, 'assets', 'art'), path.join(DIST_DIR, 'assets', 'art'));
    const cssCount = copyDirRecursive(path.join(SRC_DIR, 'styles'), path.join(DIST_DIR, 'assets', 'styles'));
    const jsCount = copyDirRecursive(path.join(SRC_DIR, 'js'), path.join(DIST_DIR, 'assets', 'js'));

    const elapsed = (performance.now() - t0).toFixed(0);
    console.log(`[TOKAMAK // BUILD] Completed in ${elapsed}ms (BASE_PATH=${EXPLICIT_BASE || 'relative'})`);
    console.log(`  Routes   : index.html, 404.html, ${posts.length} posts, search-index.json, rss.xml, .nojekyll`);
    console.log(`  Content  : ${buildMetrics.headings} headings, ${buildMetrics.tables} tables, ${buildMetrics.codeBlocks} code blocks, ${buildMetrics.mermaids} Mermaid SVGs, ${buildMetrics.figures} diagram figs`);
    console.log(`  Assets   : ${imgCount} diagrams, ${artCount} bespoke art, ${cssCount} stylesheets, ${jsCount} JS modules`);
  } finally {
    compiler.dispose();
  }
}

build().catch((err) => {
  console.error('[TOKAMAK // BUILD] FATAL:', err);
  process.exit(1);
});
