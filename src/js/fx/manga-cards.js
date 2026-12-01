// Set-Piece #2: Unified 3D Spring Manga-Panel Article Cards.
// Tier 1 (Native Chrome 157+/158): Single <canvas content="drawable"> per grid, 16x16 subdivided 3D
// spring mesh (stiffness=260, damping=22), Ben-Day halftone sheen, radial manga speedlines,
// velocity-proportional Sobel chromatic ink-edge refraction, click anticipation + 1:1 updateElementGeometry.
// Tier 2 (Fallback / ?hic=fallback): Crisp live DOM + damped-spring CSS 3D tilt + SVG ink refraction.

import { getThemePalette } from './capability.js';
import {
  acquireWebGL2Context,
  releaseWebGL2Context,
  createProgram,
  createSubdividedGridMesh,
  createEmptyTexture,
  buildCardHitTransform,
} from './gl-utils.js';
import {
  mountDrawableStage,
  uploadDrawableTexture,
  getElementLayoutInCanvas,
  syncElementGeometry,
  ensureSvgInkFilter,
} from './dom-capture.js';
import { MANGA_CARD_VS, MANGA_CARD_FS } from './shaders.js';

const SPRING_STIFFNESS = 260;
const SPRING_DAMPING = 22;
const DEG_TO_RAD = Math.PI / 180;

function createCardSpring(el) {
  return {
    el,
    rx: 0, ry: 0,
    vrx: 0, vry: 0,
    targetRx: 0, targetRy: 0,
    scale: 1, vScale: 0, targetScale: 1,
    hover: 0, targetHover: 0,
    pointerX: 0.5, pointerY: 0.5,
    flash: 0,
    pressed: false,
    texSlot: null,
    dirtyTex: true,
    layout: { left: 0, top: 0, width: 0, height: 0 },
  };
}

function stepCardSpring(card, dt) {
  const clampedDt = Math.min(dt, 0.04);

  // Critically-damped harmonic spring for tilt X & Y (degrees)
  const ax = SPRING_STIFFNESS * (card.targetRx - card.rx) - SPRING_DAMPING * card.vrx;
  const ay = SPRING_STIFFNESS * (card.targetRy - card.ry) - SPRING_DAMPING * card.vry;
  card.vrx += ax * clampedDt;
  card.vry += ay * clampedDt;
  card.rx += card.vrx * clampedDt;
  card.ry += card.vry * clampedDt;

  // Compression scale spring (0.975 on click anticipation)
  const as = 360 * (card.targetScale - card.scale) - 28 * card.vScale;
  card.vScale += as * clampedDt;
  card.scale += card.vScale * clampedDt;

  card.hover += (card.targetHover - card.hover) * Math.min(1, clampedDt * 14);
  card.flash = Math.max(0, card.flash - clampedDt * 9.5);

  const angSpeed = Math.hypot(card.vrx, card.vry);
  const settled =
    Math.abs(card.rx - card.targetRx) < 0.02 &&
    Math.abs(card.ry - card.targetRy) < 0.02 &&
    Math.abs(card.scale - card.targetScale) < 0.001 &&
    angSpeed < 0.05 &&
    Math.abs(card.hover - card.targetHover) < 0.005 &&
    card.flash <= 0.001;

  if (settled) {
    card.rx = card.targetRx;
    card.ry = card.targetRy;
    card.vrx = 0;
    card.vry = 0;
    card.scale = card.targetScale;
    card.vScale = 0;
    card.hover = card.targetHover;
  }
  return { settled, angSpeed };
}

function isCardVisible(el) {
  if (!el || !el.isConnected) return false;
  if (el.hidden) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.offsetWidth > 0 && el.offsetHeight > 0;
}

