// Hybrid Static-HTML SPA Router with Relative-Safe URL Normalization
// Integrates with WebGL2 Manga Page-Curl transitions (Set-Piece #3).

const NON_HTML_EXT_RE = /\.(?:xml|json|png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|css|m?js|woff2?|ttf|mp4|webm)$/i;
const URL_ATTRS = ['href', 'src', 'data-art-src', 'data-emblem-src', 'data-lightbox-src'];

function ensureDirectoryBase(urlObj) {
  const copy = new URL(urlObj.href);
  copy.search = '';
  copy.hash = '';
  if (!copy.pathname.endsWith('/')) {
    const lastSeg = copy.pathname.split('/').pop() || '';
    if (!lastSeg.includes('.')) {
      copy.pathname = `${copy.pathname}/`;
    }
  }
  return copy;
}

/**
 * Resolves the canonical site root URL from a page URL + <meta name="app-base">.
 * Works identically on localhost, https://tokamak9000.github.io/, and /<repo>/ subpaths.
 */
export function computeSiteRootUrl(pageUrl = window.location.href, metaBase = null) {
  const baseAttr =
    metaBase !== null
      ? metaBase
      : document.querySelector('meta[name="app-base"]')?.getAttribute('content') || './';
  const trimmed = baseAttr.trim() || './';
  const pageObj = new URL(pageUrl, window.location.href);

  let resolved;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    resolved = new URL(trimmed, pageObj.origin);
  } else {
    resolved = new URL(trimmed, ensureDirectoryBase(pageObj));
  }

  if (!resolved.pathname.endsWith('/')) {
    resolved.pathname = `${resolved.pathname}/`;
  }
  resolved.search = '';
  resolved.hash = '';
  return resolved;
}

/**
 * Resolves a site-root-relative path (e.g. 'search-index.json' or 'posts/slug/')
 * to a clean same-origin path string safe across root and /<repo>/ deployments.
 */
export function resolveSitePath(siteRootUrl, relPath = '') {
  const clean = String(relPath).replace(/^\/+/, '');
  const u = new URL(clean, siteRootUrl);
  return `${u.pathname}${u.search}${u.hash}`;
}

function shouldSkipRawUrl(raw) {
  if (!raw) return true;
  const v = raw.trim();
  if (!v || v.startsWith('#')) return true;
  if (/^(?:mailto:|tel:|javascript:|data:|blob:|https?:\/\/|\/\/)/i.test(v)) return true;
  return false;
}

function resolveAttrAgainst(raw, baseUrl) {
  if (shouldSkipRawUrl(raw)) return raw;
  try {
    const u = new URL(raw, baseUrl);
    if (u.origin === baseUrl.origin) {
      return `${u.pathname}${u.search}${u.hash}`;
    }
    return u.href;
  } catch {
    return raw;
  }
}

