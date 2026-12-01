// Set-Piece #5: Live html-in-canvas MAKI-9000 Visual Novel Stage + Rotating 3D WebGL2
// Tokamak Magnetic Torus Reactor + Interactive Clickable Article Structure Minimap.
// Tier 1 (Native Chrome 157+/158): <canvas content="drawable"> + texElementSubImage2D + updateElementGeometry.
// Tier 2 (Fallback / ?hic=fallback): Live VN DOM in-place + synchronized WebGL2 Maki bust & Tokamak torus canvas.

import { getThemePalette } from './capability.js';
import {
  acquireWebGL2Context,
  releaseWebGL2Context,
  createProgram,
  createFullscreenQuadVAO,
  createEmptyTexture,
  loadImageTexture,
} from './gl-utils.js';
import {
  mountDrawableStage,
  uploadDrawableTexture,
  syncElementGeometry,
} from './dom-capture.js';
import { FULLSCREEN_VS, VN_STAGE_FS } from './shaders.js';

function normalizeMarkerList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (typeof item === 'number' && Number.isFinite(item)) {
        return { ratio: Math.max(0, Math.min(1, item)), id: '', label: '' };
      }
      if (item && typeof item === 'object') {
        const raw = typeof item.ratio === 'number' ? item.ratio : (typeof item.pos === 'number' ? item.pos : 0);
        return {
          ratio: Math.max(0, Math.min(1, raw)),
          id: item.id || '',
          label: item.label || item.title || '',
          el: item.el || null,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export function createVnReactorHud(stageEl, { tier = 'native', mode = 'cinema', theme = 'paper' } = {}) {
  if (!stageEl) return null;
  const drawableEl = stageEl.querySelector('[data-hic-drawable]');
  if (!drawableEl) return null;

  let currentMode = mode;
  let currentTheme = theme;
  let destroyed = false;
  let ctxRecord = null;
  let hicStage = null;
  let fallbackCanvas = null;
  let fallbackRo = null;
  let prog = null;
  let quadVao = null;
  let domTexSlot = null;
  let bustTex = null;
  let rafId = 0;

  let lastTime = performance.now();
  let startTime = lastTime;
  let torusPhase = 0;
  let scrollProgress = 0;
  let scrollVelocity = 0;
  let targetScrollVel = 0;
  let lineJitter = 0;
  let mouseX = 0.5;
  let mouseY = 0.5;

  let minimapState = { headings: [], tables: [], diagrams: [], onJump: null };
  let minimapNeedleEl = null;

  const isNative = tier === 'native';
  renderMinimapDom();

  // Let WebGL2 own the portrait pane cleanly (restored losslessly on destroy / PAPER mode)
  const portraitPane = drawableEl.querySelector('.vn-portrait-pane');
  const portraitImg = drawableEl.querySelector('.vn-portrait-img');
  const restoreBtn = stageEl.querySelector('.vn-restore-btn');
  const savedPortraitPaneBg = portraitPane ? portraitPane.style.background : '';
  const savedPortraitImgVis = portraitImg ? portraitImg.style.visibility : '';
  const savedRestoreBtnStyle = restoreBtn
    ? { position: restoreBtn.style.position, zIndex: restoreBtn.style.zIndex, background: restoreBtn.style.background }
    : null;

  if (portraitPane) portraitPane.style.background = 'transparent';
  if (portraitImg) portraitImg.style.visibility = 'hidden';

  function syncCollapsedCanvasLayout() {
    const collapsed = isCollapsed();
    if (restoreBtn) {
      if (collapsed) {
        restoreBtn.style.position = 'relative';
        restoreBtn.style.zIndex = '3';
        restoreBtn.style.background = 'transparent';
      } else if (savedRestoreBtnStyle) {
        restoreBtn.style.position = savedRestoreBtnStyle.position;
        restoreBtn.style.zIndex = savedRestoreBtnStyle.zIndex;
        restoreBtn.style.background = savedRestoreBtnStyle.background;
      }
    }
    if (hicStage) {
      if (collapsed) {
        hicStage.canvas.style.position = 'absolute';
        hicStage.canvas.style.inset = '0';
        hicStage.canvas.style.height = '100%';
        hicStage.canvas.style.pointerEvents = 'none';
        hicStage.canvas.style.zIndex = '1';
      } else {
        hicStage.canvas.style.position = 'relative';
        hicStage.canvas.style.inset = '';
        hicStage.canvas.style.pointerEvents = '';
        hicStage.canvas.style.zIndex = '2';
        hicStage.syncHeight();
      }
    }
  }

  function isCollapsed() {
    return (
      stageEl.classList.contains('is-collapsed') ||
      stageEl.classList.contains('collapsed') ||
      stageEl.dataset.collapsed === 'true' ||
      stageEl.offsetWidth <= 88
    );
  }

  function renderMinimapDom() {
    const container = stageEl.querySelector('[data-reactor-minimap]');
    if (!container) return;

    const totalCount =
      minimapState.headings.length +
      minimapState.tables.length +
      minimapState.diagrams.length;

    container.innerHTML = '';
    container.dataset.markerCount = String(totalCount);

    if (totalCount === 0) {
      minimapNeedleEl = null;
      const pal = getThemePalette(currentTheme);
      // Purposeful Tokamak plasma telemetry baseline when on homepage / non-article routes
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 180 14');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
      // Generate clean harmonic Tokamak toroidal flux wave path + precision vertical calibration ticks
      const pts = [];
      for (let x = 0; x <= 180; x += 4) {
        const t = (x / 180) * Math.PI * 6;
        const env = 0.35 + 0.65 * Math.sin((x / 180) * Math.PI);
        const y = 7 - (Math.sin(t) * 3.4 + Math.sin(t * 2.5 + 0.8) * 1.4) * env;
        pts.push(`${x},${y.toFixed(1)}`);
      }
      let ticksSvg = '';
      for (let x = 12; x < 180; x += 18) {
        const hTick = (x % 36 === 12) ? 4 : 2.2;
        ticksSvg += `<line x1="${x}" y1="14" x2="${x}" y2="${14 - hTick}" stroke="${pal.hex.ink}" stroke-opacity="0.38" stroke-width="1"/>`;
      }
      svg.innerHTML =
        `<line x1="0" y1="7" x2="180" y2="7" stroke="${pal.hex.ink}" stroke-opacity="0.16" stroke-width="0.8" stroke-dasharray="2 2"/>` +
        ticksSvg +
        `<polyline fill="none" stroke="${pal.hex.amber}" stroke-width="1.35" points="${pts.join(' ')}"/>` +
        `<circle cx="90" cy="7" r="2.1" fill="${pal.hex.vermilion}"/>` +
        `<circle cx="144" cy="5.2" r="1.4" fill="${pal.hex.amber}"/>`;
      container.appendChild(svg);
      return;
    }

    const track = document.createElement('div');
    track.className = 'reactor-minimap-track';
    track.setAttribute('role', 'slider');
    track.setAttribute('aria-label', 'Article structure minimap');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', String(Math.round(scrollProgress * 100)));
    track.style.cssText =
      'position:relative;width:100%;height:14px;cursor:pointer;display:block;border-top:1px solid currentColor;border-bottom:1px solid currentColor;opacity:0.92;';

    const addTicks = (items, kind, color, heightPct) => {
      for (const item of items) {
        const tick = document.createElement('span');
        tick.className = `reactor-tick reactor-tick--${kind}`;
        if (item.label) tick.title = item.label;
        tick.style.cssText =
          `position:absolute;left:${(item.ratio * 100).toFixed(2)}%;bottom:0;width:2px;height:${heightPct}%;background:${color};pointer-events:none;transform:translateX(-1px);`;
        track.appendChild(tick);
      }
    };

    const pal = getThemePalette(currentTheme);
    addTicks(minimapState.headings, 'heading', pal.hex.ink, 52);
    addTicks(minimapState.tables, 'table', pal.hex.vermilion, 78);
    addTicks(minimapState.diagrams, 'diagram', pal.hex.amber, 94);

    const needle = document.createElement('span');
    needle.className = 'reactor-minimap-needle';
    needle.style.cssText =
      `position:absolute;left:${(scrollProgress * 100).toFixed(2)}%;top:-2px;bottom:-2px;width:3px;background:${pal.hex.vermilion};pointer-events:none;transform:translateX(-1.5px);`;
    track.appendChild(needle);
    minimapNeedleEl = needle;

    const jumpToClientX = (clientX) => {
      const r = track.getBoundingClientRect();
      if (r.width <= 1) return;
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      if (typeof minimapState.onJump === 'function') {
        minimapState.onJump(ratio);
        return;
      }
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: ratio * maxScroll, behavior: 'smooth' });
    };

    track.addEventListener('click', (e) => {
      e.stopPropagation();
      jumpToClientX(e.clientX);
    });

    container.appendChild(track);
  }

  function initGl(gl) {
    prog = createProgram(gl, FULLSCREEN_VS, VN_STAGE_FS);
    quadVao = createFullscreenQuadVAO(gl);
    domTexSlot = isNative ? createEmptyTexture(gl, true) : null;
    const artUrl = stageEl.dataset.artSrc || '';
    bustTex = loadImageTexture(
      gl,
      artUrl,
      () => { if (hicStage) hicStage.requestPaint(); },
      [0.945, 0.918, 0.835], // exact #F1EAD5 sample from art-maki-vn-bust.png
      { keyMode: 'border-cutout' }
    );
  }

  function disposeGl() {
    const gl = ctxRecord?.gl;
    if (gl) {
      if (prog) prog.destroy();
      if (quadVao) quadVao.destroy();
      if (domTexSlot) gl.deleteTexture(domTexSlot.texture);
      if (bustTex) bustTex.destroy();
    }
    prog = quadVao = domTexSlot = bustTex = null;
    if (ctxRecord) {
      releaseWebGL2Context(ctxRecord);
      ctxRecord = null;
    }
  }

  function ensureGl(canvas) {
    if (ctxRecord && !ctxRecord.released) return ctxRecord.gl;
    ctxRecord = acquireWebGL2Context(canvas, 'vn-reactor-hud', {
      priority: 5, // persistent HUD stays alive across page nav
      alpha: true,
      antialias: true,
      onEvict: () => {
        prog = quadVao = domTexSlot = bustTex = null;
      },
    });
    if (ctxRecord?.gl) initGl(ctxRecord.gl);
    return ctxRecord?.gl || null;
  }

  function renderFrame(canvas, backingW, backingH, isPaintCallback) {
    if (destroyed) return;
    const gl = ensureGl(canvas);
    if (!gl || !prog || !quadVao) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    // Torus spin speed & plasma energy respond smoothly to scroll velocity!
    scrollVelocity += (targetScrollVel - scrollVelocity) * Math.min(1, dt * 8);
    targetScrollVel *= Math.exp(-5 * dt);
    const overdriveBoost = currentMode === 'overdrive' ? 1.55 : 1.0;
    torusPhase += dt * (0.85 + scrollVelocity * 5.2) * overdriveBoost;
    lineJitter = Math.max(0, lineJitter - dt * 5.5);

    const collapsed = isCollapsed();
    let hasDom = false;
    if (isNative && isPaintCallback && domTexSlot) {
      syncElementGeometry(canvas, drawableEl, {
        canvasTransform: new DOMMatrix(),
        preserveHitTestOrder: true,
      });
      if (!collapsed) {
        hasDom = Boolean(uploadDrawableTexture(gl, canvas, drawableEl, domTexSlot));
      }
    }

    const pal = getThemePalette(currentTheme);
    gl.viewport(0, 0, backingW, backingH);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    prog.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, domTexSlot ? domTexSlot.texture : bustTex.texture);
    prog.set1i('uDomTex', 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bustTex.texture);
    prog.set1i('uBustTex', 1);
    prog.set1f('uHasDom', hasDom ? 1.0 : 0.0);
    prog.set1f('uHasBust', bustTex.loaded ? 1.0 : 0.0);
    prog.set2f('uResolution', backingW, backingH);
    prog.set2f('uBustSize', bustTex.width, bustTex.height);
    prog.set2f('uMouse', mouseX, mouseY);
    prog.set1f('uTime', elapsed);
    prog.set1f('uPhase', torusPhase);
    prog.set1f('uScrollVel', Math.min(1.0, scrollVelocity));
    prog.set1f('uProgress', scrollProgress);
    prog.set1f('uCollapsed', collapsed ? 1.0 : 0.0);
    prog.set1f('uLineJitter', lineJitter);
    prog.set1f('uIsDark', pal.isDark);
    prog.set3fv('uBgColor', pal.bg);
    prog.set3fv('uSurfaceColor', pal.surface);
    prog.set3fv('uInkColor', pal.ink);
    prog.set3fv('uVermilion', pal.vermilion);
    prog.set3fv('uAmber', pal.amber);
    prog.set3fv('uBustKey', bustTex.keyColor);
    quadVao.draw();
  }

  const onPointerMove = (e) => {
    const r = stageEl.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return;
    mouseX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    mouseY = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
  };
  stageEl.addEventListener('pointermove', onPointerMove, { passive: true });

  // Watch collapsed/expanded class & attribute changes from vn-director.js
  const stateObserver = new MutationObserver(() => {
    if (destroyed) return;
    syncCollapsedCanvasLayout();
    if (hicStage) hicStage.requestPaint();
  });
  stateObserver.observe(stageEl, {
    attributes: true,
    attributeFilter: ['class', 'data-collapsed', 'style'],
  });

  function fallbackLoop() {
    rafId = 0;
    if (destroyed || !fallbackCanvas) return;
    renderFrame(fallbackCanvas, fallbackCanvas.width, fallbackCanvas.height, false);
    rafId = requestAnimationFrame(fallbackLoop);
  }

  if (isNative) {
    hicStage = mountDrawableStage({
      stageEl,
      drawables: [drawableEl],
      canvasClass: 'vn-hic-canvas',
      onPaint({ canvas, backingWidth, backingHeight, requestPaint }) {
        if (destroyed) return;
        renderFrame(canvas, backingWidth, backingHeight, true);
        if (!destroyed) requestPaint();
      },
    });
    syncCollapsedCanvasLayout();
  } else {
    stageEl.dataset.hicActive = 'fallback';
    if (getComputedStyle(stageEl).position === 'static') {
      stageEl.style.position = 'relative';
    }
    drawableEl.style.position = drawableEl.style.position || 'relative';
    drawableEl.style.zIndex = '2';

    fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.className = 'vn-fallback-canvas';
    fallbackCanvas.setAttribute('aria-hidden', 'true');
    fallbackCanvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;display:block;';
    stageEl.insertBefore(fallbackCanvas, stageEl.firstChild);
    syncCollapsedCanvasLayout();

    fallbackRo = new ResizeObserver(() => {
      if (destroyed || !fallbackCanvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      fallbackCanvas.width = Math.max(1, Math.round(stageEl.clientWidth * dpr));
      fallbackCanvas.height = Math.max(1, Math.round(stageEl.clientHeight * dpr));
    });
    fallbackRo.observe(stageEl);
    rafId = requestAnimationFrame(fallbackLoop);
  }

  return {
    get drawPasses() { return 1; },
    setTheme(nextTheme) {
      currentTheme = nextTheme;
      renderMinimapDom();
      if (hicStage) hicStage.requestPaint();
    },
    setMode(nextMode) {
      currentMode = nextMode;
      if (hicStage) hicStage.requestPaint();
    },
    setMinimapData(markers = {}) {
      minimapState = {
        headings: normalizeMarkerList(markers.headings),
        tables: normalizeMarkerList(markers.tables),
        diagrams: normalizeMarkerList(markers.diagrams),
        onJump: typeof markers.onJump === 'function'
          ? markers.onJump
          : (typeof markers.onScrub === 'function' ? markers.onScrub : null),
      };
      renderMinimapDom();
      if (hicStage) hicStage.requestPaint();
    },
    setScrollTelemetry({ progress = 0, velocity = 0 } = {}) {
      scrollProgress = Math.max(0, Math.min(1, Number(progress) || 0));
      const v = Math.abs(Number(velocity) || 0);
      targetScrollVel = Math.max(targetScrollVel, Math.min(1.0, v / 2200 + (v > 0 && v <= 1 ? v : 0)));
      if (minimapNeedleEl) {
        minimapNeedleEl.style.left = `${(scrollProgress * 100).toFixed(2)}%`;
      }
      if (hicStage) hicStage.requestPaint();
    },
    notifyUpdate() {
      lineJitter = 1.0;
      if (hicStage) {
        if (!isCollapsed()) hicStage.syncHeight();
        hicStage.requestPaint();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      stateObserver.disconnect();
      if (fallbackRo) fallbackRo.disconnect();
      stageEl.removeEventListener('pointermove', onPointerMove);
      disposeGl();
      if (portraitPane) portraitPane.style.background = savedPortraitPaneBg;
      if (portraitImg) portraitImg.style.visibility = savedPortraitImgVis;
      if (restoreBtn && savedRestoreBtnStyle) {
        restoreBtn.style.position = savedRestoreBtnStyle.position;
        restoreBtn.style.zIndex = savedRestoreBtnStyle.zIndex;
        restoreBtn.style.background = savedRestoreBtnStyle.background;
      }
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
