// Main frontend controller for tokamak9000's personal blog.
// Coordinates OKLCH theme/hue, WenKai reading font, instant Chinese search,
// taxonomy filters, sticky & mobile TOC, lightbox, SPA router, and Chrome 158 HIC.

import { canUseHic, initHicDebugHook, prefersReducedMotion } from './hic/capability.js';
import { mountHeroStage } from './hic/hero-stage.js';
import { mountAvatarStage } from './hic/avatar-stage.js';
import { mountAmbientStage } from './hic/ambient-stage.js';
import { runThemeRipple } from './hic/theme-ripple.js';
import { runPageTransition } from './hic/page-transition.js';

const WENKAI_CSS_URL =
  'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.min.css';
const HUE_STORAGE_KEY = 'blog.hue.v3';

const DEFAULT_HUE = (() => {
  const attr = document.documentElement.dataset.defaultHue;
  const n = Number(attr);
  return Number.isFinite(n) ? Math.max(0, Math.min(360, Math.round(n))) : 46;
})();

const SITE_ROOT_URL = (() => {
  const rootAttr = document.getElementById('page-shell')?.dataset.root || './';
  try {
    return new URL(rootAttr, window.location.href);
  } catch {
    return new URL('/', window.location.href);
  }
})();

let heroStage = null;
let avatarStage = null;
let ambientStage = null;
let pageCleanups = [];
let activeNavAbort = null;
let currentMountedUrl = window.location.href;
let openLightboxFromEl = () => {};
let closeSearchModal = () => {};
let closeHuePopover = () => {};
let closeMobileNav = () => {};
let closeMobileToc = () => {};
let closeLightbox = () => {};
let syncNavIndicator = () => {};
let applyTaxonomyFromUrl = null;

function supportsFineHover() {
  return Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getElementCenter(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') {
    return { x: window.innerWidth * 0.85, y: 32 };
  }
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width * 0.5,
    y: rect.top + rect.height * 0.5,
  };
}

function normalizePath(pathname) {
  let p = pathname || '/';
  p = p.replace(/\/index\.html$/i, '/');
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
  return p;
}

/**
 * Resolves relative hrefs/srcs in persistent header, hero, and footer once on boot
 * so SPA pushState route depth changes never break static relative links.
 */
function normalizePersistentChromeUrls() {
  const base = window.location.href;
  document
    .querySelectorAll('.site-header a[href], .site-footer a[href]')
    .forEach((a) => {
      const raw = a.getAttribute('href');
      if (!raw || raw.startsWith('#') || /^(?:mailto:|tel:|javascript:)/i.test(raw)) return;
      try {
        const resolved = new URL(raw, base);
        if (resolved.origin === window.location.origin) {
          a.setAttribute('href', `${resolved.pathname}${resolved.search}${resolved.hash}`);
        }
      } catch {
        // Leave malformed href untouched
      }
    });

  const heroImg = document.querySelector('.site-hero img.hero-img');
  if (heroImg) {
    const rawSrc = heroImg.getAttribute('src');
    if (rawSrc && !/^(?:https?:|data:|\/)/i.test(rawSrc)) {
      try {
        const resolved = new URL(rawSrc, base);
        heroImg.setAttribute('src', resolved.pathname + resolved.search);
      } catch {
        // Ignore
      }
    }
  }
}

function notifyThemeChange() {
  heroStage?.onThemeChange();
  avatarStage?.onThemeChange();
  ambientStage?.onThemeChange();
}

function getCurrentHue() {
  const inline = document.documentElement.style.getPropertyValue('--hue').trim();
  const parsed = Number(inline);
  if (inline !== '' && Number.isFinite(parsed)) {
    return Math.max(0, Math.min(360, Math.round(parsed)));
  }
  try {
    const saved = localStorage.getItem(HUE_STORAGE_KEY);
    if (saved !== null && saved !== '' && Number.isFinite(Number(saved))) {
      return Math.max(0, Math.min(360, Math.round(Number(saved))));
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_HUE;
}

function initThemeAndHue() {
  const btnTheme = document.getElementById('btn-theme');
  const btnHue = document.getElementById('btn-hue');
  const popover = document.getElementById('hue-popover');
  const hueValueEl = document.getElementById('hue-value');
  const slider = document.getElementById('hue-slider');
  const btnReset = document.getElementById('btn-hue-reset');
  const dots = popover ? Array.from(popover.querySelectorAll('.hue-dot[data-hue]')) : [];

  const syncHueUi = (hue) => {
    const val = Math.max(0, Math.min(360, Math.round(hue)));
    if (hueValueEl) hueValueEl.textContent = String(val);
    if (slider) slider.value = String(val);
    for (const dot of dots) {
      const dotHue = Number(dot.dataset.hue);
      const isActive = dotHue === val;
      dot.classList.toggle('is-active', isActive);
      dot.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  };

  const applyHueImmediate = (hue) => {
    const val = Math.max(0, Math.min(360, Math.round(hue)));
    document.documentElement.style.setProperty('--hue', String(val));
    try {
      localStorage.setItem(HUE_STORAGE_KEY, String(val));
    } catch {
      // Ignore
    }
    syncHueUi(val);
    notifyThemeChange();
  };

  syncHueUi(getCurrentHue());

  closeHuePopover = () => {
    if (!popover || popover.hidden) return;
    popover.hidden = true;
    btnHue?.setAttribute('aria-expanded', 'false');
  };

  btnHue?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!popover) return;
    const willOpen = popover.hidden;
    closeMobileNav();
    popover.hidden = !willOpen;
    btnHue.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (!popover || popover.hidden) return;
    if (popover.contains(e.target) || btnHue?.contains(e.target)) return;
    closeHuePopover();
  });

  slider?.addEventListener('input', () => {
    applyHueImmediate(Number(slider.value));
  });

  for (const dot of dots) {
    dot.addEventListener('click', () => {
      const targetHue = Number(dot.dataset.hue);
      if (!Number.isFinite(targetHue)) return;
      const { x, y } = getElementCenter(dot);
      runThemeRipple({
        originX: x,
        originY: y,
        applyTheme: () => applyHueImmediate(targetHue),
      });
    });
  }

  btnReset?.addEventListener('click', () => {
    const { x, y } = getElementCenter(btnReset);
    runThemeRipple({
      originX: x,
      originY: y,
      applyTheme: () => applyHueImmediate(DEFAULT_HUE),
    });
  });

  btnTheme?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    const { x, y } = getElementCenter(btnTheme);
    runThemeRipple({
      originX: x,
      originY: y,
      applyTheme: () => {
        document.documentElement.setAttribute('data-theme', next);
        try {
          localStorage.setItem('blog.theme', next);
        } catch {
          // Ignore
        }
        notifyThemeChange();
      },
    });
  });
}

