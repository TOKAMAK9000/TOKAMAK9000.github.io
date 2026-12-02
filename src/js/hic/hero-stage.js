// Cinematic interactive liquid-glass SDVX hero stage powered by Chrome 158
// native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Harmonized with warm Orange / Red / Pink OKLCH palette; degrades seamlessly to CSS.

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
uniform vec3 uPrimary;
uniform vec3 uAccentOrange;
uniform vec3 uAccentPink;
uniform vec4 uRipples[8];

mat2 rot2d(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float bokehOrb(vec2 p, vec2 center, float radius) {
  float dist = length(p - center);
  float disc = smoothstep(radius, radius * 0.42, dist) * 0.45;
  float ring = exp(-pow((dist - radius * 0.72) / max(0.002, radius * 0.28), 2.0)) * 0.32;
  float glow = exp(-(dist * dist) / max(0.0001, radius * radius * 2.2)) * 0.38;
  return disc + ring + glow;
}

float prismStar(vec2 p, vec2 center, float radius, float angle) {
  vec2 d = rot2d(angle) * (p - center);
  float dist = length(d);
  float diamond = smoothstep(radius * 0.58, radius * 0.08, abs(d.x) + abs(d.y));
  float spikeX = exp(-abs(d.y) / max(0.0006, radius * 0.14)) * exp(-abs(d.x) / max(0.002, radius * 1.65));
  float spikeY = exp(-abs(d.x) / max(0.0006, radius * 0.14)) * exp(-abs(d.y) / max(0.002, radius * 1.65));
  float halo = exp(-(dist * dist) / max(0.0001, radius * radius * 1.8)) * 0.34;
  return diamond * 0.72 + (spikeX + spikeY) * 0.44 + halo;
}

vec3 warmTriColor(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 c1 = mix(uAccentOrange, uPrimary, smoothstep(0.0, 0.52, x));
  return mix(c1, uAccentPink, smoothstep(0.45, 1.0, x));
}

void main() {
  vec2 cssRes = uResolution / max(1.0, uDpr);
  float aspect = cssRes.x / max(1.0, cssRes.y);
  vec2 p = vec2(vUv.x * aspect, vUv.y);
  float calmScale = mix(1.0, 0.66, uCompact);

  // 2.5D pointer + scroll UV parallax with safe 1.05 overscan (0.0238 margin, offset clamped +-0.016)
  float parallaxScale = mix(1.0, 0.48, uCompact);
  vec2 pointerShift = (uMouse - 0.5) * uPointerActive * vec2(-0.024, -0.017) * parallaxScale;
  float scrollShift = -uScroll * 0.014 * parallaxScale;
  vec2 parallaxOffset = clamp(pointerShift + vec2(0.0, scrollShift), vec2(-0.016), vec2(0.016));
  vec2 baseDomUv = (vUv - 0.5) / 1.05 + 0.5 + parallaxOffset;

  // Multi-point interactive fluid liquid-glass refraction + RGB chromatic dispersion + caustics
  vec2 refractOffset = vec2(0.0);
  vec2 dispVec = vec2(0.0);
  vec3 causticGlow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 2.65 && rp.w > 0.001) {
      float isShock = step(0.95, rp.w);
      vec2 d = (vUv - rp.xy) * vec2(aspect, 1.0);
      float dist = length(d);
      vec2 dir = dist > 0.0005 ? (d / dist) : vec2(0.0, 1.0);

      float speed = mix(0.42, 0.68, isShock);
      float front = age * speed;
      float bandW = mix(0.046, 0.062, isShock) + age * 0.042;
      float attack = smoothstep(0.0, 0.035, age);
      float decay = exp(-age * mix(1.48, 0.92, isShock));
      float ring = exp(-pow((dist - front) / bandW, 2.0));
      float env = attack * decay * ring * rp.w;

      float phase = (dist - front) * mix(44.0, 34.0, isShock);
      float slope = (-sin(phase) + 0.36 * cos(phase * 0.5)) * env;
      refractOffset += vec2(dir.x / max(0.35, aspect), dir.y) * slope * mix(0.020, 0.028, isShock);
      dispVec += vec2(dir.x / max(0.35, aspect), dir.y) * (abs(slope) + env * 0.62);

      float crest = pow(max(0.0, cos(phase * 0.5)), 2.0);
      float shockRing = isShock * exp(-pow((dist - front) / max(0.014, bandW * 0.42), 2.0)) * attack * decay;
      float colorPhase = 0.5 + 0.5 * sin(dist * 6.5 - age * 2.6 + float(i) * 1.15);
      vec3 ringCol = mix(warmTriColor(colorPhase), vec3(1.0, 0.94, 0.90), shockRing * 0.52);
      causticGlow += ringCol * (env * (0.28 + 0.46 * crest) + shockRing * 0.68);
    }
  }

  vec2 clampedRefract = clamp(refractOffset, vec2(-0.032), vec2(0.032));
  vec2 refractedUv = clamp(baseDomUv + clampedRefract, vec2(0.002), vec2(0.998));
  vec2 disp = clamp(dispVec * 0.0052, vec2(-0.0075), vec2(0.0075));

  vec4 sR = texture(uDomTex, clamp(refractedUv + disp, vec2(0.001), vec2(0.999)));
  vec4 sG = texture(uDomTex, refractedUv);
  vec4 sB = texture(uDomTex, clamp(refractedUv - disp, vec2(0.001), vec2(0.999)));
  vec3 col = vec3(
    mix(uPageBg.r, sR.r, sR.a),
    mix(uPageBg.g, sG.g, sG.a),
    mix(uPageBg.b, sB.b, sB.a)
  );
  col += min(causticGlow, vec3(0.85)) * mix(0.68, 0.84, uIsDark);

  float upperMask = smoothstep(0.24, 0.84, vUv.y);
  float waveClear = smoothstep(0.14, 0.42, vUv.y);

  // Warm sunset-orange -> coral-red -> sakura-pink volumetric diagonal god-rays
  float rayShift = (uMouse.x - 0.5) * uPointerActive * 0.16;
  float diag1 = (vUv.x - rayShift) * 1.18 + vUv.y * 0.62;
  float diag2 = (vUv.x - rayShift * 0.6) * 0.84 + vUv.y * 0.78;
  float rayA = pow(0.5 + 0.5 * sin(diag1 * 7.2 - uTime * 0.24 + uScroll * 0.65), 3.2);
  float rayB = pow(0.5 + 0.5 * sin(diag2 * 4.6 + uTime * 0.17 + 1.3), 2.4);
  float rayFade = smoothstep(0.18, 0.92, vUv.y) * (0.62 + 0.38 * sin(uTime * 0.35 + vUv.x * 2.5));
  vec3 rayCol = mix(uAccentOrange, uAccentPink, smoothstep(0.12, 0.92, vUv.x));
  rayCol = mix(rayCol, vec3(1.0, 0.92, 0.86), 0.28);
  col += rayCol * (rayA * 0.68 + rayB * 0.32) * rayFade * mix(0.105, 0.088, uIsDark) * calmScale;

  // Layer 1 (far depth): luminous sakura/amber bokeh orbs rising gently with parallax
  vec2 farPar = (uMouse - 0.5) * uPointerActive * vec2(-0.045, -0.028) * aspect;
  vec3 bokehLight = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float sway = sin(uTime * (0.14 + fi * 0.023) + fi * 1.93) * 0.045;
    float bx = fract(0.06 + fi * 0.117 + sway) * aspect;
    float by = 0.28 + fract(fi * 0.371 + uTime * (0.015 + mod(fi, 3.0) * 0.005) + uScroll * 0.05) * 0.68;
    float rad = (0.022 + mod(fi, 3.0) * 0.011) * calmScale;
    float pulse = 0.55 + 0.45 * sin(uTime * (0.58 + fi * 0.14) + fi * 2.7);
    float orb = bokehOrb(p, vec2(bx, by) + farPar, rad) * pulse;
    vec3 orbCol = warmTriColor(fract(fi * 0.31 + 0.12));
    bokehLight += mix(orbCol, vec3(1.0, 0.94, 0.90), 0.25) * orb;
  }

  // Layer 2 (near depth): rotating crisp 4-point SDVX star/diamond prism sparkles
  vec2 nearPar = (uMouse - 0.5) * uPointerActive * vec2(-0.088, -0.052) * aspect;
  vec3 prismLight = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float sway = cos(uTime * (0.18 + fi * 0.021) + fi * 2.41) * 0.036;
    float sx = fract(0.11 + fi * 0.103 + sway) * aspect;
    float sy = 0.34 + fract(fi * 0.267 + uTime * (0.021 + mod(fi, 4.0) * 0.004) + uScroll * 0.09) * 0.62;
    float rad = (0.013 + mod(fi, 3.0) * 0.0055) * calmScale;
    float twinkle = 0.45 + 0.55 * sin(uTime * (1.05 + fi * 0.23) + fi * 4.1);
    float rot = uTime * (0.45 + mod(fi, 3.0) * 0.22) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0) + fi;
    float star = prismStar(p, vec2(sx, sy) + nearPar, rad, rot) * twinkle;
    vec3 starCol = mix(warmTriColor(fract(fi * 0.37)), vec3(1.0, 0.96, 0.92), 0.38);
    prismLight += starCol * star;
  }

  col += min(bokehLight, vec3(0.9)) * (0.45 + 0.55 * upperMask) * mix(0.11, 0.145, uIsDark) * calmScale;
  col += min(prismLight, vec3(1.1)) * (0.35 + 0.65 * upperMask) * mix(0.165, 0.21, uIsDark) * calmScale;

  // Rich warm sunset-orange -> sakura-pink optical cursor lens aura
  if (uPointerActive > 0.001) {
    vec2 mPos = vec2(uMouse.x * aspect, uMouse.y);
    float md = length(p - mPos);
    float coreBloom = exp(-md * md * 7.5) * uPointerActive * waveClear;
    float lensRing = exp(-pow((md - 0.14) / 0.055, 2.0)) * uPointerActive * waveClear * 0.28;
    vec3 auraCol = mix(uAccentOrange, uAccentPink, clamp(uMouse.x, 0.0, 1.0));
    vec3 warmCore = mix(vec3(1.0, 0.95, 0.90), auraCol, mix(0.52, 0.68, uIsDark));
    col += warmCore * (coreBloom + lensRing) * mix(0.135, 0.175, uIsDark);
  }

  // 4-Layer iridescent liquid horizon wave melting with 0px seam into live --page-bg
  float waveBand = mix(78.0, 48.0, uCompact);
  float py = vUv.y * cssRes.y;
  float wx = vUv.x * cssRes.x * 0.0044;
  float ptrSwell = uPointerActive * exp(-pow((vUv.x - uMouse.x) * 3.4, 2.0)) * (1.0 - smoothstep(0.0, 0.55, uMouse.y)) * 8.0;

  float h4 = waveBand * (0.80 + 0.16 * sin(wx * 0.85 - uTime * 0.30 + 0.6 + uScroll * 1.4)
                               + 0.06 * sin(wx * 1.92 + uTime * 0.22)) + ptrSwell * 0.7;
  float h3 = waveBand * (0.62 + 0.20 * sin(wx * 1.05 + uTime * 0.42 + uScroll * 1.15)
                               + 0.07 * sin(wx * 2.15 - uTime * 0.28)) + ptrSwell * 0.85;
  float h2 = waveBand * (0.43 + 0.18 * sin(wx * 1.22 - uTime * 0.54 + 1.9 - uScroll * 0.95)
                               + 0.06 * sin(wx * 2.45 + uTime * 0.36)) + ptrSwell * 0.95;
  float h1 = max(4.0, waveBand * (0.24 + 0.15 * sin(wx * 0.94 + uTime * 0.66 + 4.15 + uScroll * 0.7)
                                        + 0.05 * sin(wx * 1.88 - uTime * 0.44)) + ptrSwell * 0.55);

  float m4 = 1.0 - smoothstep(h4 - 1.6, h4 + 1.6, py);
  float m3 = 1.0 - smoothstep(h3 - 1.4, h3 + 1.4, py);
  float m2 = 1.0 - smoothstep(h2 - 1.3, h2 + 1.3, py);
  float m1 = 1.0 - smoothstep(h1 - 1.1, h1 + 1.1, py);

  float crestFlow = 0.5 + 0.5 * sin(vUv.x * 4.4 - uTime * 0.42);
  vec3 crestCol = mix(warmTriColor(crestFlow), vec3(1.0, 0.94, 0.90), 0.24);
  float ptrBoost = 1.0 + uPointerActive * exp(-pow((vUv.x - uMouse.x) * 4.2, 2.0)) * 0.55;

  col = mix(col, mix(uPageBg, crestCol, mix(0.22, 0.28, uIsDark)), m4 * 0.24);
  col = mix(col, uPageBg, m3 * 0.34);
  col = mix(col, uPageBg, m2 * 0.58);

  // Luminous warm orange -> coral -> pink specular crest highlights hugging the liquid wave ridges
  float ridge2 = exp(-pow((py - h2) / 2.6, 2.0)) * (1.0 - m1 * 0.9);
  float ridge1 = exp(-pow((py - h1) / 2.4, 2.0));
  col += crestCol * ridge2 * mix(0.36, 0.48, uIsDark) * ptrBoost;

  // Transparent cut-out below foreground wave h1 so live --page-bg + #ambient-stage-host
  // sunset aurora melt seamlessly into the hero curve with literal 0px seam!
  float heroAlpha = 1.0 - m1;
  float crestGlowA = ridge1 * smoothstep(h1 - 2.8, h1 + 1.2, py) * mix(0.56, 0.68, uIsDark) * ptrBoost;
  vec3 premultRgb = col * heroAlpha + crestCol * crestGlowA;
  float outA = clamp(heroAlpha + crestGlowA * 0.85, 0.0, 1.0);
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

  let pageBg = [0.972, 0.954, 0.946];
  let primary = [0.86, 0.33, 0.34];
  let accentOrange = [1.0, 0.56, 0.28];
  let accentPink = [0.98, 0.34, 0.58];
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
      isDark > 0.5 ? [0.115, 0.095, 0.105] : [0.972, 0.954, 0.946]
    );
    primary = resolveCssColorRGB('var(--primary)', [0.86, 0.33, 0.34]);
    accentOrange = resolveCssColorRGB('var(--accent-orange)', [1.0, 0.56, 0.28]);
    accentPink = resolveCssColorRGB('var(--accent-pink)', [0.98, 0.34, 0.58]);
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
    program.set3fv('uPrimary', primary);
    program.set3fv('uAccentOrange', accentOrange);
    program.set3fv('uAccentPink', accentPink);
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
