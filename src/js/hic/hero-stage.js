// Physical Liquid-Glass SDVX hero stage powered by Chrome 158
// native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Pure physical optics: analytical water-glass wave ripples, Snell refraction,
// slope-only dispersion, clear crystal loupe, and neutral fluid horizon wave.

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

const RIPPLE_COUNT = 8;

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
uniform vec4 uRipples[8];

float sq(float x) {
  return x * x;
}

void main() {
  vec2 cssRes = uResolution / max(1.0, uDpr);
  float aspect = cssRes.x / max(1.0, cssRes.y);
  vec2 p = vec2(vUv.x * aspect, vUv.y);

  // 3-layer pure-neutral fluid horizon wave geometry (melts seamlessly into --page-bg)
  float waveBand = mix(72.0, 44.0, uCompact);
  float py = vUv.y * cssRes.y;
  float wx = vUv.x * cssRes.x * 0.0042;
  float ptrSwell = uPointerActive
    * exp(-sq((vUv.x - uMouse.x) * 3.4))
    * (1.0 - smoothstep(0.0, 0.50, uMouse.y))
    * 6.0;

  float h3 = waveBand * (0.68 + 0.16 * sin(wx * 0.96 + uTime * 0.34 + uScroll * 1.1)
                              + 0.05 * sin(wx * 2.04 - uTime * 0.24)) + ptrSwell * 0.72;
  float h2 = waveBand * (0.45 + 0.15 * sin(wx * 1.18 - uTime * 0.46 + 1.85 - uScroll * 0.9)
                              + 0.05 * sin(wx * 2.35 + uTime * 0.30)) + ptrSwell * 0.85;
  float h1 = max(4.0, waveBand * (0.24 + 0.13 * sin(wx * 0.90 + uTime * 0.56 + 4.1 + uScroll * 0.65)
                                       + 0.04 * sin(wx * 1.82 - uTime * 0.38)) + ptrSwell * 0.52);

  float m3 = 1.0 - smoothstep(h3 - 1.35, h3 + 1.35, py);
  float m2 = 1.0 - smoothstep(h2 - 1.25, h2 + 1.25, py);
  float m1 = 1.0 - smoothstep(h1 - 1.10, h1 + 1.10, py);

  if (m1 > 0.999 && py < h1 - 2.0) {
    fragColor = vec4(0.0);
    return;
  }

  // 2.5D pointer + scroll UV parallax with safe 1.05 overscan (clamped +-0.016)
  float parallaxScale = mix(1.0, 0.48, uCompact);
  vec2 pointerShift = (uMouse - 0.5) * uPointerActive * vec2(-0.022, -0.015) * parallaxScale;
  float scrollShift = -uScroll * 0.014 * parallaxScale;
  vec2 parallaxOffset = clamp(pointerShift + vec2(0.0, scrollShift), vec2(-0.016), vec2(0.016));
  vec2 baseDomUv = (vUv - 0.5) / 1.05 + 0.5 + parallaxOffset;

  // True physical water-glass wave ripples: analytical 2D surface normal gradient
  vec2 rippleNormal = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 2.4 && rp.w > 0.001) {
      float isShock = step(0.95, rp.w);
      vec2 d = (vUv - rp.xy) * vec2(aspect, 1.0);
      float dist = length(d);
      vec2 dir = dist > 0.0005 ? (d / dist) : vec2(0.0, 1.0);
      float centerGuard = smoothstep(0.0, 0.012, dist);

      float speed = mix(0.40, 0.64, isShock);
      float front = age * speed;
      float sigma = mix(0.036, 0.048, isShock) + age * 0.032;
      float u = (dist - front) / max(0.004, sigma);
      float gauss = exp(-u * u);

      float attack = smoothstep(0.0, 0.035, age);
      float decay = exp(-age * mix(1.65, 1.05, isShock));
      float amp = attack * decay * rp.w * centerGuard;

      float omega = mix(2.9, 2.5, isShock);
      float dhdu = gauss * (-omega * sin(omega * u) - 2.0 * u * cos(omega * u));
      rippleNormal += dir * dhdu * amp * mix(0.24, 0.38, isShock);
    }
  }

  // Tactile Clear Crystal Loupe (convex optical glass lens centered smoothly at uMouse)
  vec2 loupeUvOffset = vec2(0.0);
  vec2 loupeDisp = vec2(0.0);
  float loupeSpec = 0.0;
  float loupeVis = uPointerActive * (1.0 - m2 * 0.85);
  if (loupeVis > 0.001) {
    vec2 mPos = vec2(uMouse.x * aspect, uMouse.y);
    vec2 ld = p - mPos;
    float r = length(ld);
    float lensR = mix(0.132, 0.112, uCompact);
    float rn = r / lensR;
    if (rn < 1.08) {
      vec2 lDir = r > 0.0005 ? (ld / r) : vec2(0.0, 1.0);
      float dome = smoothstep(1.0, 0.0, rn * rn);
      float magFactor = 0.105 * dome * dome * loupeVis;
      float bevelU = (rn - 0.92) / 0.075;
      float bevelSlope = -2.0 * bevelU * exp(-bevelU * bevelU) * smoothstep(0.55, 0.80, rn) * loupeVis;

      vec2 ldUv = vec2(ld.x / max(0.35, aspect), ld.y);
      vec2 lDirUv = vec2(lDir.x / max(0.35, aspect), lDir.y);
      loupeUvOffset = -ldUv * magFactor + lDirUv * bevelSlope * 0.0045;
      loupeDisp = lDirUv * bevelSlope * 0.0014;

      // Colorless white Fresnel rim specular + subtle overhead glass glaze
      vec2 keyDir2D = normalize(vec2(-0.46, 0.89));
      float rimLine = exp(-sq((rn - 0.975) / 0.024));
      float rimGlow = exp(-sq((rn - 0.965) / 0.055));
      float topCrescent = pow(max(0.0, dot(lDir, keyDir2D)), 2.4);
      float bottomBounce = pow(max(0.0, dot(lDir, -keyDir2D)), 3.4) * 0.42;
      float fresnelRim = rimLine * (0.14 + 0.58 * topCrescent + 0.36 * bottomBounce)
                       + rimGlow * (0.04 + 0.14 * topCrescent);
      float domeGlint = smoothstep(0.95, 0.18, rn) * sq(max(0.0, dot(ld / lensR, keyDir2D))) * 0.065;
      loupeSpec = (fresnelRim * 0.48 + domeGlint) * loupeVis;
    }
  }

  // Snell refraction + slope-only micro physical optical dispersion (zero color when calm)
  vec2 refractUv = clamp(
    vec2(rippleNormal.x / max(0.35, aspect), rippleNormal.y) * 0.032 + loupeUvOffset,
    vec2(-0.030),
    vec2(0.030)
  );
  vec2 sampleUv = clamp(baseDomUv + refractUv, vec2(0.002), vec2(0.998));
  vec2 dispUv = clamp(
    vec2(rippleNormal.x / max(0.35, aspect), rippleNormal.y) * 0.0048 + loupeDisp,
    vec2(-0.0055),
    vec2(0.0055)
  );

  vec4 sR = texture(uDomTex, clamp(sampleUv + dispUv, vec2(0.001), vec2(0.999)));
  vec4 sG = texture(uDomTex, sampleUv);
  vec4 sB = texture(uDomTex, clamp(sampleUv - dispUv, vec2(0.001), vec2(0.999)));
  vec3 col = vec3(
    mix(uPageBg.r, sR.r, sR.a),
    mix(uPageBg.g, sG.g, sG.a),
    mix(uPageBg.b, sB.b, sB.a)
  );

  // Colorless directional Blinn-Phong specular glint off tilted liquid normal + loupe glass
  float slopeMag = length(rippleNormal);
  if (slopeMag > 0.004) {
    vec3 N = normalize(vec3(-rippleNormal.x * 2.1, -rippleNormal.y * 2.1, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L1 = normalize(vec3(-0.36, 0.62, 0.70));
    vec3 L2 = normalize(vec3(0.44, -0.32, 0.84));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float waveMask = smoothstep(0.015, 0.12, slopeMag);
    float spec1 = pow(max(0.0, dot(N, H1)), 44.0) * 0.50 + pow(max(0.0, dot(N, H1)), 140.0) * 0.55;
    float spec2 = pow(max(0.0, dot(N, H2)), 36.0) * 0.22;
    float glint = (spec1 + spec2) * waveMask * mix(0.62, 0.74, uIsDark);
    col = mix(col, vec3(1.0), clamp(glint, 0.0, 0.72));
  }
  if (loupeSpec > 0.001) {
    col = mix(col, vec3(1.0), clamp(loupeSpec * mix(0.85, 0.78, uIsDark), 0.0, 0.58));
  }

  // Smooth 3-layer pure-neutral uPageBg fluid horizon wave (0-1/255 delta into --page-bg)
  col = mix(col, uPageBg, m3 * 0.28);
  col = mix(col, uPageBg, m2 * 0.56);

  // Whisper-thin pure white/silver glass meniscus hairline (0.28 light / 0.10 dark)
  float menAlpha = mix(0.28, 0.10, uIsDark);
  float meniscus2 = exp(-sq((py - h2) / 1.15)) * (1.0 - m1);
  col = mix(col, vec3(1.0), meniscus2 * menAlpha * 0.36);

  float heroAlpha = 1.0 - m1;
  float meniscus1 = exp(-sq((py - h1) / 1.15)) * smoothstep(h1 - 1.4, h1 + 0.6, py) * menAlpha;

  // Porter-Duff src-over of colorless glass meniscus over heroAlpha
  vec3 premultRgb = vec3(meniscus1) + (col * heroAlpha) * (1.0 - meniscus1);
  float outA = clamp(meniscus1 + heroAlpha * (1.0 - meniscus1), 0.0, 1.0);
  fragColor = vec4(min(premultRgb, vec3(outA)), outA);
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
  const savedHeroBg = heroEl.style.backgroundColor;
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
    heroEl.style.backgroundColor = savedHeroBg;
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

  let pageBg = [0.9647, 0.9647, 0.9686];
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

  // Ring buffer of 8 interactive fluid ripples: (x, y, birthTimeSec, strength)
  const rippleData = new Float32Array(RIPPLE_COUNT * 4);
  for (let i = 0; i < RIPPLE_COUNT; i += 1) {
    rippleData[i * 4 + 2] = -100.0;
  }
  let rippleCursor = 0;
  let lastRippleX = -10;
  let lastRippleY = -10;
  let lastRippleAt = 0;

  const seedRipple = (nx, ny, strength) => {
    const idx = rippleCursor * 4;
    rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT;
    rippleData[idx] = Math.max(0, Math.min(1, nx));
    rippleData[idx + 1] = Math.max(0, Math.min(1, ny));
    rippleData[idx + 2] = (performance.now() - startTime) * 0.001;
    rippleData[idx + 3] = strength;
  };

  const refreshTokens = () => {
    isDark = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    isCompact = heroEl.dataset.heroVariant === 'compact' ? 1.0 : 0.0;
    pageBg = resolveCssColorRGB(
      'var(--page-bg)',
      isDark > 0.5 ? [0.0431, 0.0431, 0.0510] : [0.9647, 0.9647, 0.9686]
    );
  };

  const updateScroll = () => {
    const h = Math.max(1, heroEl.offsetHeight || 480);
    scrollRatio = Math.max(0, Math.min(1, (window.scrollY || 0) / h));
  };

  const renderFrame = (now) => {
    if (destroyed || !hasUploaded || canvas.width <= 0 || canvas.height <= 0) return;
    pointerX += (pointerTargetX - pointerX) * 0.1;
    pointerY += (pointerTargetY - pointerY) * 0.1;
    pointerActive += (pointerTargetActive - pointerActive) * 0.09;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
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
    program.set4fv('uRipples[0]', rippleData);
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
      if (hasUploaded) {
        // Re-render cached DOM texture immediately so SPA height transitions never flash blank
        renderFrame(performance.now());
      }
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
        heroEl.style.backgroundColor = 'transparent';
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
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    pointerTargetX = nx;
    pointerTargetY = ny;
    pointerTargetActive = 1.0;

    const now = performance.now();
    const dist = Math.hypot(nx - lastRippleX, ny - lastRippleY);
    if (dist >= 0.038 || (dist >= 0.012 && now - lastRippleAt >= 90)) {
      const speedBoost = Math.min(0.28, dist * 2.2);
      seedRipple(nx, ny, 0.48 + speedBoost);
      lastRippleX = nx;
      lastRippleY = ny;
      lastRippleAt = now;
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target?.closest?.('a, button')) return;
    const rect = heroEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    pointerTargetX = nx;
    pointerTargetY = ny;
    pointerTargetActive = 1.0;
    // Strong luminous acoustic shockwave on hero click!
    seedRipple(nx, ny, 1.28);
    lastRippleX = nx;
    lastRippleY = ny;
    lastRippleAt = performance.now();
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
  heroEl.addEventListener('pointerdown', onPointerDown, { passive: true });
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
      heroEl.removeEventListener('pointerdown', onPointerDown);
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