function ensureWenkaiFont() {
  if (document.getElementById('lxgw-wenkai-css')) return;
  const link = document.createElement('link');
  link.id = 'lxgw-wenkai-css';
  link.rel = 'stylesheet';
  link.href = WENKAI_CSS_URL;
  document.head.appendChild(link);
}

function getReadingFont() {
  return document.documentElement.getAttribute('data-reading-font') === 'wenkai'
    ? 'wenkai'
    : 'sans';
}

function syncReadingFontUi() {
  const font = getReadingFont();
  if (font === 'wenkai') ensureWenkaiFont();
  const btn = document.getElementById('btn-reading-font');
  if (!btn) return;
  const isWenkai = font === 'wenkai';
  btn.textContent = isWenkai ? '当前：霞鹜文楷' : '切换：霞鹜文楷';
  btn.setAttribute('aria-pressed', isWenkai ? 'true' : 'false');
}

function toggleReadingFont() {
  const next = getReadingFont() === 'wenkai' ? 'sans' : 'wenkai';
  document.documentElement.setAttribute('data-reading-font', next);
  try {
    localStorage.setItem('blog.font', next);
  } catch {
    // Ignore
  }
  syncReadingFontUi();
}

function initMobileNav() {
  const btn = document.getElementById('btn-mobile-nav');
  const panel = document.getElementById('mobile-nav-panel');

  closeMobileNav = () => {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
  };

  btn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!panel) return;
    const willOpen = panel.hidden;
    closeHuePopover();
    panel.hidden = !willOpen;
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  panel?.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMobileNav();
  });

  document.addEventListener('click', (e) => {
    if (!panel || panel.hidden) return;
    if (panel.contains(e.target) || btn?.contains(e.target)) return;
    closeMobileNav();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) closeMobileNav();
  });
}

function initNavIndicator() {
  const nav = document.querySelector('.site-nav');
  if (!nav) return;

  let pill = nav.querySelector('.nav-glide-pill');
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'nav-glide-pill';
    pill.setAttribute('aria-hidden', 'true');
    nav.prepend(pill);
  }
  nav.classList.add('has-glide-pill');

  let hoveredLink = null;
  let resizeRafId = 0;

  const movePillTo = (targetLink, { instant = false } = {}) => {
    if (!targetLink || !nav.contains(targetLink) || nav.offsetWidth === 0) {
      pill.classList.remove('is-visible');
      return;
    }
    const w = targetLink.offsetWidth;
    const h = targetLink.offsetHeight;
    if (w <= 0 || h <= 0) {
      pill.classList.remove('is-visible');
      return;
    }
    const x = targetLink.offsetLeft;
    const y = targetLink.offsetTop;
    const shouldSnap = instant || !pill.classList.contains('is-visible');

    if (shouldSnap) pill.classList.add('is-instant');
    pill.style.setProperty('--pill-x', `${x.toFixed(1)}px`);
    pill.style.setProperty('--pill-y', `${y.toFixed(1)}px`);
    pill.style.setProperty('--pill-w', `${w.toFixed(1)}px`);
    pill.style.setProperty('--pill-h', `${h.toFixed(1)}px`);
    if (shouldSnap) {
      void pill.offsetWidth;
      pill.classList.remove('is-instant');
    }
    pill.classList.add('is-visible');
  };

  syncNavIndicator = (instant = false) => {
    if (hoveredLink && !nav.matches(':hover')) hoveredLink = null;
    const active = nav.querySelector('a.is-active');
    movePillTo(hoveredLink || active, { instant });
  };

  nav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      hoveredLink = link;
      movePillTo(link);
    });
  });

  nav.addEventListener('pointerleave', () => {
    hoveredLink = null;
    movePillTo(nav.querySelector('a.is-active'));
  });

  nav.addEventListener('focusin', (e) => {
    const link = e.target.closest('a');
    if (link && nav.contains(link)) movePillTo(link);
  });

  nav.addEventListener('focusout', (e) => {
    if (!nav.contains(e.relatedTarget)) {
      hoveredLink = null;
      movePillTo(nav.querySelector('a.is-active'));
    }
  });

  window.addEventListener(
    'resize',
    () => {
      if (resizeRafId) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        syncNavIndicator(true);
      });
    },
    { passive: true }
  );

  syncNavIndicator(true);
  document.fonts?.ready?.then(() => syncNavIndicator(true));
}

