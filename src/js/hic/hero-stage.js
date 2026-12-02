// Restrained SDVX-harmonized atmospheric hero stage powered by Chrome 158
// native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Degrades 100% seamlessly to crisp CSS `.hero-sky`/`.hero-img` + `.hero-wave`.

import {
  canUseHic,
  setHeroActive,
  resolveCssColorRGB,
} from './capability.js';
import {
  FULLSCREEN_VS,
  createContext,
  disposeContext,
  createProgram,
  createQuadVAO,
  createTexture,
  uploadElementTexture,
} from './gl.js';

const HERO_STAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDomTex;
uniform vec2 uResolution;
uniform float uDpr;
uniform float uTime;
uniform float uScroll;
uniform vec2 uMouse;
uniform float uPointerActive;
uniform float uIsDark;
uniform float uCompact;
uniform vec3 uPageBg;
uniform vec3 uPrimary;

float prismMote(vec2 p, vec2 center, float radius) {
  vec2 d = p - center;
  float dist = length(d);
  float core = smoothstep(radius, radius * 0.16, dist);
  float halo = smoothstep(radius * 2.2, radius * 0.4, dist) * 0.30;
  // Delicate 4-point diamond star glint echoing SDVX prism sparkles
  float cross = exp(-abs(d.x) / max(0.0008, radius * 0.24)) * exp(-abs(d.y) / max(0.002, radius * 1.45))
              + exp(-abs(d.y) / max(0.0008, radius * 0.24)) * exp(-abs(d.x) / max(0.002, radius * 1.45));
  return core * 0.55 + halo + cross * 0.24;
}