export function createMangaCardsStage(gridEl, { tier = 'native', mode = 'cinema', theme = 'paper', index = 0 } = {}) {
  if (!gridEl) return null;
  const cardEls = Array.from(gridEl.querySelectorAll('[data-hic-drawable]'));
  if (cardEls.length === 0) return null;

  let currentMode = mode;
  let currentTheme = theme;
  let destroyed = false;
  let inView = true;
  let ctxRecord = null;
  let hicStage = null;
  let cardProg = null;
  let gridMesh = null;
  let rafId = 0;
  let lastTime = performance.now();
  let startTime = lastTime;

  const isNative = tier === 'native';
  if (!isNative) ensureSvgInkFilter();

  const cards = cardEls.map((el) => createCardSpring(el));
  const cardMap = new Map(cards.map((c) => [c.el, c]));
  let activeCard = null;
  let needsFrames = true;

  function wakeLoop() {
    needsFrames = true;
    if (destroyed || !inView) return;
    if (isNative && hicStage) {
      hicStage.requestPaint();
    } else if (!isNative && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(stepFallbackLoop);
    }
  }

  // Pointer interaction on cards (works identically in BOTH Tier 1 via updateElementGeometry & Tier 2!)
  const cardHandlers = cards.map((card) => {
    const onMove = (e) => {
      const r = card.el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return;
      const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      card.pointerX = nx;
      card.pointerY = ny;
      const tiltMax = currentMode === 'overdrive' ? 11.5 : 8.5;
      card.targetRy = (nx - 0.5) * 2.0 * tiltMax;
      card.targetRx = -(ny - 0.5) * 2.0 * tiltMax;
      card.targetHover = 1.0;
      activeCard = card;
      wakeLoop();
    };
    const onLeave = () => {
      card.targetRx = 0;
      card.targetRy = 0;
      card.targetHover = 0;
      card.targetScale = 1.0;
      card.pressed = false;
      if (activeCard === card) activeCard = null;
      wakeLoop();
    };
    const onDown = () => {
      card.pressed = true;
      card.targetScale = 0.975;
      card.flash = 1.0;
      wakeLoop();
    };
    const onUp = () => {
      card.pressed = false;
      card.targetScale = 1.0;
      wakeLoop();
    };
    card.el.addEventListener('pointermove', onMove, { passive: true });
    card.el.addEventListener('pointerleave', onLeave, { passive: true });
    card.el.addEventListener('pointerdown', onDown, { passive: true });
    card.el.addEventListener('pointerup', onUp, { passive: true });
    return { el: card.el, onMove, onLeave, onDown, onUp };
  });

  function initGl(gl) {
    cardProg = createProgram(gl, MANGA_CARD_VS, MANGA_CARD_FS);
    gridMesh = createSubdividedGridMesh(gl, 16, 16);
    for (const card of cards) {
      card.texSlot = createEmptyTexture(gl, true);
      card.dirtyTex = true;
    }
  }

  function disposeGl() {
    const gl = ctxRecord?.gl;
    if (gl) {
      if (cardProg) cardProg.destroy();
      if (gridMesh) gridMesh.destroy();
      for (const card of cards) {
        if (card.texSlot) gl.deleteTexture(card.texSlot.texture);
        card.texSlot = null;
      }
    }
    cardProg = null;
    gridMesh = null;
    if (ctxRecord) {
      releaseWebGL2Context(ctxRecord);
      ctxRecord = null;
    }
  }

  function ensureGl(canvas) {
    if (ctxRecord && !ctxRecord.released) return ctxRecord.gl;
    ctxRecord = acquireWebGL2Context(canvas, `manga-cards-${index}`, {
      priority: index === 0 ? 2 : 1,
      alpha: true,
      antialias: true,
      onEvict: () => {
        // Safely mark textures for re-creation if ever evicted under extreme budget pressure
        cardProg = null;
        gridMesh = null;
        for (const c of cards) c.texSlot = null;
      },
    });
    if (ctxRecord?.gl) initGl(ctxRecord.gl);
    return ctxRecord?.gl || null;
  }

  function renderNativePaint({ canvas, event, backingWidth, backingHeight, cssWidth, cssHeight, requestPaint }) {
    if (destroyed) return;
    const gl = ensureGl(canvas);
    if (!gl || !cardProg || !gridMesh) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    // Mark DOM-changed cards dirty from CanvasPaintEvent.changedElements
    const changed = event?.changedElements;
    if (changed && changed.length) {
      for (const el of changed) {
        const c = cardMap.get(el);
        if (c) c.dirtyTex = true;
      }
    }

    const pal = getThemePalette(currentTheme);
    gl.viewport(0, 0, backingWidth, backingHeight);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    cardProg.use();
    cardProg.set2f('uCanvasCss', cssWidth, cssHeight);
    cardProg.set1f('uTime', elapsed);
    cardProg.set1f('uIsDark', pal.isDark);
    cardProg.set3fv('uInkColor', pal.ink);
    cardProg.set3fv('uVermilion', pal.vermilion);
    cardProg.set3fv('uAmber', pal.amber);

    let anyMoving = false;
    // Render hovered card last so its tilted 3D edge overlaps neighbors crisply
    const ordered = activeCard ? [...cards.filter((c) => c !== activeCard), activeCard] : cards;

    for (const card of ordered) {
      if (!isCardVisible(card.el)) {
        try { canvas.clearElementGeometry?.(card.el); } catch { /* ignore */ }
        continue;
      }

      const { settled, angSpeed } = stepCardSpring(card, dt);
      if (!settled || card.hover > 0.01) anyMoving = true;

      const layout = getElementLayoutInCanvas(card.el, canvas);
      card.layout = layout;
      if (layout.width <= 0 || layout.height <= 0) continue;

      if (card.texSlot) {
        uploadDrawableTexture(gl, canvas, card.el, card.texSlot);
        card.dirtyTex = false;
      }

      // Sync 1:1 3D hit-test transform in CSS pixels relative to canvas content box
      const mat = buildCardHitTransform(
        layout.left, layout.top, layout.width, layout.height,
        card.rx, card.ry, card.scale, 920
      );
      syncElementGeometry(canvas, card.el, {
        canvasTransform: mat,
        preserveHitTestOrder: true,
      });

      const bend = Math.min(1.0, (Math.hypot(card.rx, card.ry) / 10.0) + Math.min(0.6, angSpeed * 0.008));

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, card.texSlot.texture);
      cardProg.set1i('uCardTex', 0);
      cardProg.set4f('uCardRect', layout.left, layout.top, layout.width, layout.height);
      cardProg.set2f('uCardSize', layout.width, layout.height);
      cardProg.set2f('uTilt', card.rx * DEG_TO_RAD, card.ry * DEG_TO_RAD);
      cardProg.set1f('uScale', card.scale);
      cardProg.set1f('uBend', bend);
      cardProg.set1f('uHover', card.hover);
      cardProg.set2f('uPointer', card.pointerX, card.pointerY);
      cardProg.set1f('uAngularVel', Math.min(1.0, angSpeed / 95.0));
      cardProg.set1f('uFlash', card.flash);

      gridMesh.draw();
    }

    if (anyMoving && inView && !destroyed) {
      requestPaint();
    } else {
      needsFrames = false;
    }
  }

  function stepFallbackLoop() {
    rafId = 0;
    if (destroyed || !inView) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    let anyMoving = false;
    for (const card of cards) {
      if (!isCardVisible(card.el)) continue;
      const { settled, angSpeed } = stepCardSpring(card, dt);
      if (!settled) anyMoving = true;

      if (Math.abs(card.rx) > 0.02 || Math.abs(card.ry) > 0.02 || Math.abs(card.scale - 1) > 0.001) {
        card.el.style.transform =
          `perspective(920px) rotateX(${card.rx.toFixed(2)}deg) rotateY(${card.ry.toFixed(2)}deg) scale(${card.scale.toFixed(4)})`;
      } else {
        card.el.style.transform = '';
      }
      card.el.style.setProperty('--card-mx', `${(card.pointerX * 100).toFixed(1)}%`);
      card.el.style.setProperty('--card-my', `${(card.pointerY * 100).toFixed(1)}%`);
      card.el.style.setProperty('--card-hover', card.hover.toFixed(3));
      card.el.style.filter = angSpeed > 28 ? 'url(#tokamak-ink-chromatic)' : '';
    }

    if (anyMoving && inView && !destroyed) {
      rafId = requestAnimationFrame(stepFallbackLoop);
    }
  }

  // IntersectionObserver pauses offscreen grids and keeps GPU lean
  const io = new IntersectionObserver((entries) => {
    inView = Boolean(entries[0]?.isIntersecting);
    if (inView && !destroyed && needsFrames) {
      wakeLoop();
    }
  }, { rootMargin: '180px 0px' });
  io.observe(gridEl);

  let domObserver = null;

  if (isNative) {
    hicStage = mountDrawableStage({
      stageEl: gridEl,
      drawables: cardEls,
      preserveGrid: true,
      canvasClass: 'manga-cards-hic-canvas',
      onPaint: renderNativePaint,
    });
    if (hicStage && hicStage.layoutMirror) {
      domObserver = new MutationObserver((mutations) => {
        if (destroyed || !hicStage?.layoutMirror) return;
        let layoutChanged = false;
        for (const m of mutations) {
          if (m.type === 'childList' && m.target === gridEl) {
            for (const node of m.addedNodes) {
              if (node instanceof HTMLElement && node.hasAttribute('data-hic-drawable')) {
                node.setAttribute('drawable', '');
                hicStage.layoutMirror.appendChild(node);
                layoutChanged = true;
              }
            }
          } else if (m.type === 'attributes' || m.target === hicStage.layoutMirror) {
            layoutChanged = true;
          }
        }
        if (layoutChanged) {
          for (const c of cards) c.dirtyTex = true;
          hicStage.syncHeight();
          wakeLoop();
        }
      });
      domObserver.observe(gridEl, { childList: true });
      domObserver.observe(hicStage.layoutMirror, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style'],
      });
    }
  } else {
    gridEl.dataset.hicActive = 'fallback';
  }

  return {
    get drawPasses() { return isNative ? 1 : 0; },
    setTheme(nextTheme) {
      currentTheme = nextTheme;
      for (const c of cards) c.dirtyTex = true;
      wakeLoop();
    },
    setMode(nextMode) {
      currentMode = nextMode;
      wakeLoop();
    },
    notifyLayoutChange() {
      // Called by main.js after archive filter/sort toggles hide/show or reorder cards!
      for (const c of cards) {
        c.dirtyTex = true;
        c.rx = c.ry = c.vrx = c.vry = 0;
        c.targetRx = c.targetRy = 0;
        c.hover = c.targetHover = 0;
      }
      if (hicStage) {
        hicStage.syncHeight();
      }
      wakeLoop();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      io.disconnect();
      if (domObserver) domObserver.disconnect();
      for (const h of cardHandlers) {
        h.el.removeEventListener('pointermove', h.onMove);
        h.el.removeEventListener('pointerleave', h.onLeave);
        h.el.removeEventListener('pointerdown', h.onDown);
        h.el.removeEventListener('pointerup', h.onUp);
        h.el.style.transform = '';
        h.el.style.filter = '';
        h.el.style.removeProperty('--card-mx');
        h.el.style.removeProperty('--card-my');
        h.el.style.removeProperty('--card-hover');
      }
      disposeGl();
      if (hicStage) {
        hicStage.unmount();
        hicStage = null;
      }
      delete gridEl.dataset.hicActive;
    },
  };
}