function bindMagneticPull(elements, { maxPull = 2.5 } = {}) {
  if (!supportsFineHover() || prefersReducedMotion()) return () => {};
  const list = Array.from(elements || []).filter(Boolean);
  if (!list.length) return () => {};

  const cleanups = [];
  for (const el of list) {
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
      el.classList.add('is-magnetic');
      el.style.setProperty('--mag-x', `${(nx * maxPull).toFixed(2)}px`);
      el.style.setProperty('--mag-y', `${(ny * maxPull).toFixed(2)}px`);
    };
    const onReset = () => {
      el.classList.remove('is-magnetic');
      el.style.setProperty('--mag-x', '0px');
      el.style.setProperty('--mag-y', '0px');
    };
    el.addEventListener('pointerenter', onMove, { passive: true });
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onReset, { passive: true });
    el.addEventListener('pointercancel', onReset, { passive: true });
    cleanups.push(() => {
      el.removeEventListener('pointerenter', onMove);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onReset);
      el.removeEventListener('pointercancel', onReset);
      onReset();
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

function highlightText(text, terms) {
  const safe = escapeHtml(text);
  if (!terms.length) return safe;
  const pattern = terms
    .map((t) => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean)
    .join('|');
  if (!pattern) return safe;
  return safe.replace(new RegExp(`(${pattern})`, 'gi'), '<mark>$1</mark>');
}

function initSearchModal() {
  const btnOpen = document.getElementById('btn-search');
  const modal = document.getElementById('search-modal');
  const input = document.getElementById('search-input');
  const btnClose = document.getElementById('btn-search-close');
  const resultsEl = document.getElementById('search-results');
  const statusEl = document.getElementById('search-status');
  if (!modal || !input || !resultsEl || !statusEl) return;

  let indexData = null;
  let indexPromise = null;
  let selectedIdx = -1;

  const loadIndex = () => {
    if (indexData) return Promise.resolve(indexData);
    if (!indexPromise) {
      const url = new URL('search-index.json', SITE_ROOT_URL).href;
      indexPromise = fetch(url)
        .then((r) => (r.ok ? r.json() : []))
        .then((raw) => {
          const arr = Array.isArray(raw) ? raw : raw?.posts || raw?.items || [];
          indexData = arr.map((item) => {
            const headings = Array.isArray(item.headings)
              ? item.headings.map((h) => (typeof h === 'string' ? h : h?.text || '')).filter(Boolean)
              : [];
            const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
            const relUrl = item.url || (item.slug ? `posts/${item.slug}/` : '');
            return {
              title: String(item.title || ''),
              date: String(item.date || ''),
              category: String(item.category || ''),
              tags,
              excerpt: String(item.excerpt || ''),
              headings,
              href: new URL(relUrl.replace(/^\/+/, ''), SITE_ROOT_URL).href,
            };
          });
          return indexData;
        })
        .catch(() => {
          indexPromise = null;
          return [];
        });
    }
    return indexPromise;
  };

  const updateSelection = () => {
    const items = resultsEl.querySelectorAll('.search-result-item');
    items.forEach((el, idx) => {
      const active = idx === selectedIdx;
      el.classList.toggle('is-selected', active);
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  };

  const renderResults = (query) => {
    const trimmed = query.trim();
    const list = indexData || [];
    selectedIdx = -1;

    if (!trimmed) {
      statusEl.textContent = '输入关键词搜索文章';
      resultsEl.innerHTML = list
        .slice(0, 6)
        .map(
          (p) => `
          <a class="search-result-item" href="${escapeHtml(p.href)}">
            <span class="search-result-title">${escapeHtml(p.title)}</span>
            <span class="search-result-meta">
              <span>${escapeHtml(p.date)}</span>
              <span>${escapeHtml(p.category)}</span>
            </span>
          </a>`
        )
        .join('');
      return;
    }

    const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = [];
    for (const p of list) {
      const titleL = p.title.toLowerCase();
      const catL = p.category.toLowerCase();
      const tagsL = p.tags.join(' ').toLowerCase();
      const headsL = p.headings.join(' ').toLowerCase();
      const excL = p.excerpt.toLowerCase();
      const hay = `${titleL} ${catL} ${tagsL} ${headsL} ${excL}`;
      if (!terms.every((t) => hay.includes(t))) continue;

      let score = 0;
      for (const t of terms) {
        if (titleL.includes(t)) score += 10;
        if (catL.includes(t) || tagsL.includes(t)) score += 6;
        if (headsL.includes(t)) score += 4;
        if (excL.includes(t)) score += 2;
      }
      const matchedHeading = p.headings.find((h) =>
        terms.some((t) => h.toLowerCase().includes(t))
      );
      scored.push({ post: p, score, matchedHeading });
    }
    scored.sort((a, b) => b.score - a.score);

    statusEl.textContent = `找到 ${scored.length} 篇相关文章`;
    if (!scored.length) {
      resultsEl.innerHTML = `<div class="search-empty">没有找到与「${escapeHtml(trimmed)}」相关的文章</div>`;
      return;
    }

    resultsEl.innerHTML = scored
      .map(({ post, matchedHeading }) => {
        const snippet = matchedHeading
          ? `章节：${matchedHeading}`
          : post.excerpt;
        return `
        <a class="search-result-item" href="${escapeHtml(post.href)}">
          <span class="search-result-title">${highlightText(post.title, terms)}</span>
          <span class="search-result-excerpt">${highlightText(snippet, terms)}</span>
          <span class="search-result-meta">
            <span>${escapeHtml(post.date)}</span>
            <span>${highlightText(post.category, terms)}</span>
            ${post.tags.slice(0, 3).map((t) => `<span>#${highlightText(t, terms)}</span>`).join('')}
          </span>
        </a>`;
      })
      .join('');
    selectedIdx = 0;
    updateSelection();
  };

  const openModal = () => {
    closeHuePopover();
    closeMobileNav();
    closeMobileToc();
    modal.hidden = false;
    input.focus();
    input.select();
    loadIndex().then(() => renderResults(input.value));
  };

  closeSearchModal = () => {
    if (modal.hidden) return;
    modal.hidden = true;
  };

  btnOpen?.addEventListener('click', openModal);
  btnClose?.addEventListener('click', closeSearchModal);
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-search-close]')) {
      closeSearchModal();
      return;
    }
    const item = e.target.closest('.search-result-item');
    if (item && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      closeSearchModal();
      navigateTo(item.href);
    }
  });

  input.addEventListener('input', () => {
    if (indexData) renderResults(input.value);
    else loadIndex().then(() => renderResults(input.value));
  });

  input.addEventListener('keydown', (e) => {
    const items = resultsEl.querySelectorAll('.search-result-item');
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % items.length;
      updateSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + items.length) % items.length;
      updateSelection();
    } else if (e.key === 'Enter' && selectedIdx >= 0 && items[selectedIdx]) {
      e.preventDefault();
      const href = items[selectedIdx].href;
      closeSearchModal();
      navigateTo(href);
    }
  });

  // Silent Cmd/Ctrl+K shortcut (never advertised in UI)
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.hidden) openModal();
      else closeSearchModal();
    }
  });
}

function initLightbox() {
  const modal = document.getElementById('lightbox');
  const backdrop = modal?.querySelector('.lightbox-backdrop');
  const stage = modal?.querySelector('.lightbox-stage');
  const content = modal?.querySelector('.lightbox-content');
  const btnOut = document.getElementById('lb-zoom-out');
  const btnIn = document.getElementById('lb-zoom-in');
  const btnReset = document.getElementById('lb-reset');
  const btnClose = document.getElementById('lb-close');
  const zoomVal = document.getElementById('lb-zoom-val');
  if (!modal || !stage || !content) return;

  const MIN_SCALE = 0.25;
  const MAX_SCALE = 6;
  let natW = 1;
  let natH = 1;
  let scale = 1;
  let fitScale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOrigTx = 0;
  let dragOrigTy = 0;

  const applyTransform = () => {
    content.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    if (zoomVal) zoomVal.textContent = `${Math.round(scale * 100)}%`;
  };

  const centerAt = (nextScale) => {
    const sw = Math.max(1, stage.clientWidth || window.innerWidth);
    const sh = Math.max(1, stage.clientHeight || window.innerHeight - 64);
    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
    tx = (sw - natW * scale) * 0.5;
    ty = (sh - natH * scale) * 0.5;
    applyTransform();
  };

  const zoomAt = (nextScale, pivotX, pivotY) => {
    const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
    const ratio = clamped / Math.max(0.001, scale);
    tx = pivotX - (pivotX - tx) * ratio;
    ty = pivotY - (pivotY - ty) * ratio;
    scale = clamped;
    applyTransform();
  };

  const computeFitScale = () => {
    const sw = Math.max(1, stage.clientWidth || window.innerWidth);
    const sh = Math.max(1, stage.clientHeight || window.innerHeight - 64);
    const pad = 48;
    const raw = Math.min((sw - pad) / natW, (sh - pad) / natH);
    return Math.max(MIN_SCALE, Math.min(1.35, raw));
  };

  closeLightbox = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    dragging = false;
    stage.classList.remove('is-dragging');
    content.innerHTML = '';
  };

  openLightboxFromEl = (target) => {
    if (!target) return;
    const img = target.matches('img') ? target : target.querySelector('img');
    const svg = target.matches('svg') ? target : target.querySelector('svg');
    if (!img && !svg) return;

    content.innerHTML = '';
    modal.hidden = false;

    if (img) {
      const clone = document.createElement('img');
      clone.src = img.currentSrc || img.src;
      clone.alt = img.alt || '';
      clone.draggable = false;
      content.appendChild(clone);

      const layoutImg = () => {
        natW = Math.max(1, clone.naturalWidth || img.naturalWidth || img.clientWidth || 800);
        natH = Math.max(1, clone.naturalHeight || img.naturalHeight || img.clientHeight || 600);
        clone.style.width = `${natW}px`;
        clone.style.height = `${natH}px`;
        fitScale = computeFitScale();
        centerAt(fitScale);
      };

      if (clone.complete && clone.naturalWidth > 0) {
        layoutImg();
      } else {
        clone.addEventListener('load', layoutImg, { once: true });
        layoutImg();
      }
      return;
    }

    const svgClone = svg.cloneNode(true);
    const vb = svg.viewBox?.baseVal;
    const rect = svg.getBoundingClientRect();
    const rawW = Math.max(1, Math.round((vb && vb.width > 0 ? vb.width : rect.width) || 720));
    const rawH = Math.max(1, Math.round((vb && vb.height > 0 ? vb.height : rect.height) || 420));
    svgClone.style.width = `${rawW}px`;
    svgClone.style.height = `${rawH}px`;
    content.appendChild(svgClone);
    natW = Math.max(1, content.offsetWidth || rawW);
    natH = Math.max(1, content.offsetHeight || rawH);
    fitScale = computeFitScale();
    centerAt(fitScale);
  };

  btnIn?.addEventListener('click', () => {
    zoomAt(scale * 1.25, stage.clientWidth * 0.5, stage.clientHeight * 0.5);
  });
  btnOut?.addEventListener('click', () => {
    zoomAt(scale / 1.25, stage.clientWidth * 0.5, stage.clientHeight * 0.5);
  });
  btnReset?.addEventListener('click', () => centerAt(fitScale));
  btnClose?.addEventListener('click', closeLightbox);
  backdrop?.addEventListener('click', closeLightbox);

  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomAt(scale * factor, px, py);
    },
    { passive: false }
  );

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target === stage) {
      // Clicking bare stage outside content closes lightbox if no drag occurs
      dragging = true;
    } else {
      dragging = true;
    }
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragOrigTx = tx;
    dragOrigTy = ty;
    stage.classList.add('is-dragging');
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    tx = dragOrigTx + (e.clientX - dragStartX);
    ty = dragOrigTy + (e.clientY - dragStartY);
    applyTransform();
  });

  const endDrag = (e) => {
    if (!dragging) return;
    const moved = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
    dragging = false;
    stage.classList.remove('is-dragging');
    try {
      stage.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (moved < 4 && e.target === stage) {
      closeLightbox();
    }
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    if (!modal.hidden) {
      fitScale = computeFitScale();
      centerAt(fitScale);
    }
  });
}

function unmountCurrentPage() {
  if (avatarStage) {
    try {
      avatarStage.destroy();
    } catch {
      // Ignore teardown errors
    }
    avatarStage = null;
  }
  ambientStage?.setHoveredCardRect(null);
  for (const fn of pageCleanups) {
    try {
      fn();
    } catch {
      // Ignore cleanup errors
    }
  }
  pageCleanups = [];
  applyTaxonomyFromUrl = null;
  closeMobileToc = () => {};
}

function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return fallbackCopy(text);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // Ignore
  }
  document.body.removeChild(ta);
  return Promise.resolve();
}

function mountTaxonomyFilter(shell) {
  const pageType = shell.dataset.pageType;
  if (pageType !== 'categories' && pageType !== 'tags') return;

  const isCategory = pageType === 'categories';
  const paramKey = isCategory ? 'cat' : 'tag';
  const pills = Array.from(shell.querySelectorAll('.taxonomy-pills .filter-pill'));
  const cards = Array.from(shell.querySelectorAll('.post-list .post-card'));
  if (!pills.length || !cards.length) return;

  const applyFilter = (value, updateHistory = false) => {
    const val = (value || '').trim();
    let hasMatch = false;

    for (const pill of pills) {
      const isAll = pill.hasAttribute('data-filter-all');
      const pVal = pill.dataset.filterValue || '';
      const active = val ? !isAll && pVal === val : isAll;
      if (active) hasMatch = true;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    const effectiveVal = hasMatch ? val : '';
    if (!hasMatch && val) {
      const allPill = pills.find((p) => p.hasAttribute('data-filter-all'));
      allPill?.classList.add('is-active');
      allPill?.setAttribute('aria-pressed', 'true');
    }

    for (const card of cards) {
      let show = true;
      if (effectiveVal) {
        if (isCategory) {
          show = (card.dataset.category || '') === effectiveVal;
        } else {
          const tags = (card.dataset.tags || '').split('|').filter(Boolean);
          show = tags.includes(effectiveVal);
        }
      }
      card.hidden = !show;
      card.style.display = show ? '' : 'none';
    }

    if (updateHistory) {
      const url = new URL(window.location.href);
      if (effectiveVal) {
        url.searchParams.set(paramKey, effectiveVal);
      } else {
        url.searchParams.delete(paramKey);
      }
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
      currentMountedUrl = window.location.href;
    }
  };

  for (const pill of pills) {
    pill.addEventListener('click', () => {
      const val = pill.hasAttribute('data-filter-all') ? '' : pill.dataset.filterValue || '';
      applyFilter(val, true);
    });
  }

  applyTaxonomyFromUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const val = params.get(paramKey) || '';
    applyFilter(val, false);
  };
  applyTaxonomyFromUrl();
}

function mountArticleEnhancements(shell) {
  syncReadingFontUi();
  const btnFont = shell.querySelector('#btn-reading-font');
  btnFont?.addEventListener('click', toggleReadingFont);

  // Code block copy buttons
  const copyTimers = new WeakMap();
  shell.querySelectorAll('.code-copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const block = btn.closest('.code-block');
      const code = block?.querySelector('pre code') || block?.querySelector('pre');
      const text = code?.textContent || '';
      if (!text) return;
      copyTextToClipboard(text).then(() => {
        const prevTimer = copyTimers.get(btn);
        if (prevTimer) clearTimeout(prevTimer);
        btn.textContent = '已复制';
        btn.classList.add('is-copied');
        const timer = setTimeout(() => {
          btn.textContent = '复制';
          btn.classList.remove('is-copied');
        }, 1800);
        copyTimers.set(btn, timer);
      });
    });
  });

  // Zoomable figures (images & Mermaid SVGs)
  shell.querySelectorAll('[data-zoomable]').forEach((fig) => {
    fig.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      openLightboxFromEl(fig);
    });
  });
}

function scrollToHeadingById(id) {
  if (!id) return false;
  const target = document.getElementById(id);
  if (!target) return false;
  const headerH = document.querySelector('.site-header-inner')?.offsetHeight || 64;
  const top = target.getBoundingClientRect().top + window.scrollY - (headerH + 20);
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  return true;
}

function keepLinkVisibleInContainer(container, link) {
  if (!container || !link || container.scrollHeight <= container.clientHeight) return;
  const cRect = container.getBoundingClientRect();
  const lRect = link.getBoundingClientRect();
  const relTop = lRect.top - cRect.top;
  const relBottom = lRect.bottom - cRect.top;
  const pad = 28;
  if (relTop < pad) {
    container.scrollTop += relTop - pad;
  } else if (relBottom > container.clientHeight - pad) {
    container.scrollTop += relBottom - (container.clientHeight - pad);
  }
}

function mountTocAndMobileDrawer(shell) {
  const tocNav = shell.querySelector('#toc-nav');
  const progressEl = shell.querySelector('#toc-progress');
  const btnBackTop = shell.querySelector('#btn-back-top');
  const prose = shell.querySelector('#article-prose');
  const sheet = shell.querySelector('.article-sheet');
  const fab = shell.querySelector('#btn-mobile-toc');
  const drawer = shell.querySelector('#mobile-toc-drawer');

  btnBackTop?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  if (fab && drawer) {
    closeMobileToc = () => {
      if (drawer.hidden) return;
      drawer.hidden = true;
      fab.setAttribute('aria-expanded', 'false');
    };
    fab.addEventListener('click', () => {
      const willOpen = drawer.hidden;
      closeHuePopover();
      closeMobileNav();
      drawer.hidden = !willOpen;
      fab.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    drawer.addEventListener('click', (e) => {
      if (e.target.closest('[data-toc-close]')) {
        closeMobileToc();
        return;
      }
      const link = e.target.closest('.toc-link');
      if (link) {
        e.preventDefault();
        const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''));
        closeMobileToc();
        if (scrollToHeadingById(id)) {
          history.replaceState(history.state, '', `#${encodeURIComponent(id)}`);
          currentMountedUrl = window.location.href;
        }
      }
    });
  }

  const desktopLinks = tocNav ? Array.from(tocNav.querySelectorAll('.toc-link')) : [];
  const mobileLinks = drawer ? Array.from(drawer.querySelectorAll('.toc-link')) : [];

  for (const link of desktopLinks) {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''));
      if (scrollToHeadingById(id)) {
        history.replaceState(history.state, '', `#${encodeURIComponent(id)}`);
        currentMountedUrl = window.location.href;
      }
    });
  }

  const entries = desktopLinks
    .map((link) => {
      const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''));
      const heading = id ? document.getElementById(id) : null;
      return heading ? { id, heading, link } : null;
    })
    .filter(Boolean);

  if (!entries.length && !progressEl) return;

  let lastActiveId = '';
  let rafPending = false;

  const updateSpy = () => {
    rafPending = false;

    if (progressEl && (prose || sheet)) {
      const target = prose || sheet;
      const rect = target.getBoundingClientRect();
      const total = Math.max(1, target.offsetHeight - window.innerHeight * 0.65);
      const passed = Math.max(0, window.innerHeight * 0.25 - rect.top);
      const pct = Math.max(0, Math.min(100, Math.round((passed / total) * 100)));
      progressEl.textContent = `${pct}%`;
    }

    if (!entries.length) return;
    const threshold = 112;
    let activeId = entries[0].id;
    for (const item of entries) {
      if (item.heading.getBoundingClientRect().top <= threshold) {
        activeId = item.id;
      } else {
        break;
      }
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
      activeId = entries[entries.length - 1].id;
    }

    if (activeId !== lastActiveId) {
      lastActiveId = activeId;
      for (const item of entries) {
        const active = item.id === activeId;
        item.link.classList.toggle('is-active', active);
        if (active) {
          item.link.setAttribute('aria-current', 'true');
          keepLinkVisibleInContainer(tocNav, item.link);
        } else {
          item.link.removeAttribute('aria-current');
        }
      }
      for (const mLink of mobileLinks) {
        const id = decodeURIComponent((mLink.getAttribute('href') || '').replace(/^#/, ''));
        mLink.classList.toggle('is-active', id === activeId);
      }
    }
  };

  const onScrollOrResize = () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(updateSpy);
  };

  window.addEventListener('scroll', onScrollOrResize, { passive: true });
  window.addEventListener('resize', onScrollOrResize, { passive: true });
  pageCleanups.push(() => {
    window.removeEventListener('scroll', onScrollOrResize);
    window.removeEventListener('resize', onScrollOrResize);
  });
  updateSpy();
}