void main() {
  // Gentle 2.5D pointer + scroll UV parallax with safe overscan (scale 1.032 -> 0.0155 margin, offset clamped to +-0.010)
  float parallaxScale = mix(1.0, 0.45, uCompact);
  vec2 pointerShift = (uMouse - 0.5) * uPointerActive * vec2(-0.016, -0.012) * parallaxScale;
  float scrollShift = -uScroll * 0.009 * parallaxScale;
  vec2 parallaxOffset = clamp(pointerShift + vec2(0.0, scrollShift), vec2(-0.010), vec2(0.010));
  vec2 domUv = clamp((vUv - 0.5) / 1.032 + 0.5 + parallaxOffset, vec2(0.001), vec2(0.999));

  vec4 dom = texture(uDomTex, domUv);
  // Straight-RGBA DOM texture composited cleanly over page background
  vec3 col = mix(uPageBg, dom.rgb, dom.a);

  vec2 cssRes = uResolution / max(1.0, uDpr);
  float aspect = cssRes.x / max(1.0, cssRes.y);
  vec2 p = vec2(vUv.x * aspect, vUv.y);
  // Keep atmospheric sparkles concentrated in upper half so focal artwork & lower text stay crystal clear
  float upperMask = smoothstep(0.32, 0.84, vUv.y);
  float waveClear = smoothstep(0.14, 0.42, vUv.y);
  float calmScale = mix(1.0, 0.62, uCompact);

  // SDVX-harmonized palette: airy cyan-primary + delicate magenta-pink harmonic sparkles
  vec3 cyanTint = mix(vec3(0.45, 0.93, 1.0), uPrimary, 0.38);
  vec3 magentaTint = vec3(1.0, 0.52, 0.86);

  // Subtle drifting atmospheric prism motes in the upper half
  vec3 prismLight = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float driftX = sin(uTime * (0.045 + fi * 0.007) + fi * 2.17) * 0.035;
    float sx = fract(0.08 + fi * 0.137 + driftX) * aspect;
    float sy = 0.44 + fract(fi * 0.293 + uTime * (0.012 + mod(fi, 3.0) * 0.004) + uScroll * 0.04) * 0.52;
    float rad = (0.011 + mod(fi, 3.0) * 0.005) * calmScale;
    float twinkle = 0.52 + 0.48 * sin(uTime * (0.72 + fi * 0.19) + fi * 3.7);
    float m = prismMote(p, vec2(sx, sy), rad) * twinkle;
    vec3 moteCol = (mod(fi, 2.0) < 0.5) ? cyanTint : magentaTint;
    prismLight += moteCol * m;
  }

  if (uIsDark < 0.5) {
    // Whisper-soft diagonal atmospheric light sheen (restrained to preserve illustration vibrancy)
    float diag = vUv.x * 1.28 + vUv.y * 0.68;
    float beam = pow(0.5 + 0.5 * sin(diag * 6.8 - uTime * 0.20 + uScroll * 0.75), 3.0);
    col += mix(vec3(1.0), cyanTint, 0.35) * beam * upperMask * 0.024 * calmScale;
    col += min(prismLight, vec3(1.0)) * upperMask * 0.082 * calmScale;
  } else {
    // Calm nocturnal prism shimmer + gentle horizon accent
    col += min(prismLight, vec3(1.0)) * upperMask * 0.125 * calmScale;
    float horizon = smoothstep(0.52, 0.16, vUv.y) * smoothstep(0.06, 0.22, vUv.y);
    col += mix(uPrimary, cyanTint, 0.35) * horizon * 0.032 * calmScale;
  }

  // Gentle specular cursor aura following pointer softly inside hero
  if (uPointerActive > 0.001) {
    vec2 mPos = vec2(uMouse.x * aspect, uMouse.y);
    float md = length(p - mPos);
    float aura = exp(-md * md * 8.5) * uPointerActive * waveClear;
    vec3 auraTint = mix(cyanTint, magentaTint, clamp(uMouse.x, 0.0, 1.0) * 0.45);
    col += mix(vec3(1.0), auraTint, uIsDark > 0.5 ? 0.62 : 0.42) * aura * (uIsDark > 0.5 ? 0.072 : 0.052);
  }

  // Silky 3-layer translucent GPU liquid wave melting seamlessly (0px seam) into live --page-bg
  float waveBand = mix(64.0, 44.0, uCompact);
  float py = vUv.y * cssRes.y;
  float wx = vUv.x * cssRes.x * 0.0044;
  float h3 = waveBand * (0.64 + 0.24 * sin(wx * 1.00 + uTime * 0.36 + uScroll * 1.3)
                               + 0.08 * sin(wx * 2.05 - uTime * 0.24));
  float h2 = waveBand * (0.44 + 0.21 * sin(wx * 1.18 - uTime * 0.50 + 1.85 - uScroll * 1.0)
                               + 0.07 * sin(wx * 2.35 + uTime * 0.32));
  float h1 = max(3.0, waveBand * (0.24 + 0.18 * sin(wx * 0.92 + uTime * 0.62 + 4.1 + uScroll * 0.7)
                                        + 0.05 * sin(wx * 1.85 - uTime * 0.40)));
  float m3 = 1.0 - smoothstep(h3 - 1.3, h3 + 1.3, py);
  float m2 = 1.0 - smoothstep(h2 - 1.3, h2 + 1.3, py);
  float m1 = 1.0 - smoothstep(h1 - 1.1, h1 + 1.1, py);
  col = mix(col, uPageBg, m3 * 0.28);
  col = mix(col, uPageBg, m2 * 0.52);
  col = mix(col, uPageBg, m1);

  fragColor = vec4(col, 1.0);
}
`;

const NOOP_HERO = {
  onThemeChange() {},
  onRouteChange() {},
  destroy() {},
};

export function mountHeroStage(heroEl = document.querySelector('.site-hero[data-hic-hero]')) {
  if (!heroEl || !canUseHic()) {
    setHeroActive(false);
    return NOOP_HERO;
  }

  const heroVisual = heroEl.querySelector('.hero-visual[data-hero-drawable]');
  if (!heroVisual) {
    setHeroActive(false);
    return NOOP_HERO;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-hic-canvas';
  canvas.setAttribute('content', 'drawable');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1;';

  const originalNextSibling = heroVisual.nextSibling;
  heroVisual.setAttribute('drawable', '');
  canvas.appendChild(heroVisual);

  if (originalNextSibling && originalNextSibling.parentNode === heroEl) {
    heroEl.insertBefore(canvas, originalNextSibling);
  } else {
    const staticWave = heroEl.querySelector('.hero-wave');
    if (staticWave) {
      heroEl.insertBefore(canvas, staticWave);
    } else {
      heroEl.appendChild(canvas);
    }
  }

  const ctxRecord = createContext(canvas, 'hero-stage', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
  });

  const restoreDom = () => {
    heroVisual.removeAttribute('drawable');
    delete heroEl.dataset.hicReady;
    if (canvas.contains(heroVisual)) {
      if (originalNextSibling && originalNextSibling.parentNode === heroEl) {
        heroEl.insertBefore(heroVisual, originalNextSibling);
      } else {
        heroEl.prepend(heroVisual);
      }
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  };

  if (!ctxRecord) {
    restoreDom();
    setHeroActive(false);
    return NOOP_HERO;
  }

  const { gl } = ctxRecord;
  const program = createProgram(gl, FULLSCREEN_VS, HERO_STAGE_FS);
  if (!program) {
    disposeContext(ctxRecord);
    restoreDom();
    setHeroActive(false);
    return NOOP_HERO;
  }

  const quad = createQuadVAO(gl);
  const domTex = createTexture(gl);

  let destroyed = false;
  let hasUploaded = false;
  let readyMarked = false;
  let readyTimer = 0;
  let paintQueued = false;
  let rafId = 0;
  let isVisible = true;
  let startTime = performance.now();
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let pageBg = [0.955, 0.96, 0.98];
  let primary = [0.36, 0.52, 0.92];
  let isDark = 0.0;
  let isCompact = 0.0;

  let pointerTargetX = 0.5;
  let pointerTargetY = 0.5;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerTargetActive = 0.0;
  let pointerActive = 0.0;
  let scrollRatio = 0.0;
  let boundHeroImg = null;

  const refreshTokens = () => {
    isDark = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    isCompact = heroEl.dataset.heroVariant === 'compact' ? 1.0 : 0.0;
    pageBg = resolveCssColorRGB('var(--page-bg)', isDark > 0.5 ? [0.11, 0.12, 0.15] : [0.955, 0.96, 0.98]);
    primary = resolveCssColorRGB('var(--primary)', [0.36, 0.52, 0.92]);
  };

  const updateScroll = () => {
    const h = Math.max(1, heroEl.offsetHeight || 460);
    scrollRatio = Math.max(0, Math.min(1, (window.scrollY || 0) / h));
  };

  const renderFrame = (now) => {
    if (destroyed || !hasUploaded || canvas.width <= 0 || canvas.height <= 0) return;
    pointerX += (pointerTargetX - pointerX) * 0.08;
    pointerY += (pointerTargetY - pointerY) * 0.08;
    pointerActive += (pointerTargetActive - pointerActive) * 0.08;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(pageBg[0], pageBg[1], pageBg[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    program.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, domTex.texture);
    program.set1i('uDomTex', 0);
    program.set2f('uResolution', canvas.width, canvas.height);
    program.set1f('uDpr', dpr);
    program.set1f('uTime', (now - startTime) * 0.001);
    program.set1f('uScroll', scrollRatio);
    program.set2f('uMouse', pointerX, pointerY);
    program.set1f('uPointerActive', pointerActive);
    program.set1f('uIsDark', isDark);
    program.set1f('uCompact', isCompact);
    program.set3fv('uPageBg', pageBg);
    program.set3fv('uPrimary', primary);
    quad.draw();
  };

  const tick = (now) => {
    rafId = 0;
    if (destroyed || !isVisible || document.hidden) return;
    renderFrame(now);
    rafId = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (!destroyed && hasUploaded && isVisible && !document.hidden && !rafId) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const requestRepaint = () => {
    if (destroyed || paintQueued) return;
    paintQueued = true;
    try {
      canvas.requestPaint();
    } catch {
      paintQueued = false;
    }
  };

  const syncSize = () => {
    if (destroyed) return;
    const rect = heroEl.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || heroEl.offsetWidth || window.innerWidth));
    const cssH = Math.max(1, Math.round(rect.height || heroEl.offsetHeight || 200));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(1, Math.round(cssW * dpr));
    const nextH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    requestRepaint();
  };

  // Bind onpaint BEFORE first requestPaint() — strictly read-only GPU upload + draw!
  canvas.onpaint = () => {
    paintQueued = false;
    if (destroyed) return;
    const uploaded = uploadElementTexture(gl, canvas, heroVisual, domTex, canvas.width, canvas.height);
    if (!uploaded) return;
    try {
      canvas.updateElementGeometry(heroVisual, { canvasTransform: new DOMMatrix() });
    } catch {
      // Geometry sync optional if element detached mid-frame
    }
    hasUploaded = true;
    renderFrame(performance.now());
    if (!readyMarked) {
      readyMarked = true;
      readyTimer = setTimeout(() => {
        if (destroyed) return;
        heroEl.dataset.hicReady = 'true';
        setHeroActive(true);
        ensureLoop();
      }, 0);
    } else {
      ensureLoop();
    }
  };

  const onImgLoad = () => {
    if (destroyed) return;
    if (boundHeroImg && typeof boundHeroImg.decode === 'function') {
      boundHeroImg.decode().then(() => {
        if (!destroyed) requestRepaint();
      }).catch(() => {
        if (!destroyed) requestRepaint();
      });
    } else {
      requestRepaint();
    }
  };
  const bindHeroImg = () => {
    const img = heroVisual.querySelector('img.hero-img');
    if (boundHeroImg && boundHeroImg !== img) {
      boundHeroImg.removeEventListener('load', onImgLoad);
      boundHeroImg = null;
    }
    if (img && boundHeroImg !== img) {
      boundHeroImg = img;
      if (!img.complete) {
        img.addEventListener('load', onImgLoad, { once: true });
      } else if (typeof img.decode === 'function') {
        img.decode().then(() => {
          if (!destroyed) requestRepaint();
        }).catch(() => {});
      }
    }
  };

  const onPointerMove = (e) => {
    const rect = heroEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerTargetX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    pointerTargetY = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    pointerTargetActive = 1.0;
  };

  const onPointerLeave = () => {
    pointerTargetActive = 0.0;
  };

  const onScroll = () => updateScroll();
  const onVisibility = () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  };

  const onTransitionEnd = (e) => {
    if (e.target === heroEl && e.propertyName === 'height') {
      refreshTokens();
      syncSize();
    }
  };

  heroEl.addEventListener('pointermove', onPointerMove, { passive: true });
  heroEl.addEventListener('pointerleave', onPointerLeave, { passive: true });
  heroEl.addEventListener('transitionend', onTransitionEnd);
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  const resizeObs = new ResizeObserver(() => {
    refreshTokens();
    syncSize();
  });
  resizeObs.observe(heroEl);

  const intersectionObs = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      isVisible = Boolean(entry?.isIntersecting);
      if (isVisible) ensureLoop();
      else stopLoop();
    },
    { threshold: 0.01 }
  );
  intersectionObs.observe(heroEl);

  refreshTokens();
  updateScroll();
  bindHeroImg();
  syncSize();

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!destroyed) requestRepaint();
    });
  }

  return {
    onThemeChange() {
      if (destroyed) return;
      refreshTokens();
      requestRepaint();
    },
    onRouteChange() {
      if (destroyed) return;
      refreshTokens();
      updateScroll();
      bindHeroImg();
      syncSize();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      if (readyTimer) clearTimeout(readyTimer);
      canvas.onpaint = null;
      resizeObs.disconnect();
      intersectionObs.disconnect();
      heroEl.removeEventListener('pointermove', onPointerMove);
      heroEl.removeEventListener('pointerleave', onPointerLeave);
      heroEl.removeEventListener('transitionend', onTransitionEnd);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      if (boundHeroImg) boundHeroImg.removeEventListener('load', onImgLoad);
      program.destroy();
      quad.destroy();
      gl.deleteTexture(domTex.texture);
      disposeContext(ctxRecord);
      restoreDom();
      setHeroActive(false);
    },
  };
}