function normalizeSrcset(srcset, baseUrl) {
  return srcset
    .split(',')
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const pieces = trimmed.split(/\s+/);
      pieces[0] = resolveAttrAgainst(pieces[0], baseUrl);
      return pieces.join(' ');
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * Rewrites relative href/src/srcset/data-*-src attributes inside a DOM subtree
 * against the document URL they came from, preventing path drift after pushState.
 */
export function normalizeSubtreeUrls(rootEl, docUrl) {
  if (!rootEl) return;
  const baseUrl = ensureDirectoryBase(new URL(docUrl, window.location.href));

  const selector = [...URL_ATTRS.map((a) => `[${a}]`), '[srcset]'].join(',');
  const nodes = [];
  if (rootEl instanceof Element && rootEl.matches(selector)) {
    nodes.push(rootEl);
  }
  rootEl.querySelectorAll(selector).forEach((el) => nodes.push(el));

  for (const el of nodes) {
    for (const attr of URL_ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const raw = el.getAttribute(attr);
      const next = resolveAttrAgainst(raw, baseUrl);
      if (next !== raw) el.setAttribute(attr, next);
    }
    if (el.hasAttribute('srcset')) {
      const raw = el.getAttribute('srcset');
      const next = normalizeSrcset(raw, baseUrl);
      if (next !== raw) el.setAttribute('srcset', next);
    }
  }
}

function scrollToTargetHash(hash, behavior = 'auto') {
  if (!hash || hash === '#') {
    window.scrollTo({ top: 0, left: 0, behavior });
    return;
  }
  const rawId = hash.slice(1);
  let target = document.getElementById(rawId);
  if (!target) {
    try {
      target = document.getElementById(decodeURIComponent(rawId));
    } catch {
      target = null;
    }
  }
  if (target) {
    target.scrollIntoView({ behavior, block: 'start' });
  } else {
    window.scrollTo({ top: 0, left: 0, behavior });
  }
}

function updateAppBaseMeta(incomingDoc) {
  const incomingMeta = incomingDoc.querySelector('meta[name="app-base"]');
  const incomingContent = incomingMeta?.getAttribute('content');
  if (!incomingContent) return;
  let meta = document.querySelector('meta[name="app-base"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'app-base');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', incomingContent);
}

function inferDirection(linkEl, currentShell, targetUrl, siteRootUrl) {
  if (linkEl) {
    const explicit = (linkEl.getAttribute('data-nav-dir') || linkEl.getAttribute('rel') || '').toLowerCase();
    if (explicit === 'prev' || explicit === 'back' || explicit === 'backward') return 'back';
    if (explicit === 'next' || explicit === 'forward') return 'forward';
  }
  const curType = currentShell?.dataset?.pageType || '';
  const targetIsRoot =
    targetUrl.pathname === siteRootUrl.pathname ||
    targetUrl.pathname === `${siteRootUrl.pathname}index.html`;
  if (curType === 'post' && targetIsRoot) return 'back';
  return 'forward';
}

function isSameDocumentPath(a, b) {
  const norm = (p) => p.replace(/\/index\.html$/, '/');
  return norm(a.pathname) === norm(b.pathname) && a.search === b.search;
}

export function createRouter({
  siteRootUrl,
  runPageTransition = null,
  unmountPageFx = () => {},
  onBeforeSwap = () => {},
  onRouteChange = () => {},
  getFxMode = () => 'cinema',
} = {}) {
  const htmlCache = new Map();
  let navSeq = 0;
  let activeAbort = null;
  let historyIndex = Number(window.history.state?.tokamakNavIndex) || 0;
  let listenerAbort = null;

  // Normalize persistent elements outside #page-shell once on initial boot
  function normalizePersistentChrome() {
    const initialHref = window.location.href;
    const shell = document.querySelector('#page-shell, [data-page-shell]');
    for (const child of Array.from(document.body.children)) {
      if (child === shell) continue;
      normalizeSubtreeUrls(child, initialHref);
    }
    if (shell) {
      normalizeSubtreeUrls(shell, initialHref);
    }
  }

  async function fetchDocumentHtml(urlObj, signal) {
    const cacheKey = `${urlObj.pathname}${urlObj.search}`;
    if (htmlCache.has(cacheKey)) {
      return htmlCache.get(cacheKey);
    }
    const resp = await fetch(urlObj.href, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'text/html,application/xhtml+xml' },
      signal,
    });
    if (!resp.ok && resp.status !== 404) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const contentType = resp.headers.get('content-type') || '';
    if (contentType && !contentType.includes('text/html')) {
      throw new Error(`Unexpected content-type: ${contentType}`);
    }
    const html = await resp.text();
    if (resp.ok) {
      if (htmlCache.size >= 16) {
        const firstKey = htmlCache.keys().next().value;
        htmlCache.delete(firstKey);
      }
      htmlCache.set(cacheKey, html);
    }
    return html;
  }

  async function navigate(rawHref, { isPopState = false, direction = 'forward', linkEl = null } = {}) {
    let targetUrl;
    try {
      targetUrl = new URL(rawHref, window.location.href);
    } catch {
      return;
    }

    if (targetUrl.origin !== window.location.origin || NON_HTML_EXT_RE.test(targetUrl.pathname)) {
      window.location.href = targetUrl.href;
      return;
    }

    const currentUrl = new URL(window.location.href);
    if (isSameDocumentPath(targetUrl, currentUrl)) {
      if (!isPopState && targetUrl.hash !== currentUrl.hash) {
        historyIndex += 1;
        window.history.pushState({ tokamakNavIndex: historyIndex }, '', targetUrl.href);
      }
      scrollToTargetHash(targetUrl.hash, getFxMode() === 'paper' ? 'auto' : 'smooth');
      return;
    }

    const mySeq = ++navSeq;
    if (activeAbort) activeAbort.abort();
    activeAbort = new AbortController();
    const { signal } = activeAbort;

    const currentShell = document.querySelector('#page-shell, [data-page-shell]');
    const effectiveDirection =
      direction || inferDirection(linkEl, currentShell, targetUrl, siteRootUrl);

    let html;
    try {
      html = await fetchDocumentHtml(targetUrl, signal);
    } catch (err) {
      if (err?.name === 'AbortError' || mySeq !== navSeq) return;
      window.location.href = targetUrl.href;
      return;
    }

    if (mySeq !== navSeq) return;

    const parser = new DOMParser();
    const incomingDoc = parser.parseFromString(html, 'text/html');
    const parsedShell = incomingDoc.querySelector('#page-shell, [data-page-shell]');
    if (!parsedShell || !currentShell) {
      window.location.href = targetUrl.href;
      return;
    }

    const incomingShell = document.importNode(parsedShell, true);
    normalizeSubtreeUrls(incomingShell, targetUrl.href);

    const incomingTitle = incomingDoc.title || document.title;
    let swapped = false;

    const swapDom = () => {
      if (swapped || mySeq !== navSeq) return;
      swapped = true;

      const liveShell = document.querySelector('#page-shell, [data-page-shell]');
      if (liveShell && liveShell.parentNode) {
        liveShell.replaceWith(incomingShell);
      }
      document.title = incomingTitle;
      updateAppBaseMeta(incomingDoc);

      if (!isPopState) {
        historyIndex += 1;
        window.history.pushState({ tokamakNavIndex: historyIndex }, '', targetUrl.href);
      }

      if (targetUrl.hash) {
        scrollToTargetHash(targetUrl.hash, 'auto');
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    };

    try {
      onBeforeSwap({ fromShell: currentShell, toShell: incomingShell, targetUrl });
      unmountPageFx();
    } catch {
      // keep transition resilient
    }

    try {
      if (typeof runPageTransition === 'function' && getFxMode() !== 'paper') {
        await runPageTransition({
          fromShell: currentShell,
          toShell: incomingShell,
          direction: effectiveDirection,
          swapDom,
        });
      }
    } catch {
      // fall through and ensure DOM swap completes
    } finally {
      if (!swapped && mySeq === navSeq) {
        swapDom();
      }
    }

    if (mySeq !== navSeq) return;

    const mountedShell = document.querySelector('#page-shell, [data-page-shell]') || incomingShell;
    if (targetUrl.hash) {
      window.requestAnimationFrame(() => scrollToTargetHash(targetUrl.hash, 'auto'));
    }
    onRouteChange(mountedShell, {
      url: targetUrl,
      isPopState,
      direction: effectiveDirection,
    });
  }

  function handleClick(e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = e.target;
    if (!(target instanceof Element)) return;

    const link = target.closest('a[data-nav]');
    if (!link) return;
    if (link.hasAttribute('download')) return;
    const linkTarget = link.getAttribute('target');
    if (linkTarget && linkTarget !== '_self') return;

    const rawHref = link.getAttribute('href');
    if (!rawHref || rawHref.startsWith('#')) return;
    if (/^(?:mailto:|tel:|javascript:)/i.test(rawHref)) return;

    let urlObj;
    try {
      urlObj = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (urlObj.origin !== window.location.origin) return;
    if (NON_HTML_EXT_RE.test(urlObj.pathname)) return;

    const currentUrl = new URL(window.location.href);
    if (isSameDocumentPath(urlObj, currentUrl)) {
      e.preventDefault();
      if (urlObj.hash && urlObj.hash !== currentUrl.hash) {
        historyIndex += 1;
        window.history.pushState({ tokamakNavIndex: historyIndex }, '', urlObj.href);
      }
      scrollToTargetHash(urlObj.hash, getFxMode() === 'paper' ? 'auto' : 'smooth');
      return;
    }

    e.preventDefault();
    const currentShell = document.querySelector('#page-shell, [data-page-shell]');
    const dir = inferDirection(link, currentShell, urlObj, siteRootUrl);
    navigate(urlObj.href, { isPopState: false, direction: dir, linkEl: link });
  }

  function handlePopState(e) {
    const nextIdx = Number(e.state?.tokamakNavIndex);
    const dir = Number.isFinite(nextIdx) && nextIdx < historyIndex ? 'back' : 'forward';
    if (Number.isFinite(nextIdx)) historyIndex = nextIdx;
    navigate(window.location.href, { isPopState: true, direction: dir });
  }

  function start() {
    normalizePersistentChrome();
    if (!window.history.state || typeof window.history.state.tokamakNavIndex !== 'number') {
      window.history.replaceState({ ...(window.history.state || {}), tokamakNavIndex: historyIndex }, '');
    }
    if (listenerAbort) listenerAbort.abort();
    listenerAbort = new AbortController();
    const { signal } = listenerAbort;
    document.addEventListener('click', handleClick, { signal });
    window.addEventListener('popstate', handlePopState, { signal });
  }

  function destroy() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    if (listenerAbort) {
      listenerAbort.abort();
      listenerAbort = null;
    }
  }

  return {
    start,
    destroy,
    navigate,
    goHome: () => navigate(siteRootUrl.href, { direction: 'back' }),
  };
}
