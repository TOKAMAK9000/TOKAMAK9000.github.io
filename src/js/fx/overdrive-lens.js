// Set-Piece #6: Opt-in Full-Page OVERDRIVE html-in-canvas Shader Lens.
// ONLY active when mode === 'overdrive'!
// Tier 1 (Native Chrome 157+/158): Sticky viewport-sized <canvas content="drawable"> using
// WebGLCopyElementImageConfig sub-rect slicing:
//   gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, articleEl, { sx, sy, swidth, sheight, width, height })
// so even 48,117-char VOL.06 (>16,384px tall) renders cleanly at 60fps with ZERO MAX_TEXTURE_SIZE overflow
// and 1:1 updateElementGeometry hit-testing!
// Tier 2 (Fallback / ?hic=fallback): Live article DOM visible in-place + toroidal clarity reticle & speedlines overlay.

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
} from './dom-capture.js';
import { FULLSCREEN_VS, OVERDRIVE_LENS_FS } from './shaders.js';

const LOUPE_RADIUS_CSS = 190;
const STICKY_TOP_PX = 56;

export function createOverdriveLens(stageEl, { tier = 'native', theme = 'paper' } = {}) {
  if (!stageEl) return null;
  const drawableEl = stageEl.querySelector('[data-hic-drawable]');
  if (!drawableEl) return null;

  let currentTheme = theme;
  let destroyed = false;
  let ctxRecord = null;
  let hicStage = null;
  let prog = null;
  let quadVao = null;
  let sliceTexSlot = null;
  let fallbackCanvas = null;
  let fallbackCtx = null;
  let rafId = 0;

  let startTime = performance.now();
  let pointerClientX = window.innerWidth * 0.5;
  let pointerClientY = window.innerHeight * 0.45;
  let scrollVel = 0;
  let targetScrollVel = 0;

  const isNative = tier === 'native';
  const savedDrawableBg = drawableEl.style.backgroundColor;

  // Ensure lazy article diagrams load eagerly into the Overdrive WebGL2 texture
  const articleImgs = stageEl.querySelectorAll('img');
  for (const img of articleImgs) {
    if (img.loading === 'lazy') img.loading = 'eager';
  }

  function applyDrawableSurfaceBg() {
    if (!isNative) return;
    const pal = getThemePalette(currentTheme);
    drawableEl.style.backgroundColor = pal.hex.surface;
  }
  applyDrawableSurfaceBg();

  function initGl(gl) {
    prog = createProgram(gl, FULLSCREEN_VS, OVERDRIVE_LENS_FS);
    quadVao = createFullscreenQuadVAO(gl);
    sliceTexSlot = createEmptyTexture(gl, true);
  }

  function disposeGl() {
    const gl = ctxRecord?.gl;
    if (gl) {
      if (prog) prog.destroy();
      if (quadVao) quadVao.destroy();
      if (sliceTexSlot) gl.deleteTexture(sliceTexSlot.texture);
    }
    prog = quadVao = sliceTexSlot = null;
    if (ctxRecord) {
      releaseWebGL2Context(ctxRecord);
      ctxRecord = null;
    }
  }

  function ensureGl(canvas) {
    if (ctxRecord && !ctxRecord.released) return ctxRecord.gl;
    ctxRecord = acquireWebGL2Context(canvas, 'overdrive-lens', {
      priority: 4,
      alpha: false,
      antialias: true,
      onEvict: () => {
        prog = quadVao = sliceTexSlot = null;
      },
    });
    if (ctxRecord?.gl) initGl(ctxRecord.gl);
    return ctxRecord?.gl || null;
  }

  function renderNative({ canvas, backingWidth, backingHeight, cssWidth, cssHeight, requestPaint }) {
    if (destroyed) return;
    const gl = ensureGl(canvas);
    if (!gl || !prog || !quadVao || !sliceTexSlot) return;

    const now = performance.now();
    const elapsed = (now - startTime) / 1000;
    scrollVel += (targetScrollVel - scrollVel) * 0.2;
    targetScrollVel *= 0.86;

    const canvasRect = canvas.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();
    // Exact CSS px scrolled past top of article sheet into sticky viewport canvas
    const scrollOffsetCss = Math.max(0, canvasRect.top - stageRect.top);

    // 1:1 hit-testing sync for all links, table buttons, code copy buttons & text selection
    syncElementGeometry(canvas, drawableEl, {
      canvasTransform: new DOMMatrix().translate(0, -scrollOffsetCss),
      preserveHitTestOrder: true,
    });

    // Compute exact backing-pixel viewport slice so 48,117-char VOL.06 never exceeds MAX_TEXTURE_SIZE!
    let defSize;
    try {
      defSize = canvas.getElementImageDefaultSize(drawableEl);
    } catch {
      return;
    }
    if (!defSize || defSize.width <= 0 || defSize.height <= 0) return;

    const cssFullW = Math.max(1, drawableEl.offsetWidth || cssWidth);
    const cssFullH = Math.max(1, drawableEl.scrollHeight || drawableEl.offsetHeight || cssHeight);
    const scaleX = defSize.width / cssFullW;
    const scaleY = defSize.height / cssFullH;

    const sy = Math.max(0, Math.min(Math.max(0, defSize.height - 1), scrollOffsetCss * scaleY));
    const swidth = Math.max(1, Math.min(defSize.width, backingWidth));
    const sheight = Math.max(1, Math.min(defSize.height - sy, backingHeight));
    const sliceW = Math.max(1, Math.min(backingWidth, Math.ceil(swidth)));
    const sliceH = Math.max(1, Math.min(backingHeight, Math.ceil(sheight)));

    const uploaded = uploadDrawableTexture(gl, canvas, drawableEl, sliceTexSlot, {
      sx: 0,
      sy,
      swidth,
      sheight,
      width: sliceW,
      height: sliceH,
    });
    if (!uploaded) return;

    const pal = getThemePalette(currentTheme);
    const dprX = backingWidth / Math.max(1, canvasRect.width);
    const dprY = backingHeight / Math.max(1, canvasRect.height);
    const ptrX = (pointerClientX - canvasRect.left) * dprX;
    // Flip Y to GL bottom-up pixel coordinate
    const ptrY = backingHeight - (pointerClientY - canvasRect.top) * dprY;

    gl.viewport(0, 0, backingWidth, backingHeight);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(pal.surface[0], pal.surface[1], pal.surface[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    prog.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sliceTexSlot.texture);
    prog.set1i('uSliceTex', 0);
    prog.set2f('uResolution', backingWidth, backingHeight);
    prog.set2f('uSliceFill', Math.min(1.0, sliceW / backingWidth), Math.min(1.0, sliceH / backingHeight));
    prog.set2f('uPointerPx', ptrX, ptrY);
    prog.set1f('uLoupeRadius', LOUPE_RADIUS_CSS * ((dprX + dprY) * 0.5));
    prog.set1f('uScrollVel', Math.min(1.0, scrollVel));
    prog.set1f('uTime', elapsed);
    prog.set1f('uIsDark', pal.isDark);
    prog.set3fv('uBgColor', pal.bg);
    prog.set3fv('uSurfaceColor', pal.surface);
    prog.set3fv('uInkColor', pal.ink);
    prog.set3fv('uVermilion', pal.vermilion);
    prog.set3fv('uAmber', pal.amber);
    quadVao.draw();

    if (!destroyed) {
      requestPaint();
    }
  }

  function renderFallbackOverlay() {
    rafId = 0;
    if (destroyed || !fallbackCanvas || !fallbackCtx) return;
    const now = performance.now();
    const elapsed = (now - startTime) / 1000;
    scrollVel += (targetScrollVel - scrollVel) * 0.18;
    targetScrollVel *= 0.86;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (fallbackCanvas.width !== w || fallbackCanvas.height !== h) {
      fallbackCanvas.width = w;
      fallbackCanvas.height = h;
    }

    const pal = getThemePalette(currentTheme);
    const ctx = fallbackCtx;
    ctx.clearRect(0, 0, w, h);

    // Subtle peripheral vignette & vertical scroll speedlines along page margins
    if (scrollVel > 0.03) {
      ctx.save();
      ctx.strokeStyle = pal.hex.amber;
      ctx.globalAlpha = Math.min(0.45, scrollVel * 0.48);
      ctx.lineWidth = Math.max(1, 1.5 * dpr);
      const count = 18;
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? 0.02 + (i * 0.011) % 0.14 : 0.84 + (i * 0.013) % 0.14;
        const x = side * w;
        const y0 = (((elapsed * 900 + i * 197) % (h + 260)) - 130);
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + (80 + scrollVel * 160) * dpr);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pointer-centered Toroidal Clarity Loupe reticle (R = 190px)
    const cx = pointerClientX * dpr;
    const cy = pointerClientY * dpr;
    const r = LOUPE_RADIUS_CSS * dpr;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = pal.hex.amber;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.2 * dpr;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r + 4 * dpr, 0, Math.PI * 2);
    ctx.strokeStyle = pal.hex.vermilion;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.2 * dpr;
    ctx.setLineDash([12 * dpr, 10 * dpr]);
    ctx.lineDashOffset = -elapsed * 32 * dpr;
    ctx.stroke();
    ctx.restore();

    if (!destroyed) {
      rafId = requestAnimationFrame(renderFallbackOverlay);
    }
  }

  const onPointerMove = (e) => {
    pointerClientX = e.clientX;
    pointerClientY = e.clientY;
    if (isNative && hicStage) hicStage.requestPaint();
  };
  const onScroll = () => {
    if (isNative && hicStage) hicStage.requestPaint();
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  if (isNative) {
    hicStage = mountDrawableStage({
      stageEl,
      drawables: [drawableEl],
      stickyViewport: true,
      stickyTopPx: STICKY_TOP_PX,
      canvasClass: 'overdrive-hic-canvas',
      onPaint: renderNative,
    });
  } else {
    stageEl.dataset.hicActive = 'fallback';
    fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.className = 'overdrive-fallback-canvas';
    fallbackCanvas.setAttribute('aria-hidden', 'true');
    fallbackCanvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:800;display:block;';
    document.body.appendChild(fallbackCanvas);
    fallbackCtx = fallbackCanvas.getContext('2d');
    rafId = requestAnimationFrame(renderFallbackOverlay);
  }

  return {
    get drawPasses() { return isNative ? 1 : 0; },
    setTheme(nextTheme) {
      currentTheme = nextTheme;
      applyDrawableSurfaceBg();
      if (hicStage) hicStage.requestPaint();
    },
    setScrollTelemetry({ velocity = 0 } = {}) {
      const v = Math.abs(Number(velocity) || 0);
      targetScrollVel = Math.max(targetScrollVel, Math.min(1.0, v / 2200 + (v > 0 && v <= 1 ? v : 0)));
    },
    notifyUpdate() {
      if (hicStage) hicStage.syncHeight();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      disposeGl();
      drawableEl.style.backgroundColor = savedDrawableBg;
      if (hicStage) {
        // Instant, lossless unwrap back to 100% pure crisp native DOM!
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
