// Set-Piece #1: Hero Atelier html-in-canvas Stage & Toroidal Plasma Particle-DOM Collision.
// Tier 1 (Native Chrome 157+/158): <canvas content="drawable"> + texElementSubImage2D + updateElementGeometry.
// Tier 2 (Fallback / ?hic=fallback): Live DOM visible in-place + synchronized WebGL2 background/particle stage.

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
  ensureSvgInkFilter,
} from './dom-capture.js';
import {
  FULLSCREEN_VS,
  HERO_BG_FS,
  HERO_PARTICLE_VS,
  HERO_PARTICLE_FS,
  HERO_DOM_COMPOSITE_FS,
} from './shaders.js';

const MAX_COLLIDERS = 8;

function createParticlePool(count) {
  const state = new Float32Array(count * 8); // x, y, vx, vy, theta, phi, hueMix, hitFlash
  const gpuBuf = new Float32Array(count * 6); // ndcX, ndcY, size, hueMix, hitFlash, alpha
  for (let i = 0; i < count; i++) {
    const o = i * 8;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 2;
    const isOuterStream = i % 3 === 0;
    const R = isOuterStream ? (0.34 + (Math.random() - 0.5) * 0.08) : (0.17 + (Math.random() - 0.5) * 0.05);
    const r = isOuterStream ? (0.05 + Math.random() * 0.05) : (0.045 + Math.random() * 0.04);
    const cx = isOuterStream ? 0.50 : 0.54;
    const cy = isOuterStream ? 0.48 : 0.74;
    const x = cx + (R + r * Math.cos(phi)) * Math.cos(theta) * 0.85;
    const y = cy + (R + r * Math.cos(phi)) * Math.sin(theta) * 0.58 + r * Math.sin(phi) * 0.36;
    state[o + 0] = x;
    state[o + 1] = y;
    state[o + 2] = (Math.random() - 0.5) * 0.06;
    state[o + 3] = (Math.random() - 0.5) * 0.06;
    state[o + 4] = theta;
    state[o + 5] = phi;
    state[o + 6] = Math.random() < 0.32 ? 1.0 : 0.0; // vermilion vs amber
    state[o + 7] = 0.0;
  }
  return { count, state, gpuBuf };
}