const OPTICAL_CARD_SELECTOR =
  '.post-card, .profile-card, .sidebar-card, .archive-card, .archive-sheet, .about-card, .taxonomy-card, .not-found-card, .pager-card';
const PROXIMITY_RADIUS = 340;

function mountCardOpticalEffects(shell) {
  if (!supportsFineHover() || prefersReducedMotion()) return;

  const opticalCards = Array.from(shell.querySelectorAll(OPTICAL_CARD_SELECTOR));
  const tiltSet = new Set(shell.querySelectorAll('.post-card, .profile-card'));
  const opticalSet = new Set(opticalCards);
  const haloCards = Array.from(
    new Set([...opticalCards, ...shell.querySelectorAll('.blog-card')])
  );

  const cardStates = new Map();
  const activeProxCards = new Set();
  const cardListeners = [];
  let hoveredHaloCard = null;
  let opticalRafId = 0;
  let proxRafId = 0;
  let hasPointer = false;
  let ptrX = -9999;
  let ptrY = -9999;

  const pushHaloRect = (card) => {
    if (!card || !card.isConnected) {
      ambientStage?.setHoveredCardRect(null);
      return;
    }
    const rect = card.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.bottom < -40 ||
      rect.top > window.innerHeight + 40
    ) {
      ambientStage?.setHoveredCardRect(null);
      return;
    }
    // Skip super-tall article body sheets so reading stays crisp and uncluttered
    if (card.classList.contains('article-sheet') && rect.height > window.innerHeight * 1.25) {
      ambientStage?.setHoveredCardRect(null);
      return;
    }
    const radius = parseFloat(getComputedStyle(card).borderRadius) || 18;
    ambientStage?.setHoveredCardRect({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      radius,
    });
  };

  const stepOptical = () => {
    opticalRafId = 0;
    let needsMore = false;
    for (const [card, st] of cardStates) {
      const k = st.hovering ? 0.22 : 0.14;
      st.mx += (st.tMx - st.mx) * k;
      st.my += (st.tMy - st.my) * k;
      st.spot += (st.tSpot - st.spot) * k;

      card.style.setProperty('--mx', `${st.mx.toFixed(1)}px`);
      card.style.setProperty('--my', `${st.my.toFixed(1)}px`);
      card.style.setProperty('--spot-opacity', st.spot.toFixed(3));

      if (st.isTilt) {
        st.tx += (st.tTx - st.tx) * k;
        st.ty += (st.tTy - st.ty) * k;
        card.style.setProperty('--tilt-x', `${st.tx.toFixed(3)}deg`);
        card.style.setProperty('--tilt-y', `${st.ty.toFixed(3)}deg`);
      }

      const settled =
        !st.hovering &&
        st.spot < 0.008 &&
        (!st.isTilt || (Math.abs(st.tx) < 0.015 && Math.abs(st.ty) < 0.015));
      if (settled) {
        if (st.isTilt) {
          card.style.setProperty('--tilt-x', '0deg');
          card.style.setProperty('--tilt-y', '0deg');
        }
        card.style.setProperty('--spot-opacity', '0');
        cardStates.delete(card);
      } else {
        needsMore = true;
      }
    }
    if (needsMore) {
      opticalRafId = requestAnimationFrame(stepOptical);
    }
  };

  const ensureOpticalLoop = () => {
    if (!opticalRafId) opticalRafId = requestAnimationFrame(stepOptical);
  };

  const getOpticalState = (card, isTilt, initX, initY) => {
    let st = cardStates.get(card);
    if (!st) {
      st = {
        mx: initX,
        my: initY,
        tMx: initX,
        tMy: initY,
        tx: 0,
        ty: 0,
        tTx: 0,
        tTy: 0,
        spot: 0,
        tSpot: 0,
        hovering: false,
        isTilt,
      };
      cardStates.set(card, st);
    }
    return st;
  };

  const updateProximity = () => {
    proxRafId = 0;
    if (!hasPointer) return;
    const vh = window.innerHeight;
    for (const card of opticalCards) {
      if (!card.isConnected || card.hidden || card.style.display === 'none') {
        if (activeProxCards.has(card)) {
          card.style.setProperty('--prox-opacity', '0');
          activeProxCards.delete(card);
        }
        continue;
      }
      const rect = card.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.bottom < -PROXIMITY_RADIUS ||
        rect.top > vh + PROXIMITY_RADIUS
      ) {
        if (activeProxCards.has(card)) {
          card.style.setProperty('--prox-opacity', '0');
          activeProxCards.delete(card);
        }
        continue;
      }
      const dx = ptrX < rect.left ? rect.left - ptrX : ptrX > rect.right ? ptrX - rect.right : 0;
      const dy = ptrY < rect.top ? rect.top - ptrY : ptrY > rect.bottom ? ptrY - rect.bottom : 0;
      const dist = Math.hypot(dx, dy);
      if (dist <= PROXIMITY_RADIUS) {
        const t = 1 - dist / PROXIMITY_RADIUS;
        const opacity = Math.min(1, t * t * (3 - 2 * t) * 0.92 + (dist === 0 ? 0.08 : 0));
        card.style.setProperty('--px', `${(ptrX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--py', `${(ptrY - rect.top).toFixed(1)}px`);
        card.style.setProperty('--prox-opacity', opacity.toFixed(3));
        activeProxCards.add(card);
      } else if (activeProxCards.has(card)) {
        card.style.setProperty('--prox-opacity', '0');
        activeProxCards.delete(card);
      }
    }
  };

  const scheduleProximity = () => {
    if (!proxRafId && hasPointer) {
      proxRafId = requestAnimationFrame(updateProximity);
    }
  };

  const resetAllProximity = () => {
    hasPointer = false;
    if (proxRafId) {
      cancelAnimationFrame(proxRafId);
      proxRafId = 0;
    }
    for (const card of activeProxCards) {
      card.style.setProperty('--prox-opacity', '0');
    }
    activeProxCards.clear();
    for (const st of cardStates.values()) {
      st.hovering = false;
      st.tTx = 0;
      st.tTy = 0;
      st.tSpot = 0;
    }
    if (cardStates.size) ensureOpticalLoop();
    if (hoveredHaloCard) {
      hoveredHaloCard = null;
      ambientStage?.setHoveredCardRect(null);
    }
  };

  for (const card of haloCards) {
    const isOptical = opticalSet.has(card);
    const isTilt = tiltSet.has(card);
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      hoveredHaloCard = card;
      pushHaloRect(card);
      if (!isOptical) return;
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const st = getOpticalState(card, isTilt, px, py);
      if (!st.hovering && st.spot < 0.02) {
        st.mx = px;
        st.my = py;
      }
      st.hovering = true;
      st.tMx = px;
      st.tMy = py;
      st.tSpot = 1.0;
      if (isTilt) {
        const nx = Math.max(0, Math.min(1, px / rect.width));
        const ny = Math.max(0, Math.min(1, py / rect.height));
        // VisionOS physical weight: +-1.5deg X tilt, +-1.8deg Y tilt
        st.tTx = (0.5 - ny) * 3.0;
        st.tTy = (nx - 0.5) * 3.6;
      }
      ensureOpticalLoop();
    };
    const onLeave = () => {
      if (hoveredHaloCard === card) {
        hoveredHaloCard = null;
        ambientStage?.setHoveredCardRect(null);
      }
      if (!isOptical) return;
      const st = cardStates.get(card);
      if (!st) return;
      st.hovering = false;
      st.tTx = 0;
      st.tTy = 0;
      st.tSpot = 0;
      ensureOpticalLoop();
    };
    card.addEventListener('pointerenter', onMove, { passive: true });
    card.addEventListener('pointermove', onMove, { passive: true });
    card.addEventListener('pointerleave', onLeave, { passive: true });
    cardListeners.push({ card, onMove, onLeave });
  }

  const onWindowPointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    hasPointer = true;
    ptrX = e.clientX;
    ptrY = e.clientY;
    scheduleProximity();
  };

  const onViewportChange = () => {
    if (hoveredHaloCard) pushHaloRect(hoveredHaloCard);
    if (hasPointer) scheduleProximity();
  };

  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  window.addEventListener('scroll', onViewportChange, { passive: true });
  window.addEventListener('resize', onViewportChange, { passive: true });
  window.addEventListener('blur', resetAllProximity);
  document.documentElement.addEventListener('pointerleave', resetAllProximity);

  pageCleanups.push(() => {
    if (opticalRafId) cancelAnimationFrame(opticalRafId);
    if (proxRafId) cancelAnimationFrame(proxRafId);
    for (const { card, onMove, onLeave } of cardListeners) {
      card.removeEventListener('pointerenter', onMove);
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerleave', onLeave);
    }
    cardStates.clear();
    activeProxCards.clear();
    hoveredHaloCard = null;
    ambientStage?.setHoveredCardRect(null);
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('scroll', onViewportChange);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('blur', resetAllProximity);
    document.documentElement.removeEventListener('pointerleave', resetAllProximity);
  });
}

function mountMagneticPull(shell) {
  const targets = shell.querySelectorAll('.icon-btn, .profile-links a, .post-card-enter');
  const cleanup = bindMagneticPull(targets, { maxPull: 2.5 });
  pageCleanups.push(cleanup);
}

function mountScrollReveal(shell) {
  if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') return;
  const candidates = Array.from(
    shell.querySelectorAll('.post-card, .sidebar-card, .pager-card, .archive-card, .about-card')
  );
  if (!candidates.length) return;

  const foldY = window.innerHeight * 0.96;
  const belowFold = [];
  for (const el of candidates) {
    if (el.hidden || el.style.display === 'none') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) continue;
    if (rect.top >= foldY) {
      belowFold.push(el);
    }
  }
  if (!belowFold.length) return;

  const timers = new Set();
  for (const el of belowFold) {
    el.classList.add('is-reveal-pending');
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting && entry.boundingClientRect.top >= window.innerHeight) continue;
        const el = entry.target;
        observer.unobserve(el);
        el.classList.remove('is-reveal-pending');
        el.classList.add('is-revealed');
        const t = setTimeout(() => {
          timers.delete(t);
          el.classList.remove('is-revealed');
        }, 420);
        timers.add(t);
      }
    },
    { rootMargin: '0px 0px -36px 0px', threshold: 0.04 }
  );

  for (const el of belowFold) {
    observer.observe(el);
  }

  pageCleanups.push(() => {
    observer.disconnect();
    for (const t of timers) clearTimeout(t);
    timers.clear();
  });
}

function mountReadingProgress(shell, pageType) {
  const bar = document.getElementById('reading-progress');
  if (!bar) return;

  const resetBar = () => {
    bar.classList.remove('is-visible');
    bar.style.setProperty('--read-progress', '0');
  };

  if (pageType !== 'post') {
    resetBar();
    return;
  }

  const target = shell.querySelector('#article-prose') || shell.querySelector('.article-sheet');
  let rafId = 0;

  const updateProgress = () => {
    rafId = 0;
    let progress = 0;
    if (target) {
      const rect = target.getBoundingClientRect();
      const total = Math.max(1, target.offsetHeight - window.innerHeight * 0.65);
      const passed = Math.max(0, window.innerHeight * 0.25 - rect.top);
      progress = Math.max(0, Math.min(1, passed / total));
    } else {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      progress = Math.max(0, Math.min(1, (window.scrollY || 0) / maxScroll));
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
      progress = 1;
    }
    bar.style.setProperty('--read-progress', progress.toFixed(4));
    bar.classList.toggle('is-visible', progress > 0.002 || (window.scrollY || 0) > 16);
  };

  const onScrollOrResize = () => {
    if (!rafId) rafId = requestAnimationFrame(updateProgress);
  };

  window.addEventListener('scroll', onScrollOrResize, { passive: true });
  window.addEventListener('resize', onScrollOrResize, { passive: true });
  updateProgress();

  pageCleanups.push(() => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('scroll', onScrollOrResize);
    window.removeEventListener('resize', onScrollOrResize);
    resetBar();
  });
}

function mountCurrentPage() {
  unmountCurrentPage();
  const shell = document.getElementById('page-shell');
  if (!shell) return;
  const pageType = shell.dataset.pageType || 'home';
  ambientStage?.setPageMode(pageType);
  avatarStage = mountAvatarStage(shell);
  mountTaxonomyFilter(shell);
  mountScrollReveal(shell);
  mountCardOpticalEffects(shell);
  mountMagneticPull(shell);
  mountReadingProgress(shell, pageType);
  mountArticleEnhancements(shell);
  mountTocAndMobileDrawer(shell);
}

function syncActiveNav(targetPathname) {
  const targetNorm = normalizePath(targetPathname);
  document.querySelectorAll('.site-nav a, #mobile-nav-panel a').forEach((a) => {
    try {
      const linkPath = normalizePath(new URL(a.href, window.location.href).pathname);
      const isActive = linkPath === targetNorm;
      a.classList.toggle('is-active', isActive);
      if (isActive) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    } catch {
      // Ignore
    }
  });
  syncNavIndicator(false);
}

function syncHeroFromDoc(doc, { instantHeight = false } = {}) {
  const curHero = document.querySelector('.site-hero');
  const nextHero = doc.querySelector('.site-hero');
  if (!curHero || !nextHero) return;

  const nextVariant = nextHero.dataset.heroVariant || 'compact';
  const shouldSnap = instantHeight && curHero.dataset.heroVariant !== nextVariant;
  if (shouldSnap) {
    curHero.style.transition = 'none';
  }
  curHero.dataset.heroVariant = nextVariant;
  if (shouldSnap) {
    void curHero.offsetHeight;
    curHero.style.transition = '';
  }

  const curOverlay = curHero.querySelector('.hero-overlay');
  const nextOverlay = nextHero.querySelector('.hero-overlay');
  if (curOverlay && nextOverlay) {
    curOverlay.innerHTML = nextOverlay.innerHTML;
  }

  const curWave = curHero.querySelector('.hero-wave');
  const curCredit = curHero.querySelector('.hero-credit');
  const nextCredit = nextHero.querySelector('.hero-credit');
  if (nextCredit) {
    if (curCredit) {
      curCredit.textContent = nextCredit.textContent;
      if (curCredit.parentNode !== curHero) {
        if (curWave) curHero.insertBefore(curCredit, curWave);
        else curHero.appendChild(curCredit);
      }
    } else {
      const imported = document.importNode(nextCredit, true);
      if (curWave) curHero.insertBefore(imported, curWave);
      else curHero.appendChild(imported);
    }
  } else if (curCredit) {
    curCredit.remove();
  }
}

function isSpaEligibleLink(a) {
  if (!a || !a.getAttribute('href')) return false;
  if (a.hasAttribute('download') || a.hasAttribute('data-no-spa')) return false;
  const targetAttr = a.getAttribute('target');
  if (targetAttr && targetAttr !== '_self') return false;
  if ((a.getAttribute('rel') || '').toLowerCase().includes('external')) return false;

  const raw = a.getAttribute('href').trim();
  if (!raw || raw.startsWith('#') || /^(?:mailto:|tel:|javascript:)/i.test(raw)) return false;

  let url;
  try {
    url = new URL(a.href, window.location.href);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin) return false;
  if (/\.(?:xml|json|png|jpe?g|webp|avif|gif|svg|pdf|zip|txt|ico)$/i.test(url.pathname)) {
    return false;
  }
  return true;
}

async function navigateTo(rawUrl, { pushState = true } = {}) {
  let target;
  try {
    target = new URL(rawUrl, window.location.href);
  } catch {
    window.location.href = rawUrl;
    return;
  }

  const current = new URL(currentMountedUrl);
  const samePath = normalizePath(target.pathname) === normalizePath(current.pathname);

  if (samePath && target.search === current.search) {
    currentMountedUrl = target.href;
    if (target.hash) {
      const id = decodeURIComponent(target.hash.slice(1));
      if (scrollToHeadingById(id) && pushState) {
        history.pushState({ url: target.href }, '', target.href);
      }
    } else if (pushState) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return;
  }

  if (samePath && applyTaxonomyFromUrl) {
    closeHuePopover();
    closeMobileNav();
    closeSearchModal();
    if (pushState) {
      history.pushState({ url: target.href }, '', target.href);
    }
    currentMountedUrl = target.href;
    applyTaxonomyFromUrl();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (activeNavAbort) activeNavAbort.abort();
  const controller = new AbortController();
  activeNavAbort = controller;

  let html = '';
  try {
    const res = await fetch(target.href, {
      signal: controller.signal,
      headers: { 'X-Requested-With': 'blog-spa' },
    });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || (ct && !ct.includes('text/html'))) {
      window.location.href = target.href;
      return;
    }
    html = await res.text();
  } catch (err) {
    if (err?.name === 'AbortError') return;
    window.location.href = target.href;
    return;
  }

  if (controller.signal.aborted) return;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const nextShell = doc.getElementById('page-shell');
  const currentShell = document.getElementById('page-shell');
  if (!nextShell || !currentShell) {
    window.location.href = target.href;
    return;
  }

  closeHuePopover();
  closeMobileNav();
  closeMobileToc();
  closeSearchModal();
  closeLightbox();

  await runPageTransition({
    fromShell: currentShell,
    performDomSwap: ({ hicActive = false } = {}) => {
      // Update history FIRST so relative URLs inside nextShell resolve against target.href
      if (pushState) {
        history.pushState({ url: target.href }, '', target.href);
      }
      currentMountedUrl = target.href;
      unmountCurrentPage();
      const liveShell = document.getElementById('page-shell');
      const imported = document.importNode(nextShell, true);
      if (liveShell) liveShell.replaceWith(imported);
      if (doc.title) document.title = doc.title;
      syncHeroFromDoc(doc, { instantHeight: hicActive && canUseHic() });
      syncActiveNav(target.pathname);

      if (target.hash) {
        const id = decodeURIComponent(target.hash.slice(1));
        if (!scrollToHeadingById(id)) {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        }
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }

      mountCurrentPage();
      heroStage?.onRouteChange();
    },
  });
}

function initSpaRouter() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || !isSpaEligibleLink(a)) return;
    e.preventDefault();
    navigateTo(a.href, { pushState: true });
  });

  window.addEventListener('popstate', () => {
    navigateTo(window.location.href, { pushState: false });
  });
}

function initGlobalEsc() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeLightbox();
    closeSearchModal();
    closeHuePopover();
    closeMobileNav();
    closeMobileToc();
  });
}

function boot() {
  initHicDebugHook();
  normalizePersistentChromeUrls();
  ambientStage = mountAmbientStage();
  heroStage = mountHeroStage();
  initNavIndicator();
  initThemeAndHue();
  initMobileNav();
  initSearchModal();
  initLightbox();
  initGlobalEsc();
  initSpaRouter();
  bindMagneticPull(document.querySelectorAll('.site-header .icon-btn'));
  mountCurrentPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
