// TOKAMAK // PRESS — Main Application Entrypoint
// Orchestrates Theme/FX state, W3C html-in-canvas FX engine, Hybrid SPA Router,
// Museum-Grade Reading Suite, Homepage Archive Filter/Sort, Telemetry, and Keyboard Ergonomics.

import {
  initFxEngine,
  mountPageFx,
  unmountPageFx,
  setFxMode,
  setTheme,
  runPageTransition,
  runThemeRipple,
  setMinimapData,
  setScrollTelemetry,
  notifyVnUpdate,
  notifyLayoutChange,
  getFxTelemetry,
} from './fx/engine.js';
import { computeSiteRootUrl, resolveSitePath, createRouter } from './router.js';
import { createReaderController } from './reader.js';
import { createVnDirector } from './vn-director.js';

const THEME_KEY = 'tokamak.theme';
const FX_MODE_KEY = 'tokamak.fxMode';
const FX_CYCLE = ['cinema', 'overdrive', 'paper'];

// Canonical issue order (newest -> oldest) and Grok Build series chronological order (I -> IV)
const ISSUE_ORDER = [
  'pac-programmatic-agent-calling',
  'extensible-agent-harness-design-guide',
  'four-agent-harnesses-comparison',
  'how-grok-bot-works',
  'grok-build-04-tool-list-and-subagents',
  'grok-build-03-compact-and-context-reduction',
  'grok-build-02-model-invocation',
  'grok-build-01-three-layer-loops',
];

const GROK_BUILD_SERIES = [
  'grok-build-01-three-layer-loops',
  'grok-build-02-model-invocation',
  'grok-build-03-compact-and-context-reduction',
  'grok-build-04-tool-list-and-subagents',
];

function readInitialTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'paper' || stored === 'reactor') return stored;
  } catch {
    // ignore
  }
  const attr = document.documentElement.dataset.theme;
  return attr === 'reactor' ? 'reactor' : 'paper';
}

function readInitialFxMode() {
  try {
    const param = new URLSearchParams(window.location.search).get('fx');
    if (param && FX_CYCLE.includes(param.toLowerCase())) {
      return param.toLowerCase();
    }
  } catch {
    // ignore
  }
  try {
    const stored = window.localStorage.getItem(FX_MODE_KEY);
    if (stored && FX_CYCLE.includes(stored)) return stored;
  } catch {
    // ignore
  }
  // Honor prefers-reduced-motion ONLY as initial default when no stored preference exists
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'paper';
  }
  return 'cinema';
}