function stepParticles(pool, dt, aspect, mouseX, mouseY, colliders, colliderCount, overdrive) {
  const { count, state, gpuBuf } = pool;
  const speedScale = overdrive ? 1.45 : 1.0;

  for (let i = 0; i < count; i++) {
    const o = i * 8;
    let x = state[o + 0];
    let y = state[o + 1];
    let vx = state[o + 2];
    let vy = state[o + 3];
    let theta = state[o + 4] + dt * (0.52 + (i % 7) * 0.05) * speedScale;
    let phi = state[o + 5] + dt * (1.65 + (i % 5) * 0.12) * speedScale;
    const hueMix = state[o + 6];
    let hitFlash = Math.max(0.0, state[o + 7] - dt * 3.8);

    // Dual magnetic confinement streams:
    // (A) Upper golden wireframe Tokamak torus behind Maki's shoulder (0.54, 0.74)
    // (B) Wide sweeping magnetic flux loop drifting across DOM collider boxes (0.48, 0.46)
    const isOuterStream = i % 3 === 0;
    const cx = isOuterStream ? 0.47 : 0.54;
    const cy = isOuterStream ? 0.46 : 0.75;
    const R = isOuterStream ? (0.34 + ((i % 13) - 6) * 0.011) : (0.165 + ((i % 11) - 5) * 0.008);
    const r = isOuterStream ? (0.045 + (i % 9) * 0.006) : (0.042 + (i % 7) * 0.006);
    const tube = R + r * Math.cos(phi);
    const tiltCos = 0.92;
    const tiltSin = 0.39;
    const ox = (tube * Math.cos(theta)) / Math.max(0.85, aspect * 0.65);
    const oy = tube * Math.sin(theta) * 0.48 + r * Math.sin(phi) * 0.28;
    const tx = cx + ox * tiltCos - oy * tiltSin * 0.5;
    const ty = cy + ox * tiltSin * 0.35 + oy * tiltCos;

    // Gentle magnetic confinement spring toward helical field line
    vx += (tx - x) * 2.9 * dt;
    vy += (ty - y) * 2.9 * dt;

    // Cursor magnetic dipole swirl & repulsion
    const dxm = x - mouseX;
    const dym = y - mouseY;
    const d2 = dxm * dxm * aspect * aspect + dym * dym + 0.0022;
    if (d2 < 0.055) {
      const f = (0.018 / d2) * dt;
      vx += (dxm * 0.55 - dym * 1.15) * f;
      vy += (dym * 0.55 + dxm * 1.15) * f;
    }

    // Damping & integration
    const damp = Math.exp(-2.8 * dt);
    vx *= damp;
    vy *= damp;
    x += vx * dt;
    y += vy * dt;

    // Physical AABB collision against up to 8 live DOM collider rects [minX, minY, maxX, maxY] in [0..1] GL-y-up
    for (let c = 0; c < colliderCount; c++) {
      const b = c * 4;
      const x0 = colliders[b + 0];
      const y0 = colliders[b + 1];
      const x1 = colliders[b + 2];
      const y1 = colliders[b + 3];
      if (x > x0 && x < x1 && y > y0 && y < y1) {
        const dl = x - x0;
        const dr = x1 - x;
        const db = y - y0;
        const dtb = y1 - y;
        const m = Math.min(dl, dr, db, dtb);
        if (m === dl) { x = x0 - 0.002; vx = -Math.abs(vx) * 0.85 - 0.14; }
        else if (m === dr) { x = x1 + 0.002; vx = Math.abs(vx) * 0.85 + 0.14; }
        else if (m === db) { y = y0 - 0.002; vy = -Math.abs(vy) * 0.85 - 0.14; }
        else { y = y1 + 0.002; vy = Math.abs(vy) * 0.85 + 0.14; }
        hitFlash = 1.0;
        break;
      }
    }

    if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) {
      x = tx; y = ty; vx = 0; vy = 0;
    }

    state[o + 0] = x; state[o + 1] = y;
    state[o + 2] = vx; state[o + 3] = vy;
    state[o + 4] = theta; state[o + 5] = phi;
    state[o + 7] = hitFlash;

    const g = i * 6;
    // Sleek, crisp cel sparks that frame Maki dynamically without cluttering her jacket
    const overMakiBody = x > 0.62 && x < 0.86 && y > 0.25 && y < 0.72 ? 0.42 : 1.0;
    gpuBuf[g + 0] = x * 2.0 - 1.0;
    gpuBuf[g + 1] = y * 2.0 - 1.0;
    gpuBuf[g + 2] = 1.65 + (i % 5) * 0.48 + (overdrive ? 0.45 : 0.0);
    gpuBuf[g + 3] = hueMix;
    gpuBuf[g + 4] = hitFlash;
    gpuBuf[g + 5] = (0.34 + 0.36 * (0.5 + 0.5 * Math.sin(phi)) + hitFlash * 0.30) * overMakiBody;
  }
}

