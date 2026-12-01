// Set-Piece #4: Live html-in-canvas Article Chapter Masthead (Monogatari / EVA Title-Card Reveal).
// Tier 1 (Native Chrome 157+/158): <canvas content="drawable"> + texElementSubImage2D + updateElementGeometry.
// 900ms horizontal vermilion/sumi Venetian ink-slit reveal + 12fps 3-step sakuga chromatic snap -> 1:1 sharp text
// + subtle idle cel-refraction ribbon strictly across top rule / issue serial stamp.
// Tier 2 (Fallback / ?hic=fallback): Live DOM visible in-place + crisp synchronized Canvas2D ink-slit & top ribbon.

import { getThemePalette } from './capability.js';
import {
  acquireWebGL2Context,
  releaseWebGL2Context,
  createProgram,
  createFullscreenQuadVAO,
  createEmptyTexture,
} from './gl-utils.js';
import {
  mountDrawableStage,
  uploadDrawableTexture,
  syncElementGeometry,
  ensureSvgInkFilter,
} from './dom-capture.js';
import { FULLSCREEN_VS, MASTHEAD_FS } from './shaders.js';

const INTRO_DURATION_MS = 900;

export function createMastheadFx(stageEl, { tier = 'native', mode = 'cinema', theme = 'paper' } = {}) {
  if (!stageEl) return null;
  const drawableEl = stageEl.querySelector('[data-hic-drawable]');
  if (!drawableEl) return null;

  let currentTheme = theme;
  let currentMode = mode;
  let destroyed = false;
  let inView = true;
  let ctxRecord = null;
  let hicStage = null;
  let prog = null;
  let quadVao = null;
  let domTexSlot = null;
  let fallbackCanvas = null;
  let fallbackCtx = null;
  let fallbackRo = null;
  let rafId = 0;

  let startTime = performance.now();
  let mouseX = 0.25;
  let mouseY = 0.85;
  let pointerInside = false;

  const isNative = tier === 'native';
  if (!isNative) ensureSvgInkFilter();

  function initGl(gl) {
    prog = createProgram(gl, FULLSCREEN_VS, MASTHEAD_FS);
    quadVao = createFullscreenQuadVAO(gl);
    domTexSlot = createEmptyTexture(gl, true);
  }

  function disposeGl() {
    const gl = ctxRecord?.gl;
    if (gl) {
      if (prog) prog.destroy();
      if (quadVao) quadVao.destroy();
      if (domTexSlot) gl.deleteTexture(domTexSlot.texture);
    }
    prog = quadVao = domTexSlot = null;
    if (ctxRecord) {
      releaseWebGL2Context(ctxRecord);
      ctxRecord = null;
    }
  }

  function ensureGl(canvas) {
    if (ctxRecord && !ctxRecord.released) return ctxRecord.gl;
    ctxRecord = acquireWebGL2Context(canvas, 'masthead-fx', {
      priority: 3,
      alpha: true,
      antialias: true,
      onEvict: () => {
        prog = quadVao = domTexSlot = null;
      },
    });
    if (ctxRecord?.gl) initGl(ctxRecord.gl);
    return ctxRecord?.gl || null;
  }

  function renderNative({ canvas, backingWidth, backingHeight, requestPaint }) {
    if (destroyed) return;
    const gl = ensureGl(canvas);
    if (!gl || !prog || !quadVao || !domTexSlot) return;

    const now = performance.now();
    const elapsedMs = now - startTime;
    const intro = Math.min(1.0, elapsedMs / INTRO_DURATION_MS);
    const elapsedSec = elapsedMs / 1000;

    // 1:1 hit-testing sync so links, breadcrumbs, and title selection work natively
    syncElementGeometry(canvas, drawableEl, {
      canvasTransform: new DOMMatrix(),
      preserveHitTestOrder: true,
    });

    const uploaded = uploadDrawableTexture(gl, canvas, drawableEl, domTexSlot);
    if (!uploaded) {
      if (inView && !destroyed) requestPaint();
      return;
    }

    const pal = getThemePalette(currentTheme);
    gl.viewport(0, 0, backingWidth, backingHeight);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    prog.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, domTexSlot.texture);
    prog.set1i('uDomTex', 0);
    prog.set2f('uResolution', backingWidth, backingHeight);
    prog.set2f('uMouse', mouseX, mouseY);
    prog.set1f('uIntro', intro);
    prog.set1f('uTime', elapsedSec);
    prog.set1f('uIsDark', pal.isDark);
    prog.set3fv('uBgColor', pal.bg);
    prog.set3fv('uInkColor', pal.ink);
    prog.set3fv('uVermilion', pal.vermilion);
    prog.set3fv('uAmber', pal.amber);
    quadVao.draw();

    // Animate at 60fps during intro or while hovered/overdrive; gentle idle top ribbon while visible
    if (inView && !destroyed) {
      if (intro < 1.0 || pointerInside || currentMode === 'overdrive') {
        requestPaint();
      } else {
        // Low-overhead idle cadence (~20fps) for subtle top rule cel ribbon
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!destroyed && inView && hicStage) hicStage.requestPaint();
        });
      }
    }
  }

  function renderFallback() {
    rafId = 0;
    if (destroyed || !inView || !fallbackCanvas || !fallbackCtx) return;
    const now = performance.now();
    const elapsedMs = now - startTime;
    const intro = Math.min(1.0, elapsedMs / INTRO_DURATION_MS);
    const w = fallbackCanvas.width;
    const h = fallbackCanvas.height;
    const pal = getThemePalette(currentTheme);

    fallbackCtx.clearRect(0, 0, w, h);

    if (intro < 0.62) {
      // Venetian vermilion/sumi ink-slit reveal bars
      const bands = 8;
      const bandH = h / bands;
      const p = Math.min(1, intro / 0.56);
      for (let i = 0; i < bands; i++) {
        const stagger = Math.max(0, Math.min(1, p * 1.35 - (i / bands) * 0.35));
        const closed = 1 - stagger;
        if (closed > 0.01) {
          fallbackCtx.fillStyle = i % 2 === 0 ? pal.hex.ink : pal.hex.vermilion;
          fallbackCtx.fillRect(0, i * bandH, w, bandH * closed);
        }
      }
    }

    if (intro >= 0.42 && intro < 0.92) {
      // 12fps 3-step chromatic snap on live DOM via inline SVG filter
      const step = Math.floor(((intro - 0.42) / 0.5) * 3);
      drawableEl.style.filter = step < 2 ? 'url(#tokamak-ink-chromatic)' : '';
    } else if (intro >= 0.92) {
      drawableEl.style.filter = '';
      // Subtle idle cel-refraction ribbon strictly across top 16% rule / issue stamp
      const topH = Math.max(4, h * 0.16);
      const sweep = ((elapsedMs / 1000) * 0.14 + mouseX * 0.35) % 1;
      const cx = sweep * w;
      const grad = fallbackCtx.createLinearGradient(cx - w * 0.14, 0, cx + w * 0.14, 0);
      grad.addColorStop(0, 'rgba(224,120,0,0)');
      grad.addColorStop(0.5, currentTheme === 'reactor' ? 'rgba(255,160,26,0.22)' : 'rgba(217,43,43,0.18)');
      grad.addColorStop(1, 'rgba(224,120,0,0)');
      fallbackCtx.fillStyle = grad;
      fallbackCtx.fillRect(0, 0, w, topH);
    }

    if (inView && !destroyed) {
      rafId = requestAnimationFrame(renderFallback);
    }
  }

  const onPointerMove = (e) => {
    const r = stageEl.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return;
    pointerInside = true;
    mouseX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    mouseY = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    if (isNative && hicStage) hicStage.requestPaint();
  };
  const onPointerLeave = () => {
    pointerInside = false;
  };
  stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
  stageEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

  const io = new IntersectionObserver((entries) => {
    inView = Boolean(entries[0]?.isIntersecting);
    if (inView && !destroyed) {
      if (isNative && hicStage) hicStage.requestPaint();
      else if (!isNative && !rafId) rafId = requestAnimationFrame(renderFallback);
    }
  }, { rootMargin: '80px 0px' });
  io.observe(stageEl);

  if (isNative) {
    hicStage = mountDrawableStage({
      stageEl,
      drawables: [drawableEl],
      canvasClass: 'masthead-hic-canvas',
      onPaint: renderNative,
    });
  } else {
    stageEl.dataset.hicActive = 'fallback';
    if (getComputedStyle(stageEl).position === 'static') {
      stageEl.style.position = 'relative';
    }
    fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.className = 'masthead-fallback-canvas';
    fallbackCanvas.setAttribute('aria-hidden', 'true');
    fallbackCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;display:block;';
    stageEl.appendChild(fallbackCanvas);
    fallbackCtx = fallbackCanvas.getContext('2d');
    fallbackRo = new ResizeObserver(() => {
      if (destroyed || !fallbackCanvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      fallbackCanvas.width = Math.max(1, Math.round(stageEl.clientWidth * dpr));
      fallbackCanvas.height = Math.max(1, Math.round(stageEl.clientHeight * dpr));
    });
    fallbackRo.observe(stageEl);
    rafId = requestAnimationFrame(renderFallback);
  }

  return {
    get drawPasses() { return isNative ? 1 : 0; },
    setTheme(nextTheme) {
      currentTheme = nextTheme;
      if (hicStage) hicStage.requestPaint();
    },
    setMode(nextMode) {
      currentMode = nextMode;
      if (hicStage) hicStage.requestPaint();
    },
    replayIntro() {
      startTime = performance.now();
      if (isNative && hicStage) hicStage.requestPaint();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      io.disconnect();
      if (fallbackRo) fallbackRo.disconnect();
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      drawableEl.style.filter = '';
      disposeGl();
      if (hicStage) {
        hicStage.unmount();
        hicStage = null;
      }
      if (fallbackCanvas && fallbackCanvas.parentNode) {
        fallbackCanvas.parentNode.removeChild(fallbackCanvas);
      }
      delete stageEl.dataset.hicActive;
    },
  };
}
