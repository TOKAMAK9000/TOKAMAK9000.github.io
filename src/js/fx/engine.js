// Unified Public Facade for the TOKAMAK // PRESS 2026 W3C html-in-canvas FX Engine.
// Coordinates all 6 set-pieces, WebGL2 context budget (<= 4), Tier 1 Native / Tier 2 Fallback,
// theme/mode transitions, scroll telemetry, and live minimap synchronization.

import { detectHtmlInCanvas, resolveFxTier } from './capability.js';
import { getActiveContextCount, onContextBudgetChange } from './gl-utils.js';
import { createHeroStage } from './hero-stage.js';
import { createMangaCardsStage } from './manga-cards.js';
import {
  runPageTransition as runPageTransitionImpl,
  runThemeRipple as runThemeRippleImpl,
  cancelActiveTransition,
} from './page-curl.js';
import { createMastheadFx } from './masthead-fx.js';
import { createVnReactorHud } from './vn-reactor-hud.js';
import { createOverdriveLens } from './overdrive-lens.js';

const VALID_MODES = new Set(['cinema', 'overdrive', 'paper']);
const VALID_THEMES = new Set(['paper', 'reactor']);

const state = {
  initialized: false,
  mode: 'cinema',
  theme: 'paper',
  emblemUrl: '',
  onTelemetryChange: null,
  shellEl: null,
  // Mounted stage controllers
  hero: null,
  mangaCards: [],
  masthead: null,
  overdrive: null,
  vnHud: null,
  // Cached telemetry so newly mounted stages hydrate immediately
  lastMinimap: null,
  lastScroll: { progress: 0, velocity: 0 },
  unsubscribeBudget: null,
};

function normalizeMode(mode) {
  return VALID_MODES.has(mode) ? mode : 'cinema';
}

function normalizeTheme(theme) {
  return VALID_THEMES.has(theme) ? theme : 'paper';
}

function resolveEmblemUrl() {
  if (state.emblemUrl) return state.emblemUrl;
  const vnEl = typeof document !== 'undefined' ? document.querySelector('[data-hic-stage="vn-hud"]') : null;
  return vnEl?.dataset?.emblemSrc || '';
}

function computeDrawPasses() {
  let passes = 0;
  if (state.hero) passes += state.hero.drawPasses || 0;
  for (const grid of state.mangaCards) passes += grid.drawPasses || 0;
  if (state.masthead) passes += state.masthead.drawPasses || 0;
  if (state.overdrive) passes += state.overdrive.drawPasses || 0;
  if (state.vnHud) passes += state.vnHud.drawPasses || 0;
  return passes;
}

export function getFxTelemetry() {
  const nativeCaps = detectHtmlInCanvas();
  const tier = resolveFxTier(state.mode);
  const dpr = typeof window !== 'undefined' ? Number((window.devicePixelRatio || 1).toFixed(2)) : 1;
  return {
    tier,
    nativeCaps,
    activeContexts: getActiveContextCount(),
    drawPasses: computeDrawPasses(),
    dpr,
    mode: state.mode,
  };
}

function emitTelemetry() {
  if (typeof state.onTelemetryChange === 'function') {
    try {
      state.onTelemetryChange(getFxTelemetry());
    } catch { /* ignore */ }
  }
}

function mountPersistentVnHud() {
  if (state.mode === 'paper' || state.vnHud || typeof document === 'undefined') return;
  const vnEl = document.querySelector('[data-hic-stage="vn-hud"]');
  if (!vnEl) return;
  const tier = resolveFxTier(state.mode);
  state.vnHud = createVnReactorHud(vnEl, {
    tier,
    mode: state.mode,
    theme: state.theme,
  });
  if (state.vnHud) {
    if (state.lastMinimap) state.vnHud.setMinimapData(state.lastMinimap);
    state.vnHud.setScrollTelemetry(state.lastScroll);
  }
}

function unmountPersistentVnHud() {
  if (state.vnHud) {
    state.vnHud.destroy();
    state.vnHud = null;
  }
}

export function initFxEngine({
  initialMode = 'cinema',
  initialTheme = 'paper',
  emblemUrl = '',
  onTelemetryChange = null,
} = {}) {
  state.mode = normalizeMode(initialMode);
  state.theme = normalizeTheme(initialTheme);
  state.emblemUrl = emblemUrl || '';
  state.onTelemetryChange = typeof onTelemetryChange === 'function' ? onTelemetryChange : null;

  if (!state.unsubscribeBudget) {
    state.unsubscribeBudget = onContextBudgetChange(() => emitTelemetry());
  }

  state.initialized = true;
  if (state.mode !== 'paper') {
    mountPersistentVnHud();
  }

  if (typeof window !== 'undefined') {
    window.__TOKAMAK_FX__ = {
      getFxTelemetry,
      setFxMode,
      setTheme,
      detectHtmlInCanvas,
    };
  }

  emitTelemetry();
  return getFxTelemetry();
}

export function unmountPageFx() {
  if (state.hero) {
    state.hero.destroy();
    state.hero = null;
  }
  for (const grid of state.mangaCards) {
    grid.destroy();
  }
  state.mangaCards = [];
  if (state.masthead) {
    state.masthead.destroy();
    state.masthead = null;
  }
  if (state.overdrive) {
    state.overdrive.destroy();
    state.overdrive = null;
  }
  emitTelemetry();
}

