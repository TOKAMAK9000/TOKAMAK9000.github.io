// Set-Piece #3: Physical 48x32 Cylindrical Manga Page-Curl & Ink-Dissolve Transition
// + Toroidal Theme Ripple (PAPER <-> REACTOR).
// Tier 1 (Native Chrome 157+/158): transient <canvas content="drawable"> with viewport-sliced
// texElementSubImage2D for outgoing & incoming page shells, 48x32 curl mesh (theta=24deg, R=0.14),
// archival backface + 12% bleed-through + art-emblem-torus.png stamp + fBM ink dissolve.
// Tier 2 (Fallback / ?hic=fallback): crisp WebGL2/Canvas2D diagonal manga ink-slash wipe.

import { getThemePalette } from './capability.js';
import {
  acquireWebGL2Context,
  releaseWebGL2Context,
  createProgram,
  createFullscreenQuadVAO,
  createSubdividedGridMesh,
  createEmptyTexture,
  loadImageTexture,
} from './gl-utils.js';
import { uploadDrawableTexture } from './dom-capture.js';
import {
  FULLSCREEN_VS,
  PAGE_CURL_UNDER_FS,
  PAGE_CURL_VS,
  PAGE_CURL_FS,
  INK_WIPE_FS,
} from './shaders.js';