export function createHeroStage(stageEl, { tier = 'native', mode = 'cinema', theme = 'paper' } = {}) {
  if (!stageEl) return null;
  const drawableEl = stageEl.querySelector('[data-hic-drawable]');
  if (!drawableEl) return null;

  let currentMode = mode;
  let currentTheme = theme;
  let destroyed = false;
  let inView = true;
  let ctxRecord = null;
  let hicStage = null;
  let fallbackCanvas = null;
  let rafId = 0;
  let lastTime = performance.now();
  let startTime = lastTime;

  let bgProg = null;
  let particleProg = null;
  let domProg = null;
  let quadVao = null;
  let particleVao = null;
  let particleVbo = null;
  let domTexSlot = null;
  let artTex = null;

  let pool = createParticlePool(currentMode === 'overdrive' ? 4800 : 2400);
  const colliders = new Float32Array(MAX_COLLIDERS * 4);
  let colliderCount = 0;

  let mouseX = 0.54;
  let mouseY = 0.74;
  let targetMouseX = 0.54;
  let targetMouseY = 0.74;
  let mouseVelX = 0;
  let mouseVelY = 0;
  let pointerInside = false;
  let pointerMix = 0;

  const isNative = tier === 'native';
  if (!isNative) ensureSvgInkFilter();

  function collectColliders(canvasRect) {
    colliderCount = 0;
    if (!canvasRect || canvasRect.width <= 1 || canvasRect.height <= 1) return;
    const nodes = stageEl.querySelectorAll('[data-hic-collider]');
    for (let i = 0; i < nodes.length && colliderCount < MAX_COLLIDERS; i++) {
      const r = nodes[i].getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const x0 = (r.left - canvasRect.left) / canvasRect.width;
      const x1 = (r.right - canvasRect.left) / canvasRect.width;
      // Convert top-down CSS to GL y-up [0..1]
      const y0 = 1.0 - (r.bottom - canvasRect.top) / canvasRect.height;
      const y1 = 1.0 - (r.top - canvasRect.top) / canvasRect.height;
      const o = colliderCount * 4;
      colliders[o + 0] = x0;
      colliders[o + 1] = y0;
      colliders[o + 2] = x1;
      colliders[o + 3] = y1;
      colliderCount++;
    }
  }

  function initGlResources(gl) {
    bgProg = createProgram(gl, FULLSCREEN_VS, HERO_BG_FS);
    particleProg = createProgram(gl, HERO_PARTICLE_VS, HERO_PARTICLE_FS);
    domProg = isNative ? createProgram(gl, FULLSCREEN_VS, HERO_DOM_COMPOSITE_FS) : null;
    quadVao = createFullscreenQuadVAO(gl);
    domTexSlot = isNative ? createEmptyTexture(gl, true) : null;

    particleVao = gl.createVertexArray();
    particleVbo = gl.createBuffer();
    gl.bindVertexArray(particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, pool.gpuBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);

    const artUrl = stageEl.dataset.artSrc || '';
    artTex = loadImageTexture(
      gl,
      artUrl,
      () => { if (hicStage) hicStage.requestPaint(); },
      [0.949, 0.933, 0.882], // exact #F2EEE1 left-paper sample
      { keyMode: 'hero-cutout' }
    );
  }

  function disposeGlResources() {
    const gl = ctxRecord?.gl;
    if (gl) {
      if (bgProg) bgProg.destroy();
      if (particleProg) particleProg.destroy();
      if (domProg) domProg.destroy();
      if (quadVao) quadVao.destroy();
      if (particleVbo) gl.deleteBuffer(particleVbo);
      if (particleVao) gl.deleteVertexArray(particleVao);
      if (domTexSlot) gl.deleteTexture(domTexSlot.texture);
      if (artTex) artTex.destroy();
    }
    bgProg = particleProg = domProg = quadVao = particleVao = particleVbo = domTexSlot = artTex = null;
    if (ctxRecord) {
      releaseWebGL2Context(ctxRecord);
      ctxRecord = null;
    }
  }

  function renderFrame(canvas, backingW, backingH, isPaintCallback) {
    if (destroyed || !ctxRecord?.gl || !bgProg || !particleProg) return;
    const gl = ctxRecord.gl;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    // Smooth pointer and compute velocity (decays cleanly to 0 at rest!)
    const prevX = mouseX;
    const prevY = mouseY;
    mouseX += (targetMouseX - mouseX) * Math.min(1, dt * 14);
    mouseY += (targetMouseY - mouseY) * Math.min(1, dt * 14);
    pointerMix += ((pointerInside ? 1.0 : 0.0) - pointerMix) * Math.min(1, dt * 8);
    const instantVx = ((mouseX - prevX) * backingW) / Math.max(dt, 0.008);
    const instantVy = ((mouseY - prevY) * backingH) / Math.max(dt, 0.008);
    mouseVelX = mouseVelX * 0.72 + instantVx * 0.28;
    mouseVelY = mouseVelY * 0.72 + instantVy * 0.28;
    if (!pointerInside && Math.hypot(mouseVelX, mouseVelY) < 2) {
      mouseVelX = 0;
      mouseVelY = 0;
    }

    const canvasRect = canvas.getBoundingClientRect();
    if (isNative) {
      // Sync 1:1 identity hit-test geometry so h1, CTAs, and text selection remain pixel-accurate
      syncElementGeometry(canvas, drawableEl, {
        canvasTransform: new DOMMatrix(),
        preserveHitTestOrder: true,
      });
    }
    collectColliders(canvasRect);

    const aspect = backingW / Math.max(1, backingH);
    const isOverdrive = currentMode === 'overdrive';
    stepParticles(pool, dt, aspect, mouseX, mouseY, colliders, colliderCount, isOverdrive);

    const pal = getThemePalette(currentTheme);
    gl.viewport(0, 0, backingW, backingH);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(pal.bg[0], pal.bg[1], pal.bg[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // PASS 1: Atelier illustration + drafting grid + Ben-Day halftone + magnetic dipole
    gl.disable(gl.BLEND);
    bgProg.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, artTex.texture);
    bgProg.set1i('uArtTex', 0);
    bgProg.set1f('uHasArt', artTex.loaded ? 1.0 : 0.0);
    bgProg.set2f('uResolution', backingW, backingH);
    bgProg.set2f('uArtSize', artTex.width, artTex.height);
    bgProg.set2f('uMouse', mouseX, mouseY);
    bgProg.set1f('uPointerActive', pointerMix);
    bgProg.set1f('uTime', elapsed);
    bgProg.set1f('uIsDark', pal.isDark);
    bgProg.set3fv('uBgColor', pal.bg);
    bgProg.set3fv('uInkColor', pal.ink);
    bgProg.set3fv('uVermilion', pal.vermilion);
    bgProg.set3fv('uAmber', pal.amber);
    bgProg.set3fv('uKeyColor', artTex.keyColor);
    quadVao.draw();

    // PASS 2: 2,400 (CINEMA) / 4,800 (OVERDRIVE) Tokamak Plasma Sparks colliding with live DOM AABBs
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    particleProg.use();
    particleProg.set1f('uDpr', Math.min(window.devicePixelRatio || 1, 2.0));
    particleProg.set3fv('uAmber', pal.amber);
    particleProg.set3fv('uVermilion', pal.vermilion);
    particleProg.set3fv('uInkColor', pal.ink);
    particleProg.set1f('uIsDark', pal.isDark);
    gl.bindVertexArray(particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pool.gpuBuf);
    gl.drawArrays(gl.POINTS, 0, pool.count);
    gl.bindVertexArray(null);

    // PASS 3 (Tier 1 Native): Live [drawable] DOM texture via texElementSubImage2D + halftone/Sobel/chromatic composite
    if (isNative && isPaintCallback && domProg && domTexSlot) {
      const uploaded = uploadDrawableTexture(gl, canvas, drawableEl, domTexSlot);
      if (uploaded) {
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        domProg.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, domTexSlot.texture);
        domProg.set1i('uDomTex', 0);
        domProg.set2f('uResolution', backingW, backingH);
        domProg.set2f('uMouse', mouseX, mouseY);
        domProg.set2f('uMouseVel', mouseVelX, mouseVelY);
        domProg.set1f('uTime', elapsed);
        domProg.set1f('uOverdrive', isOverdrive ? 1.0 : 0.0);
        domProg.set3fv('uInkColor', pal.ink);
        domProg.set3fv('uVermilion', pal.vermilion);
        domProg.set3fv('uAmber', pal.amber);
        quadVao.draw();
      }
    }
  }

  // Pointer listeners on stageEl (work in both Tier 1 & Tier 2)
  const onPointerMove = (e) => {
    const r = stageEl.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return;
    pointerInside = true;
    targetMouseX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    targetMouseY = Math.max(0, Math.min(1, 1.0 - (e.clientY - r.top) / r.height));
    if (!isNative) {
      const speed = Math.hypot(e.movementX || 0, e.movementY || 0);
      drawableEl.style.filter = speed > 16 ? 'url(#tokamak-ink-chromatic)' : '';
    }
  };
  const onPointerLeave = () => {
    pointerInside = false;
    targetMouseX = 0.54;
    targetMouseY = 0.74;
    if (!isNative) drawableEl.style.filter = '';
  };
  stageEl.addEventListener('pointermove', onPointerMove, { passive: true });
  stageEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // IntersectionObserver to suspend rendering cleanly when scrolled offscreen
  const io = new IntersectionObserver((entries) => {
    inView = Boolean(entries[0]?.isIntersecting);
    if (inView && !destroyed) {
      lastTime = performance.now();
      if (isNative && hicStage) hicStage.requestPaint();
      else if (!isNative && !rafId) rafId = requestAnimationFrame(fallbackLoop);
    }
  }, { rootMargin: '120px 0px' });
  io.observe(stageEl);

  function ensureGl(canvas) {
    if (ctxRecord && !ctxRecord.released) return ctxRecord.gl;
    ctxRecord = acquireWebGL2Context(canvas, 'hero-stage', {
      priority: 3,
      alpha: false,
      antialias: true,
      onEvict: () => {
        bgProg = particleProg = domProg = quadVao = particleVao = particleVbo = domTexSlot = artTex = null;
      },
    });
    if (ctxRecord?.gl) initGlResources(ctxRecord.gl);
    return ctxRecord?.gl || null;
  }

  let fallbackRo = null;
  function fallbackLoop() {
    rafId = 0;
    if (destroyed || !inView || !fallbackCanvas) return;
    ensureGl(fallbackCanvas);
    renderFrame(fallbackCanvas, fallbackCanvas.width, fallbackCanvas.height, false);
    rafId = requestAnimationFrame(fallbackLoop);
  }

  let fallbackBackdropEl = null;
  let savedBackdropDisplay = '';

  if (isNative) {
    hicStage = mountDrawableStage({
      stageEl,
      drawables: [drawableEl],
      canvasClass: 'hero-hic-canvas',
      onPaint({ canvas, backingWidth, backingHeight, requestPaint }) {
        if (destroyed) return;
        ensureGl(canvas);
        renderFrame(canvas, backingWidth, backingHeight, true);
        if (inView && !destroyed) requestPaint();
      },
    });
    if (!hicStage) {
      // Safety net if native mount unexpectedly returns null
      stageEl.dataset.hicActive = 'fallback';
    }
  } else {
    // Tier 2 Fallback: keep live DOM visible in-place; layer WebGL2 canvas cleanly behind it
    stageEl.dataset.hicActive = 'fallback';
    if (getComputedStyle(stageEl).position === 'static') {
      stageEl.style.position = 'relative';
    }
    fallbackBackdropEl = stageEl.querySelector('.hero-art-backdrop');
    if (fallbackBackdropEl) {
      savedBackdropDisplay = fallbackBackdropEl.style.display;
      fallbackBackdropEl.style.display = 'none';
    }
    drawableEl.style.position = drawableEl.style.position || 'relative';
    drawableEl.style.zIndex = '2';

    fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.className = 'hero-fallback-canvas';
    fallbackCanvas.setAttribute('aria-hidden', 'true');
    fallbackCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;display:block;';
    stageEl.insertBefore(fallbackCanvas, stageEl.firstChild);

    fallbackRo = new ResizeObserver((entries) => {
      if (destroyed || !fallbackCanvas) return;
      const e = entries[0];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round((e?.contentRect.width || stageEl.clientWidth) * dpr));
      const h = Math.max(1, Math.round((e?.contentRect.height || stageEl.clientHeight) * dpr));
      fallbackCanvas.width = w;
      fallbackCanvas.height = h;
    });
    fallbackRo.observe(stageEl);
    rafId = requestAnimationFrame(fallbackLoop);
  }

  return {
    get drawPasses() { return isNative ? 3 : 2; },
    setTheme(nextTheme) {
      currentTheme = nextTheme;
      if (hicStage) hicStage.requestPaint();
    },
    setMode(nextMode) {
      if (currentMode === nextMode) return;
      currentMode = nextMode;
      const targetCount = nextMode === 'overdrive' ? 4800 : 2400;
      if (pool.count !== targetCount) {
        pool = createParticlePool(targetCount);
        const gl = ctxRecord?.gl;
        if (gl && particleVbo) {
          gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
          gl.bufferData(gl.ARRAY_BUFFER, pool.gpuBuf.byteLength, gl.DYNAMIC_DRAW);
        }
      }
      if (hicStage) hicStage.requestPaint();
    },
    notifyUpdate() {
      if (hicStage) hicStage.syncHeight();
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
      disposeGlResources();
      if (hicStage) {
        hicStage.unmount();
        hicStage = null;
      }
      if (fallbackBackdropEl) {
        fallbackBackdropEl.style.display = savedBackdropDisplay;
      }
      if (fallbackCanvas && fallbackCanvas.parentNode) {
        fallbackCanvas.parentNode.removeChild(fallbackCanvas);
      }
      delete stageEl.dataset.hicActive;
    },
  };
}