export function mountPageFx(shellEl) {
  unmountPageFx();
  state.shellEl = shellEl || (typeof document !== 'undefined' ? document.querySelector('[data-page-shell]') : null);

  if (state.mode === 'paper' || !state.shellEl) {
    emitTelemetry();
    return;
  }

  const tier = resolveFxTier(state.mode);
  mountPersistentVnHud();

  const heroEl = state.shellEl.querySelector('[data-hic-stage="hero"]');
  if (heroEl) {
    state.hero = createHeroStage(heroEl, {
      tier,
      mode: state.mode,
      theme: state.theme,
    });
  }

  const cardGrids = state.shellEl.querySelectorAll('[data-hic-stage="manga-cards"]');
  cardGrids.forEach((gridEl, index) => {
    const ctrl = createMangaCardsStage(gridEl, {
      tier,
      mode: state.mode,
      theme: state.theme,
      index,
    });
    if (ctrl) state.mangaCards.push(ctrl);
  });

  const mastheadEl = state.shellEl.querySelector('[data-hic-stage="masthead"]');
  if (mastheadEl) {
    state.masthead = createMastheadFx(mastheadEl, {
      tier,
      mode: state.mode,
      theme: state.theme,
    });
  }

  if (state.mode === 'overdrive') {
    const overdriveEl = state.shellEl.querySelector('[data-hic-stage="overdrive"]');
    if (overdriveEl) {
      state.overdrive = createOverdriveLens(overdriveEl, {
        tier,
        theme: state.theme,
      });
    }
  }

  emitTelemetry();
}

export function setFxMode(mode) {
  const nextMode = normalizeMode(mode);
  const prevMode = state.mode;
  if (nextMode === prevMode && state.initialized) {
    emitTelemetry();
    return;
  }
  state.mode = nextMode;

  if (nextMode === 'paper') {
    cancelActiveTransition();
    unmountPageFx();
    unmountPersistentVnHud();
    emitTelemetry();
    return;
  }

  if (prevMode === 'paper') {
    mountPersistentVnHud();
    if (state.shellEl) mountPageFx(state.shellEl);
    emitTelemetry();
    return;
  }

  // Live switch between 'cinema' and 'overdrive' without tearing down existing stages
  const tier = resolveFxTier(nextMode);
  if (state.hero) state.hero.setMode(nextMode);
  for (const grid of state.mangaCards) grid.setMode(nextMode);
  if (state.masthead) state.masthead.setMode(nextMode);
  if (state.vnHud) state.vnHud.setMode(nextMode);

  if (nextMode === 'overdrive') {
    if (!state.overdrive && state.shellEl) {
      const overdriveEl = state.shellEl.querySelector('[data-hic-stage="overdrive"]');
      if (overdriveEl) {
        state.overdrive = createOverdriveLens(overdriveEl, {
          tier,
          theme: state.theme,
        });
      }
    }
  } else if (state.overdrive) {
    state.overdrive.destroy();
    state.overdrive = null;
  }

  emitTelemetry();
}

export function setTheme(theme) {
  const nextTheme = normalizeTheme(theme);
  state.theme = nextTheme;
  if (state.hero) state.hero.setTheme(nextTheme);
  for (const grid of state.mangaCards) grid.setTheme(nextTheme);
  if (state.masthead) state.masthead.setTheme(nextTheme);
  if (state.overdrive) state.overdrive.setTheme(nextTheme);
  if (state.vnHud) state.vnHud.setTheme(nextTheme);
  emitTelemetry();
}

export function runPageTransition({ fromShell, toShell, direction = 'forward', swapDom } = {}) {
  const tier = resolveFxTier(state.mode);
  return runPageTransitionImpl({
    fromShell,
    toShell,
    direction,
    swapDom,
    tier,
    theme: state.theme,
    emblemUrl: resolveEmblemUrl(),
    onBeforeCapture: () => {
      // Unwrap outgoing stages so fromShell captures as crisp semantic DOM
      // and active WebGL2 contexts stay strictly <= 4!
      unmountPageFx();
    },
  });
}

export function runThemeRipple(nextTheme, applyThemeFn) {
  const normalized = normalizeTheme(nextTheme);
  const tier = resolveFxTier(state.mode);
  return runThemeRippleImpl(
    normalized,
    () => {
      if (typeof applyThemeFn === 'function') {
        applyThemeFn(normalized);
      }
      // Re-capture DOM textures one frame after CSS [data-theme] updates
      requestAnimationFrame(() => {
        setTheme(normalized);
      });
    },
    { tier }
  );
}

export function setMinimapData(markers) {
  state.lastMinimap = markers || { headings: [], tables: [], diagrams: [] };
  if (state.vnHud) {
    state.vnHud.setMinimapData(state.lastMinimap);
  }
}

export function setScrollTelemetry({ progress = 0, velocity = 0 } = {}) {
  state.lastScroll = { progress, velocity };
  if (state.vnHud) {
    state.vnHud.setScrollTelemetry(state.lastScroll);
  }
  if (state.overdrive) {
    state.overdrive.setScrollTelemetry(state.lastScroll);
  }
}

export function notifyVnUpdate() {
  if (state.vnHud) {
    state.vnHud.notifyUpdate();
  }
}

export function notifyLayoutChange() {
  if (state.hero) state.hero.notifyUpdate();
  for (const grid of state.mangaCards) grid.notifyLayoutChange();
  if (state.overdrive) state.overdrive.notifyUpdate();
}

export { detectHtmlInCanvas };
