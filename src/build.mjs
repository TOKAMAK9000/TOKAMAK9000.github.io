/**
 * Static site generator entry point for tokamak9000's personal blog.
 * Reads site.config.json, content/posts/*.md, content/about.md, content/media/, and content/assets/images/,
 * and emits a clean self-contained static site into dist/.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseFrontmatter,
  decodeHtmlEntities,
  countWords,
  cleanExcerpt,
} from './ssg/frontmatter.mjs';
import { createMarkdownRenderer } from './ssg/markdown.mjs';
import { renderHomePage } from './templates/home.mjs';
import { renderPostPage } from './templates/post.mjs';
import { renderArchivesPage } from './templates/archives.mjs';
import { renderTaxonomyPage } from './templates/taxonomy.mjs';
import { renderAboutPage } from './templates/about.mjs';
import { renderNotFoundPage } from './templates/not-found.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const MEDIA_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function writeOut(relPath, content) {
  const fullPath = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

function hashFileShort(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').slice(0, 8);
}

function hashDirShort(dirPath) {
  const hash = crypto.createHash('sha256');
  const collect = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collect(full));
      else if (entry.isFile()) out.push(full);
    }
    return out;
  };
  const files = collect(dirPath).sort((a, b) =>
    path.relative(dirPath, a).localeCompare(path.relative(dirPath, b))
  );
  for (const file of files) {
    hash.update(path.relative(dirPath, file).replace(/\\/g, '/'));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 8);
}

function computeAssetVersions() {
  const stylesDir = path.join(ROOT_DIR, 'src', 'styles');
  const jsDir = path.join(ROOT_DIR, 'src', 'js');
  return {
    tokens: hashFileShort(path.join(stylesDir, 'tokens.css')),
    layout: hashFileShort(path.join(stylesDir, 'layout.css')),
    article: hashFileShort(path.join(stylesDir, 'article.css')),
    app: hashDirShort(jsDir),
  };
}

function copyDirRecursive(srcDir, destDir, filterFn = null) {
  if (!fs.existsSync(srcDir)) return 0;
  let copied = 0;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (filterFn && !filterFn(entry.name, srcPath, entry)) continue;
    if (entry.isDirectory()) {
      copied += copyDirRecursive(srcPath, destPath, filterFn);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      copied += 1;
    }
  }
  return copied;
}

function detectDefaultMedia(mediaDir, baseName) {
  if (!fs.existsSync(mediaDir)) return '';
  for (const ext of MEDIA_EXTS) {
    const candidate = `${baseName}${ext}`;
    if (fs.existsSync(path.join(mediaDir, candidate))) {
      return `media/${candidate}`;
    }
  }
  return '';
}

function normalizeDate(fm, filePath) {
  const rawISO = fm.dateISO || fm.publishedUTC || fm.date || '';
  let dt = rawISO ? new Date(String(rawISO).replace(' ', 'T')) : null;
  if (!dt || Number.isNaN(dt.getTime())) {
    dt = fs.statSync(filePath).mtime;
  }
  const rawDateStr = typeof fm.date === 'string' && fm.date.trim() ? fm.date.trim() : '';
  const ymdMatch = rawDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const year = ymdMatch ? ymdMatch[1] : String(dt.getFullYear());
  const month = ymdMatch ? ymdMatch[2] : String(dt.getMonth() + 1).padStart(2, '0');
  const day = ymdMatch ? ymdMatch[3] : String(dt.getDate()).padStart(2, '0');
  return {
    timestamp: dt.getTime(),
    dateISO: typeof fm.dateISO === 'string' && fm.dateISO ? fm.dateISO : dt.toISOString(),
    dateShort: `${year}-${month}-${day}`,
    year,
    monthDay: `${month}-${day}`,
    rfc822: dt.toUTCString(),
  };
}

function buildTaxonomyCounts(posts, extractor) {
  const map = new Map();
  for (const post of posts) {
    for (const item of extractor(post)) {
      if (!item) continue;
      map.set(item, (map.get(item) || 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

function buildRssXml(site, posts) {
  const baseUrl = String(site.siteUrl || 'https://tokamak9000.github.io').replace(/\/+$/, '');
  const itemsXml = posts
    .map((post) => {
      const link = `${baseUrl}/posts/${post.slug}/`;
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(post.rfc822)}</pubDate>
      <category>${escapeXml(post.category)}</category>
      <description>${escapeXml(post.excerpt)}</description>
    </item>`;
    })
    .join('\n');

  const lastBuild = posts[0]?.rfc822 || new Date().toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.title)}</title>
    <link>${escapeXml(baseUrl)}/</link>
    <description>${escapeXml(site.description)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>
    <atom:link href="${escapeXml(baseUrl)}/rss.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

export async function build() {
  const startMs = Date.now();
  const configPath = path.join(ROOT_DIR, 'site.config.json');
  const site = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  const mediaDir = path.join(ROOT_DIR, 'content', 'media');
  site.resolvedBanner = (site.banner || '').trim() || detectDefaultMedia(mediaDir, 'banner');
  site.resolvedAvatar = (site.avatar || '').trim() || detectDefaultMedia(mediaDir, 'avatar');

  const mdRenderer = await createMarkdownRenderer();
  try {
    const postsDir = path.join(ROOT_DIR, 'content', 'posts');
    const postFiles = fs
      .readdirSync(postsDir)
      .filter((f) => f.endsWith('.md'))
      .sort();

    const posts = [];
    for (const file of postFiles) {
      const fullPath = path.join(postsDir, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const { data: fm, body } = parseFrontmatter(raw);
      if (fm.draft === true) continue;

      const slug = String(fm.slug || file.replace(/\.md$/i, '')).trim();
      const title = decodeHtmlEntities(String(fm.title || slug)).trim();
      const category = decodeHtmlEntities(String(fm.category || '随笔')).trim() || '随笔';
      const tags = Array.isArray(fm.tags)
        ? fm.tags.map((t) => decodeHtmlEntities(String(t)).trim()).filter(Boolean)
        : [];
      const cover = typeof fm.cover === 'string' ? fm.cover.trim() : '';
      const dateInfo = normalizeDate(fm, fullPath);
      const stats = countWords(body);
      const readingTimeMinutes =
        Number.isFinite(Number(fm.readingTimeMinutes)) && Number(fm.readingTimeMinutes) > 0
          ? Math.round(Number(fm.readingTimeMinutes))
          : stats.readingTimeMinutes;
      const excerpt = cleanExcerpt(fm.description || fm.excerpt, body, 140, {
        preferBody: Boolean(fm.sourceUrl),
      });
      const rendered = mdRenderer.render(body, { root: '../../' });

      posts.push({
        slug,
        title,
        category,
        tags,
        cover,
        excerpt,
        ...dateInfo,
        cjkCount: stats.cjkCount,
        enWordCount: stats.enWordCount,
        wordCount: stats.wordCount,
        wordCountLabel: `${stats.wordCount.toLocaleString('en-US')} 字`,
        readingTimeMinutes,
        html: rendered.html,
        toc: rendered.toc,
        allHeadings: rendered.allHeadings,
      });
    }

    posts.sort((a, b) => b.timestamp - a.timestamp || a.slug.localeCompare(b.slug));

    const categories = buildTaxonomyCounts(posts, (p) => [p.category]);
    const tags = buildTaxonomyCounts(posts, (p) => p.tags);

    // Clean dist/
    fs.rmSync(DIST_DIR, { recursive: true, force: true });
    fs.mkdirSync(DIST_DIR, { recursive: true });

    // Copy styles, JS, article images, and optional custom media (excluding README.md)
    copyDirRecursive(path.join(ROOT_DIR, 'src', 'styles'), path.join(DIST_DIR, 'assets', 'styles'));
    copyDirRecursive(path.join(ROOT_DIR, 'src', 'js'), path.join(DIST_DIR, 'assets', 'js'));
    copyDirRecursive(
      path.join(ROOT_DIR, 'content', 'assets', 'images'),
      path.join(DIST_DIR, 'assets', 'images')
    );
    copyDirRecursive(
      mediaDir,
      path.join(DIST_DIR, 'media'),
      (name) => name.toLowerCase() !== 'readme.md'
    );

    // Compute content-hash cache-busting versions for CSS & JS assets
    const assetVersion = computeAssetVersions();

    // Render pages
    writeOut('index.html', renderHomePage({ site, posts, categories, tags, root: './', assetVersion }));
    writeOut(
      'archives/index.html',
      renderArchivesPage({ site, posts, categories, tags, root: '../', assetVersion })
    );
    writeOut(
      'categories/index.html',
      renderTaxonomyPage({ kind: 'categories', site, posts, categories, tags, root: '../', assetVersion })
    );
    writeOut(
      'tags/index.html',
      renderTaxonomyPage({ kind: 'tags', site, posts, categories, tags, root: '../', assetVersion })
    );

    // About page
    const aboutPath = path.join(ROOT_DIR, 'content', 'about.md');
    let aboutTitle = '关于';
    let aboutDesc = `关于 ${site.title}`;
    let aboutHtml = '<p>你好，这里是个人博客。</p>';
    if (fs.existsSync(aboutPath)) {
      const { data: afm, body: abody } = parseFrontmatter(fs.readFileSync(aboutPath, 'utf8'));
      aboutTitle = decodeHtmlEntities(String(afm.title || '关于'));
      aboutDesc = decodeHtmlEntities(String(afm.description || aboutDesc));
      aboutHtml = mdRenderer.render(abody, { root: '../' }).html;
    }
    writeOut(
      'about/index.html',
      renderAboutPage({ site, posts, categories, tags, aboutTitle, aboutDesc, aboutHtml, root: '../', assetVersion })
    );

    // Post pages
    for (let i = 0; i < posts.length; i += 1) {
      const post = posts[i];
      const prevPost = i > 0 ? posts[i - 1] : null;
      const nextPost = i < posts.length - 1 ? posts[i + 1] : null;
      writeOut(
        `posts/${post.slug}/index.html`,
        renderPostPage({ site, post, prevPost, nextPost, root: '../../', assetVersion })
      );
    }

    // 404, search index, RSS, .nojekyll
    writeOut('404.html', renderNotFoundPage({ site, root: './', assetVersion }));
    const searchIndex = posts.map((p) => ({
      slug: p.slug,
      url: `posts/${p.slug}/`,
      title: p.title,
      date: p.dateShort,
      category: p.category,
      tags: p.tags,
      excerpt: p.excerpt,
      headings: p.allHeadings.map((h) => h.text),
    }));
    writeOut('search-index.json', JSON.stringify(searchIndex, null, 2));
    writeOut('rss.xml', buildRssXml(site, posts));
    writeOut('.nojekyll', '');

    const elapsed = Date.now() - startMs;
    console.log(
      `Built ${posts.length} posts, ${categories.length} categories, ${tags.length} tags into dist/ (${elapsed}ms)`
    );
  } finally {
    mdRenderer.dispose();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