function isEditableTarget(el) {
  if (!(el instanceof Element)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function formatTelemetryString(info) {
  if (!info) return 'RENDERER: INITIALIZING…';
  const dpr = Number(info.dpr || window.devicePixelRatio || 1).toFixed(1).replace(/\.0$/, '');
  const ctx = Number(info.activeContexts ?? 0);
  const passes = Number(info.drawPasses ?? 0);
  if (info.tier === 'paper' || info.mode === 'paper') {
    return `RENDERER: NATIVE DOM [PAPER] · 0 CTX · ${dpr}x DPR`;
  }
  if (info.tier === 'native') {
    return `RENDERER: W3C HTML-IN-CANVAS [NATIVE] · ${ctx} CTX · ${passes} PASS · ${dpr}x DPR`;
  }
  return `RENDERER: WEBGL2 DOM-PROXY [FALLBACK] · ${ctx} CTX · ${passes} PASS · ${dpr}x DPR`;
}

function initApp() {
  const siteRootUrl = computeSiteRootUrl(window.location.href);
  let theme = readInitialTheme();
  let fxMode = readInitialFxMode();
  let homeAbort = null;
  let themeTransitioning = false;
  let lastTelemetry = null;

  function renderTelemetry(info = lastTelemetry || getFxTelemetry()) {
    lastTelemetry = info;
    const text = formatTelemetryString(info);
    document.querySelectorAll('[data-fx-telemetry]').forEach((el) => {
      el.textContent = text;
      el.dataset.tier = info?.tier || 'unknown';
    });
  }

  function syncThemeUI() {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
      const isReactor = theme === 'reactor';
      btn.setAttribute('aria-pressed', isReactor ? 'true' : 'false');
      btn.dataset.themeState = theme;
      const labelEl = btn.querySelector('[data-theme-label]');
      if (labelEl) {
        labelEl.textContent = isReactor ? 'REACTOR ☾' : 'PAPER ☀';
      }
    });
  }

  function syncFxUI() {
    document.documentElement.dataset.fx = fxMode;
    document.querySelectorAll('[data-fx-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-fx-mode') === fxMode;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    });
    document.querySelectorAll('[data-overdrive-banner]').forEach((banner) => {
      const visible = fxMode === 'overdrive';
      banner.hidden = !visible;
      banner.dataset.visible = visible ? 'true' : 'false';
    });
  }

  // Apply initial DOM state before mounting FX engine
  syncThemeUI();
  syncFxUI();

  const vnDirector = createVnDirector({
    notifyVnUpdate,
    getFxMode: () => fxMode,
  });

  let router = null;

  const reader = createReaderController({
    siteRootUrl,
    onNavigate: (url) => router?.navigate(url),
    setMinimapData,
    onHeadingChange: (h) => vnDirector.onHeadingMilestone(h),
    onTableEncounter: (count) => vnDirector.onTableEncounter(count),
    onLayoutChange: () => notifyLayoutChange(),
  });

  function applyFxMode(nextMode, { persist = true, announce = true } = {}) {
    if (!FX_CYCLE.includes(nextMode)) return;
    const changed = nextMode !== fxMode;
    fxMode = nextMode;
    if (persist) {
      try { window.localStorage.setItem(FX_MODE_KEY, fxMode); } catch {}
    }
    syncFxUI();
    setFxMode(fxMode);
    renderTelemetry(getFxTelemetry());
    if (changed && announce) {
      vnDirector.onFxModeChange(fxMode);
    }
  }

  async function toggleTheme() {
    if (themeTransitioning) return;
    const nextTheme = theme === 'paper' ? 'reactor' : 'paper';
    let applied = false;
    const commitTheme = (alsoSyncFx = false) => {
      if (applied) return;
      applied = true;
      theme = nextTheme;
      try { window.localStorage.setItem(THEME_KEY, theme); } catch {}
      syncThemeUI();
      if (alsoSyncFx) setTheme(theme);
    };

    themeTransitioning = true;
    try {
      if (fxMode !== 'paper' && typeof runThemeRipple === 'function') {
        await runThemeRipple(nextTheme, () => commitTheme(false));
      } else {
        commitTheme(true);
      }
    } catch {
      commitTheme(true);
    } finally {
      if (!applied) commitTheme(true);
      themeTransitioning = false;
      renderTelemetry(getFxTelemetry());
      vnDirector.onThemeChange(theme);
    }
  }

  function cycleFxMode() {
    const idx = FX_CYCLE.indexOf(fxMode);
    const next = FX_CYCLE[(idx + 1) % FX_CYCLE.length];
    applyFxMode(next);
  }

  function normalizeTrack(raw) {
    const v = String(raw || '').toLowerCase().trim();
    if (!v || v === 'all') return 'all';
    if (v.includes('grok-build') || v.includes('grok build') || v.includes('chronicle')) return 'grok-build';
    if (v.includes('grok-bot') || v.includes('grok bot') || v.includes('reverse')) return 'grok-bot';
    if (v.includes('harness')) return 'harness-core';
    return v;
  }

  function cardMatchesTrack(card, activeTrack) {
    if (activeTrack === 'all') return true;
    const slug = card.dataset.postSlug || '';
    const cardTrack = normalizeTrack(card.dataset.track || card.dataset.series || '');
    if (cardTrack === activeTrack) return true;
    if (activeTrack === 'grok-build') return slug.startsWith('grok-build-');
    if (activeTrack === 'grok-bot') return slug === 'how-grok-bot-works';
    if (activeTrack === 'harness-core') {
      return (
        slug === 'pac-programmatic-agent-calling' ||
        slug === 'extensible-agent-harness-design-guide' ||
        slug === 'four-agent-harnesses-comparison'
      );
    }
    return false;
  }

  function mountHomeControls(shell) {
    if (homeAbort) {
      homeAbort.abort();
      homeAbort = null;
    }
    if (!shell || shell.dataset.pageType !== 'home') return;

    homeAbort = new AbortController();
    const { signal } = homeAbort;

    const archiveGrid =
      shell.querySelector('[data-archive-grid], #archive-grid, .archive-section .manga-grid') ||
      shell.querySelector('.manga-grid');
    const filterTabs = Array.from(
      shell.querySelectorAll('.filter-tab, [data-filter], [data-filter-track]'),
    );
    const sortBtns = Array.from(
      shell.querySelectorAll('.sort-btn, [data-action="toggle-sort"], [data-sort-toggle], [data-sort]'),
    );
    const chronicleSection = shell.querySelector('.chronicle-section, #chronicle');
    const chronicleGrid = chronicleSection?.querySelector('.chronicle-grid, .manga-grid') || null;
    const chronicleDivider = chronicleSection?.previousElementSibling?.classList.contains('hazard-divider')
      ? chronicleSection.previousElementSibling
      : null;

    let activeFilter = 'all';
    let sortMode = 'newest'; // 'newest' | 'chronological'
    let userToggledSort = false;

    function getCardSortKey(card) {
      const issueNum = Number(String(card.dataset.issue || '').replace(/[^\d]/g, ''));
      if (Number.isFinite(issueNum) && issueNum > 0) return issueNum;
      const dt = Date.parse(card.dataset.date || '');
      return Number.isFinite(dt) ? dt : 0;
    }

    function reorderGridCards(gridEl, descending) {
      if (!gridEl) return [];
      const cards = Array.from(gridEl.querySelectorAll('.manga-card'));
      if (!cards.length) return cards;
      // Preserve Tier 1 hicStage.layoutMirror parent when canvas-engineer reparented cards
      const parentContainer = cards[0].parentElement || gridEl;
      const sorted = [...cards].sort((a, b) => {
        const ka = getCardSortKey(a);
        const kb = getCardSortKey(b);
        return descending ? kb - ka : ka - kb;
      });
      for (const card of sorted) {
        parentContainer.appendChild(card);
      }
      return sorted;
    }

    function applyArchiveState({ notifyFx = true } = {}) {
      filterTabs.forEach((tab) => {
        const val = normalizeTrack(
          tab.getAttribute('data-filter') ||
            tab.getAttribute('data-filter-track') ||
            tab.textContent,
        );
        const active = val === activeFilter;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      sortBtns.forEach((btn) => {
        const explicit = btn.getAttribute('data-sort');
        if (explicit) {
          const active = explicit === sortMode;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        } else {
          btn.dataset.sortState = sortMode;
          const label = btn.querySelector('[data-sort-label]') || btn;
          label.textContent = sortMode === 'newest' ? 'SORT: NEWEST ↓' : 'SORT: CHRONOLOGICAL ↑';
        }
      });

      let mainVisible = 0;
      if (archiveGrid) {
        const sortedMain = reorderGridCards(archiveGrid, sortMode === 'newest');
        for (const card of sortedMain) {
          const match = cardMatchesTrack(card, activeFilter);
          card.hidden = !match;
          card.classList.toggle('is-filtered-out', !match);
          if (match) mainVisible += 1;
        }
        archiveGrid.hidden = mainVisible === 0;
      }

      let chronicleVisible = 0;
      if (chronicleSection) {
        const showChronicle = activeFilter === 'all' || activeFilter === 'grok-build';
        chronicleSection.hidden = !showChronicle;
        if (chronicleDivider) chronicleDivider.hidden = !showChronicle;
        if (chronicleGrid) {
          if (userToggledSort) {
            reorderGridCards(chronicleGrid, sortMode === 'newest');
          }
          const cCards = Array.from(chronicleGrid.querySelectorAll('.manga-card'));
          for (const card of cCards) {
            const match = showChronicle && cardMatchesTrack(card, activeFilter);
            card.hidden = !match;
            card.classList.toggle('is-filtered-out', !match);
            if (match) chronicleVisible += 1;
          }
        }
      }

      const totalVisible = mainVisible + chronicleVisible;
      shell.querySelectorAll('[data-archive-count]').forEach((el) => {
        el.textContent = `${String(totalVisible).padStart(2, '0')} SHOWN`;
      });

      if (notifyFx) {
        window.dispatchEvent(
          new CustomEvent('tokamak:layout-change', {
            detail: { filter: activeFilter, sort: sortMode },
          }),
        );
        // Zero-churn layout sync with manga-cards.js & hero-stage.js
        window.requestAnimationFrame(() => {
          notifyLayoutChange();
          renderTelemetry(getFxTelemetry());
        });
      }
    }

    filterTabs.forEach((tab) => {
      tab.addEventListener(
        'click',
        () => {
          const val = normalizeTrack(
            tab.getAttribute('data-filter') ||
              tab.getAttribute('data-filter-track') ||
              tab.textContent,
          );
          if (val !== activeFilter) {
            activeFilter = val;
            applyArchiveState({ notifyFx: true });
          }
        },
        { signal },
      );
    });

    sortBtns.forEach((btn) => {
      btn.addEventListener(
        'click',
        () => {
          userToggledSort = true;
          const explicit = btn.getAttribute('data-sort');
          sortMode = explicit
            ? explicit === 'chronological'
              ? 'chronological'
              : 'newest'
            : sortMode === 'newest'
              ? 'chronological'
              : 'newest';
          applyArchiveState({ notifyFx: true });
        },
        { signal },
      );
    });

    // Subtle MAKI-9000 dossier remarks when hovering homepage monograph cards
    shell.addEventListener(
      'pointerenter',
      (e) => {
        const target = e.target;
        if (!(target instanceof Element)) return;
        const card = target.closest('.manga-card[data-post-slug]');
        if (card) vnDirector.onCardHover(card.dataset.postSlug);
      },
      { capture: true, signal },
    );
  }

  function navigateAdjacentPost(dir) {
    const shell = document.querySelector('#page-shell, [data-page-shell]');
    if (!shell || shell.dataset.pageType !== 'post') return;

    const sel =
      dir === 'prev'
        ? 'a[data-nav-prev], a[rel="prev"], a[data-nav-dir="prev"]'
        : 'a[data-nav-next], a[rel="next"], a[data-nav-dir="next"]';
    const domLink = shell.querySelector(sel);
    if (domLink?.href) {
      router.navigate(domLink.href, { direction: dir === 'prev' ? 'back' : 'forward' });
      return;
    }

    const slug = shell.dataset.postSlug || '';
    if (!slug) return;

    // Inside Grok Build series, step chronologically I <-> II <-> III <-> IV
    const seriesIdx = GROK_BUILD_SERIES.indexOf(slug);
    if (seriesIdx !== -1) {
      const targetSlug = GROK_BUILD_SERIES[seriesIdx + (dir === 'next' ? 1 : -1)];
      if (targetSlug) {
        router.navigate(resolveSitePath(siteRootUrl, `posts/${targetSlug}/`), {
          direction: dir === 'prev' ? 'back' : 'forward',
        });
      }
      return;
    }

    const idx = ISSUE_ORDER.indexOf(slug);
    if (idx === -1) return;
    const targetSlug = ISSUE_ORDER[idx + (dir === 'next' ? 1 : -1)];
    if (targetSlug) {
      router.navigate(resolveSitePath(siteRootUrl, `posts/${targetSlug}/`), {
        direction: dir === 'prev' ? 'back' : 'forward',
      });
    }
  }

  function mountCurrentPage(shell) {
    const activeShell = shell || document.querySelector('#page-shell, [data-page-shell]');
    if (!activeShell) return;

    const pageType = activeShell.dataset.pageType || 'home';
    const slug = activeShell.dataset.postSlug || '';
    const issueCode =
      activeShell.dataset.issueCode ||
      activeShell.querySelector('[data-issue-code]')?.getAttribute('data-issue-code') ||
      '';

    // Highlight matching topbar nav item
    document.querySelectorAll('.topbar-link').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const isHomeLink = href === siteRootUrl.pathname || href.endsWith('#archive');
      if (pageType === 'home' && isHomeLink && !href.includes('#chronicle') && !href.includes('#colophon')) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    syncThemeUI();
    syncFxUI();
    mountHomeControls(activeShell);
    reader.mount(activeShell);
    vnDirector.setPageContext({ pageType, slug, issueCode });
    mountPageFx(activeShell);
    renderTelemetry(getFxTelemetry());
    pushScrollSnapshot(0);
  }

  // rAF-throttled scroll progress & velocity telemetry
  let scrollRaf = 0;
  let velocityDecayTimer = 0;
  let lastScrollY = window.scrollY;
  let lastScrollTime = performance.now();
  let smoothedVelocity = 0;

  function computeScrollProgress() {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (maxScroll <= 0) return 0;
    return Math.max(0, Math.min(1, window.scrollY / maxScroll));
  }

  function pushScrollSnapshot(velocity) {
    const progress = computeScrollProgress();
    const pctStr = `${(progress * 100).toFixed(2)}%`;
    document.documentElement.style.setProperty('--read-progress', pctStr);
    document.documentElement.style.setProperty('--scroll-progress', progress.toFixed(4));
    const shell = document.querySelector('#page-shell, [data-page-shell]');
    if (shell) {
      shell.style.setProperty('--read-progress', pctStr);
      shell.style.setProperty('--scroll-progress', progress.toFixed(4));
    }
    setScrollTelemetry({ progress, velocity });
    reader.updateReadingProgress(progress);
  }

  function onScroll() {
    if (scrollRaf) return;
    scrollRaf = window.requestAnimationFrame((now) => {
      scrollRaf = 0;
      const y = window.scrollY;
      const dt = Math.max(8, now - lastScrollTime);
      const instantVel = ((y - lastScrollY) / dt) * 1000; // px/sec
      smoothedVelocity = smoothedVelocity * 0.45 + instantVel * 0.55;
      lastScrollY = y;
      lastScrollTime = now;
      pushScrollSnapshot(smoothedVelocity);

      if (velocityDecayTimer) window.clearTimeout(velocityDecayTimer);
      velocityDecayTimer = window.setTimeout(() => {
        velocityDecayTimer = 0;
        smoothedVelocity = 0;
        pushScrollSnapshot(0);
      }, 150);
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => pushScrollSnapshot(0), { passive: true });

  // Global persistent controls (top bar, overdrive banner, footer triggers)
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.closest('[data-action="toggle-theme"]')) {
      e.preventDefault();
      toggleTheme();
      return;
    }

    const fxBtn = target.closest('[data-fx-mode]');
    if (fxBtn) {
      e.preventDefault();
      const mode = fxBtn.getAttribute('data-fx-mode');
      if (mode) applyFxMode(mode);
      return;
    }

    if (
      target.closest('[data-action="exit-overdrive"]') ||
      target.closest('[data-overdrive-banner] button')
    ) {
      e.preventDefault();
      applyFxMode('cinema');
      return;
    }

    if (target.closest('[data-action="open-search"]')) {
      e.preventDefault();
      reader.openSearch();
    }
  });

  // Global keyboard shortcuts (disabled while typing inside inputs/textareas/selects)
  let pendingGChord = false;
  let chordTimer = 0;

  function clearChord() {
    pendingGChord = false;
    if (chordTimer) {
      window.clearTimeout(chordTimer);
      chordTimer = 0;
    }
  }

  document.addEventListener('keydown', (e) => {
    // ⌘K / Ctrl+K toggles instant search command palette from anywhere
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      clearChord();
      reader.toggleSearch();
      return;
    }

    // Lightbox modal takes priority for +, -, 0, 1, 2, 3, Esc when open
    if (reader.handleModalKeyDown(e)) {
      clearChord();
      return;
    }

    if (e.key === 'Escape') {
      clearChord();
      if (reader.closeTopModal()) {
        e.preventDefault();
        return;
      }
      if (fxMode === 'overdrive') {
        e.preventDefault();
        applyFxMode('cinema');
      }
      return;
    }

    if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }
    if (reader.hasOpenModal()) return;

    const key = e.key.toLowerCase();

    if (pendingGChord) {
      clearChord();
      if (key === 'h') {
        e.preventDefault();
        router.goHome();
        return;
      }
      if (key === 't') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: fxMode === 'paper' ? 'auto' : 'smooth' });
        return;
      }
    }

    if (key === 'g') {
      pendingGChord = true;
      chordTimer = window.setTimeout(clearChord, 900);
      return;
    }

    if (e.key === '/') {
      e.preventDefault();
      reader.openSearch();
    } else if (key === 't') {
      e.preventDefault();
      toggleTheme();
    } else if (key === 'o') {
      e.preventDefault();
      cycleFxMode();
    } else if (key === 'm') {
      e.preventDefault();
      vnDirector.toggle();
    } else if (e.key === '[') {
      e.preventDefault();
      navigateAdjacentPost('prev');
    } else if (e.key === ']') {
      e.preventDefault();
      navigateAdjacentPost('next');
    }
  });

  // Boot router, FX engine, VN HUD, and initial page shell
  router = createRouter({
    siteRootUrl,
    runPageTransition,
    unmountPageFx,
    onBeforeSwap: () => {
      reader.closeAllModals();
      reader.unmount();
      if (homeAbort) {
        homeAbort.abort();
        homeAbort = null;
      }
    },
    onRouteChange: (newShell) => {
      lastScrollY = window.scrollY;
      mountCurrentPage(newShell);
    },
    getFxMode: () => fxMode,
  });

  router.start();
  vnDirector.mount(document);

  initFxEngine({
    initialMode: fxMode,
    initialTheme: theme,
    emblemUrl: resolveSitePath(siteRootUrl, 'assets/art/art-emblem-torus.png'),
    onTelemetryChange: renderTelemetry,
  });

  mountCurrentPage(document.querySelector('#page-shell, [data-page-shell]'));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