let activeCancel = null;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutQuart(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

/**
 * Runs a cancelable 680ms manga page-curl transition (Tier 1) or ink-slash wipe (Tier 2).
 */
export function runPageTransition({
  fromShell = null,
  toShell = null,
  direction = 'forward',
  swapDom,
  tier = 'native',
  theme = 'paper',
  emblemUrl = '',
  onBeforeCapture = null,
} = {}) {
  // Cancel any in-flight transition cleanly before starting a new one
  if (typeof activeCancel === 'function') {
    activeCancel();
    activeCancel = null;
  }

  const safeSwap = async () => {
    if (typeof swapDom === 'function') {
      await swapDom();
    }
  };

  if (tier === 'paper' || typeof document === 'undefined' || !document.body) {
    return safeSwap();
  }

  const dirSign = direction === 'back' || direction === 'backward' || direction === -1 ? -1.0 : 1.0;

  if (tier === 'native' && fromShell && toShell) {
    return runNativePageCurl({
      fromShell,
      toShell,
      dirSign,
      safeSwap,
      theme,
      emblemUrl,
      onBeforeCapture,
    });
  }

  return runFallbackInkWipe({
    dirSign,
    safeSwap,
    theme,
    onBeforeCapture,
  });
}

function runNativePageCurl({
  fromShell,
  toShell,
  dirSign,
  safeSwap,
  theme,
  emblemUrl,
  onBeforeCapture,
}) {
  return new Promise((resolve) => {
    let finished = false;
    let swapped = false;
    let rafId = 0;
    let swapTimer = 0;
    let ctxRecord = null;
    let underProg = null;
    let curlProg = null;
    let quadVao = null;
    let curlMesh = null;
    let oldTex = null;
    let newTex = null;
    let emblemTex = null;

    const pal = getThemePalette(theme);
    const oldScrollY = window.scrollY || 0;
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.max(1, Math.round(viewW * dpr));
    const backingH = Math.max(1, Math.round(viewH * dpr));

    if (typeof onBeforeCapture === 'function') {
      try { onBeforeCapture(); } catch { /* ignore */ }
    }

    const topbarH = Math.round(document.querySelector('.topbar')?.getBoundingClientRect().height || 56);
    const fromRect = fromShell.getBoundingClientRect();
    const oldTranslateY = Number.isFinite(fromRect.top) ? Math.round(fromRect.top) : topbarH - oldScrollY;
    const newTranslateY = topbarH;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('content', 'drawable');
    canvas.className = 'transition-hic-canvas';
    canvas.width = backingW;
    canvas.height = backingH;
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:9500;pointer-events:none;display:block;';

    const makeSlot = (node, bgHex, translateY = 0) => {
      const slot = document.createElement('div');
      slot.setAttribute('drawable', '');
      slot.setAttribute('inert', '');
      slot.setAttribute('aria-hidden', 'true');
      slot.style.cssText =
        `position:absolute;top:0;left:0;width:${viewW}px;height:${viewH}px;max-height:${viewH}px;background:${bgHex};overflow:hidden;contain:strict;box-sizing:border-box;pointer-events:none;`;

      const inner = document.createElement('div');
      inner.style.cssText =
        `position:absolute;top:0;left:0;width:${viewW}px;transform:translate3d(0,${translateY}px,0);box-sizing:border-box;pointer-events:none;`;

      const clone = node.cloneNode(true);
      clone.removeAttribute('id');
      clone.removeAttribute('drawable');
      clone.querySelectorAll('canvas').forEach((el) => el.remove());
      clone.querySelectorAll('[drawable]').forEach((el) => el.removeAttribute('drawable'));
      clone.querySelectorAll('[data-hic-active]').forEach((el) => el.removeAttribute('data-hic-active'));
      inner.appendChild(clone);
      slot.appendChild(inner);
      return slot;
    };

    const oldSlot = makeSlot(fromShell, pal.hex.bg, oldTranslateY);
    const newSlot = makeSlot(toShell, pal.hex.bg, newTranslateY);
    canvas.appendChild(oldSlot);
    canvas.appendChild(newSlot);
    document.body.appendChild(canvas);

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (swapTimer) clearTimeout(swapTimer);
      canvas.onpaint = null;
      const gl = ctxRecord?.gl;
      if (gl) {
        if (underProg) underProg.destroy();
        if (curlProg) curlProg.destroy();
        if (quadVao) quadVao.destroy();
        if (curlMesh) curlMesh.destroy();
        if (oldTex) gl.deleteTexture(oldTex.texture);
        if (newTex) gl.deleteTexture(newTex.texture);
        if (emblemTex) emblemTex.destroy();
      }
      if (ctxRecord) {
        releaseWebGL2Context(ctxRecord);
        ctxRecord = null;
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (activeCancel === cancel) activeCancel = null;
    };

    const cancel = () => {
      cleanup();
      if (!swapped) {
        swapped = true;
        Promise.resolve(safeSwap()).finally(() => resolve());
      } else {
        resolve();
      }
    };
    activeCancel = cancel;

    ctxRecord = acquireWebGL2Context(canvas, 'page-curl', {
      priority: 10,
      alpha: true,
      antialias: true,
    });
    const gl = ctxRecord?.gl;
    if (!gl) {
      cleanup();
      Promise.resolve(safeSwap()).finally(() => resolve());
      return;
    }

    underProg = createProgram(gl, FULLSCREEN_VS, PAGE_CURL_UNDER_FS);
    curlProg = createProgram(gl, PAGE_CURL_VS, PAGE_CURL_FS);
    quadVao = createFullscreenQuadVAO(gl);
    curlMesh = createSubdividedGridMesh(gl, 48, 32);
    oldTex = createEmptyTexture(gl, true);
    newTex = createEmptyTexture(gl, true);
    emblemTex = loadImageTexture(gl, emblemUrl, null, [0.945, 0.918, 0.855]); // #F1EADA

    if (!underProg || !curlProg) {
      cleanup();
      Promise.resolve(safeSwap()).finally(() => resolve());
      return;
    }

    let captured = false;
    let hasOld = false;
    let hasNew = false;

    const startCurlAnimation = () => {
      const animStart = performance.now();
      const duration = 680;

      const step = () => {
        if (finished) return;
        const raw = (performance.now() - animStart) / duration;
        if (raw >= 1.0) {
          cleanup();
          resolve();
          return;
        }
        const progress = easeInOutQuart(raw);
        gl.viewport(0, 0, backingW, backingH);
        gl.disable(gl.DEPTH_TEST);
        gl.clearColor(pal.bg[0], pal.bg[1], pal.bg[2], 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        // Pass 1: Incoming page underneath + cast drop shadow from lifted curling sheet
        gl.disable(gl.BLEND);
        underProg.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, newTex.texture);
        underProg.set1i('uNewPageTex', 0);
        underProg.set1f('uHasNewTex', hasNew ? 1.0 : 0.0);
        underProg.set1f('uProgress', progress);
        underProg.set1f('uDirection', dirSign);
        underProg.set3fv('uBgColor', pal.bg);
        underProg.set3fv('uInkColor', pal.ink);
        underProg.set3fv('uVermilion', pal.vermilion);
        quadVao.draw();

        // Pass 2: 48x32 cylindrical curled outgoing sheet + archival backface + ex-libris seal + fBM ink dissolve
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        curlProg.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, oldTex.texture);
        curlProg.set1i('uOldPageTex', 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, emblemTex.texture);
        curlProg.set1i('uEmblemTex', 1);
        curlProg.set1f('uHasOldTex', hasOld ? 1.0 : 0.0);
        curlProg.set1f('uHasEmblem', emblemTex.loaded ? 1.0 : 0.0);
        curlProg.set1f('uProgress', progress);
        curlProg.set1f('uDirection', dirSign);
        curlProg.set1f('uAspect', backingW / Math.max(1, backingH));
        curlProg.set2f('uResolution', backingW, backingH);
        curlProg.set3fv('uPaperColor', pal.surface);
        curlProg.set3fv('uInkColor', pal.ink);
        curlProg.set3fv('uVermilion', pal.vermilion);
        curlProg.set3fv('uAmber', pal.amber);
        curlProg.set3fv('uEmblemKey', emblemTex.keyColor);
        curlMesh.draw();

        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    };

    // Wait for first onpaint before invoking texElementSubImage2D (Chrome 158 mandatory rule!)
    const safetyTimer = setTimeout(() => {
      if (!captured && !finished) {
        captured = true;
        if (!swapped) {
          swapped = true;
          Promise.resolve(safeSwap()).catch(() => {});
        }
        startCurlAnimation();
      }
    }, 180);

    canvas.onpaint = () => {
      if (captured || finished) return;
      captured = true;
      clearTimeout(safetyTimer);
      canvas.onpaint = null;

      try {
        const oldDef = canvas.getElementImageDefaultSize(oldSlot);
        const capW = Math.max(1, Math.min(oldDef.width, canvas.width));
        const capH = Math.max(1, Math.min(oldDef.height, canvas.height));
        const oldSlice = uploadDrawableTexture(gl, canvas, oldSlot, oldTex, {
          sx: 0,
          sy: 0,
          swidth: capW,
          sheight: capH,
          width: backingW,
          height: backingH,
        });
        hasOld = Boolean(oldSlice);
      } catch {
        hasOld = false;
      }

      try {
        const newDef = canvas.getElementImageDefaultSize(newSlot);
        const capW = Math.max(1, Math.min(newDef.width, canvas.width));
        const capH = Math.max(1, Math.min(newDef.height, canvas.height));
        const newSlice = uploadDrawableTexture(gl, canvas, newSlot, newTex, {
          sx: 0,
          sy: 0,
          swidth: capW,
          sheight: capH,
          width: backingW,
          height: backingH,
        });
        hasNew = Boolean(newSlice);
      } catch {
        hasNew = false;
      }

      // Defer ALL DOM removals & live shell swap OUTSIDE Blink's synchronous `onpaint`
      // lifecycle phase — mutating #page-shell or clamping deep scrollY inside `onpaint`
      // triggers a Chrome 158 renderer crash on 48k+ articles!
      swapTimer = setTimeout(() => {
        swapTimer = 0;
        if (finished) return;
        if (oldSlot.parentNode) oldSlot.parentNode.removeChild(oldSlot);
        if (newSlot.parentNode) newSlot.parentNode.removeChild(newSlot);
        if (!swapped) {
          swapped = true;
          Promise.resolve().then(() => safeSwap()).catch(() => {});
        }
      }, 0);

      startCurlAnimation();
    };

    try {
      canvas.requestPaint();
    } catch {
      clearTimeout(safetyTimer);
      cleanup();
      Promise.resolve(safeSwap()).finally(() => resolve());
    }
  });
}

function runFallbackInkWipe({ dirSign, safeSwap, theme, onBeforeCapture }) {
  return new Promise((resolve) => {
    let finished = false;
    let swapped = false;
    let rafId = 0;
    let ctxRecord = null;
    let prog = null;
    let quadVao = null;

    if (typeof onBeforeCapture === 'function') {
      try { onBeforeCapture(); } catch { /* ignore */ }
    }

    const pal = getThemePalette(theme);
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.max(1, Math.round(viewW * dpr));
    const backingH = Math.max(1, Math.round(viewH * dpr));

    const canvas = document.createElement('canvas');
    canvas.className = 'transition-ink-canvas';
    canvas.width = backingW;
    canvas.height = backingH;
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:9500;pointer-events:none;display:block;';
    document.body.appendChild(canvas);

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      const gl = ctxRecord?.gl;
      if (gl) {
        if (prog) prog.destroy();
        if (quadVao) quadVao.destroy();
      }
      if (ctxRecord) {
        releaseWebGL2Context(ctxRecord);
        ctxRecord = null;
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (activeCancel === cancel) activeCancel = null;
    };

    const cancel = () => {
      cleanup();
      if (!swapped) {
        swapped = true;
        Promise.resolve(safeSwap()).finally(() => resolve());
      } else {
        resolve();
      }
    };
    activeCancel = cancel;

    ctxRecord = acquireWebGL2Context(canvas, 'page-wipe', { priority: 10, alpha: true, antialias: true });
    const gl = ctxRecord?.gl;
    if (gl) {
      prog = createProgram(gl, FULLSCREEN_VS, INK_WIPE_FS);
      quadVao = createFullscreenQuadVAO(gl);
    }
    const ctx2d = !gl || !prog ? canvas.getContext('2d') : null;

    const animStart = performance.now();
    const duration = 560;

    const step = () => {
      if (finished) return;
      const raw = (performance.now() - animStart) / duration;
      if (raw >= 0.44 && !swapped) {
        swapped = true;
        Promise.resolve(safeSwap()).catch(() => {});
      }
      if (raw >= 1.0) {
        cleanup();
        resolve();
        return;
      }
      const p = easeOutCubic(raw);
      if (gl && prog && quadVao) {
        gl.viewport(0, 0, backingW, backingH);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        prog.use();
        prog.set1f('uProgress', p);
        prog.set1f('uDirection', dirSign);
        prog.set1f('uVariant', 0.0);
        prog.set2f('uResolution', backingW, backingH);
        prog.set3fv('uBgColor', pal.bg);
        prog.set3fv('uInkColor', pal.ink);
        prog.set3fv('uVermilion', pal.vermilion);
        prog.set3fv('uAmber', pal.amber);
        quadVao.draw();
      } else if (ctx2d) {
        ctx2d.clearRect(0, 0, backingW, backingH);
        const lead = p * (backingW * 1.45);
        const trail = Math.max(0, (p - 0.42) * (backingW * 1.45));
        ctx2d.save();
        ctx2d.fillStyle = pal.hex.ink;
        ctx2d.beginPath();
        if (dirSign >= 0) {
          ctx2d.moveTo(trail, 0);
          ctx2d.lineTo(lead, 0);
          ctx2d.lineTo(lead - backingH * 0.35, backingH);
          ctx2d.lineTo(trail - backingH * 0.35, backingH);
        } else {
          ctx2d.moveTo(backingW - trail, 0);
          ctx2d.lineTo(backingW - lead, 0);
          ctx2d.lineTo(backingW - lead + backingH * 0.35, backingH);
          ctx2d.lineTo(backingW - trail + backingH * 0.35, backingH);
        }
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.strokeStyle = pal.hex.vermilion;
        ctx2d.lineWidth = Math.max(4, 6 * dpr);
        ctx2d.stroke();
        ctx2d.restore();
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  });
}

/**
 * Toroidal Plasma Ink-Iris Ripple for PAPER <-> REACTOR theme toggles.
 * Uses zero extra WebGL2 contexts so active budget stays strictly <= 4!
 */
export function runThemeRipple(nextTheme, applyThemeFn, { tier = 'native' } = {}) {
  const apply = () => {
    if (typeof applyThemeFn === 'function') applyThemeFn(nextTheme);
  };
  if (tier === 'paper' || typeof document === 'undefined' || !document.body) {
    apply();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const pal = getThemePalette(nextTheme);
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement('canvas');
    canvas.className = 'theme-ripple-canvas';
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:9400;pointer-events:none;display:block;';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      apply();
      resolve();
      return;
    }

    const ox = canvas.width * 0.86;
    const oy = Math.round(28 * dpr);
    const maxR = Math.hypot(canvas.width, canvas.height) * 1.08;
    const start = performance.now();
    const duration = 460;
    let applied = false;

    const tick = () => {
      const raw = (performance.now() - start) / duration;
      if (raw >= 0.24 && !applied) {
        applied = true;
        apply();
      }
      if (raw >= 1.0) {
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        resolve();
        return;
      }
      const p = easeOutCubic(raw);
      const r = p * maxR;
      const alpha = 1 - Math.max(0, (raw - 0.65) / 0.35);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      // Outer plasma-amber ring
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(2, r), 0, Math.PI * 2);
      ctx.strokeStyle = pal.hex.amber;
      ctx.lineWidth = Math.max(3, 18 * dpr * (1 - p * 0.65));
      ctx.stroke();

      // Inner vermilion drafting registration ring
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1, r * 0.92), 0, Math.PI * 2);
      ctx.strokeStyle = pal.hex.vermilion;
      ctx.lineWidth = Math.max(2, 5 * dpr);
      ctx.setLineDash([16 * dpr, 10 * dpr]);
      ctx.stroke();
      ctx.restore();

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export function cancelActiveTransition() {
  if (typeof activeCancel === 'function') {
    activeCancel();
    activeCancel = null;
  }
}
