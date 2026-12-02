// Silky optical light-wave theme & hue transition powered by Chrome 158
// native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Degrades seamlessly to `document.startViewTransition` or crisp CSS.

import {
  canUseHic,
  prefersReducedMotion,
  resolveCssColorRGB,
  resolveCssColorString,
  sanitizeCaptureClone,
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

const RIPPLE_DURATION_MS = 680;

const THEME_RIPPLE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uOldTex;
uniform vec2 uResolution;
uniform vec2 uOrigin;     // Physical pixels (bottom-left WebGL origin)
uniform float uMaxRadius; // Physical pixels
uniform float uProgress;  // 0..1 eased
uniform float uRawProgress;
uniform float uDpr;
uniform vec3 uPrimary;       // New live --primary RGB
uniform vec3 uAccentOrange;  // New live --accent-orange RGB
uniform vec3 uAccentPink;    // New live --accent-pink RGB

vec3 warmPrism(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 c1 = mix(uAccentOrange, uPrimary, smoothstep(0.0, 0.5, x));
  return mix(c1, uAccentPink, smoothstep(0.46, 1.0, x));
}

void main() {
  vec2 px = vUv * uResolution;
  vec2 delta = px - uOrigin;
  float dist = length(delta);
  vec2 dir = dist > 0.001 ? delta / dist : vec2(0.0, 1.0);
  float angle = atan(delta.y, delta.x);

  // Subtle organic fluid meniscus undulation along the expanding wavefront
  float wobble = (sin(angle * 5.0 + uRawProgress * 5.2) * 5.5
                + cos(angle * 9.0 - uRawProgress * 7.4) * 2.8) * uDpr * sin(uRawProgress * 3.14159265);
  float radius = uProgress * uMaxRadius + wobble;
  float feather = mix(20.0, 42.0, uRawProgress) * uDpr;
  float rimWidth = mix(22.0, 44.0, uRawProgress) * uDpr;

  // Smooth radial reveal mask: 1 = old snapshot visible, 0 = new theme revealed
  float oldMask = smoothstep(radius - feather, radius + feather, dist);

  // Real wave-normal liquid-prism refraction + secondary trailing ripple
  float dFront = dist - radius;
  float waveBand = exp(-pow(dFront / max(1.0, rimWidth), 2.0));
  float trailWave = exp(-pow((dFront - 36.0 * uDpr) / max(1.0, rimWidth * 1.35), 2.0)) * 0.45;
  float env = sin(clamp(uRawProgress, 0.0, 1.0) * 3.14159265);
  float waveNormal = (waveBand * cos((dFront / max(1.0, rimWidth)) * 2.2) + trailWave * 0.6) * env;

  float refractPx = waveNormal * 18.0 * uDpr * smoothstep(0.02, 0.45, oldMask);
  vec2 baseUv = clamp(vUv - (dir * refractPx) / max(uResolution, vec2(1.0)), 0.001, 0.999);

  // Warm orange / red / pink spectral chromatic dispersion along the curved wavefront
  float dispPx = (waveBand + trailWave * 0.5) * env * 8.5 * uDpr * smoothstep(0.01, 0.35, oldMask);
  vec2 dispUv = (dir * dispPx) / max(uResolution, vec2(1.0));
  vec4 sR = texture(uOldTex, clamp(baseUv + dispUv * 1.15, 0.001, 0.999));
  vec4 sG = texture(uOldTex, baseUv);
  vec4 sB = texture(uOldTex, clamp(baseUv - dispUv * 1.05, 0.001, 0.999));
  vec3 oldRgb = vec3(sR.r, sG.g, sB.b);
  float oldAlpha = sG.a * oldMask;

  // Glowing hot-coral meniscus highlight shifting Orange -> Coral-Red -> Sakura-Pink (seamless 360°)
  float meniscusCore = exp(-pow(dFront / max(1.0, 11.0 * uDpr), 2.0)) * env;
  float prismPhase = 0.5 + 0.5 * sin(angle * 2.0 + uRawProgress * 4.2);
  vec3 prismCol = warmPrism(prismPhase);
  vec3 hotMeniscus = mix(prismCol, vec3(1.0, 0.95, 0.90), meniscusCore * 0.55);

  float outerHalo = waveBand * env * 0.54;
  float sharpCrest = meniscusCore * 0.68;
  vec3 rimLight = prismCol * outerHalo + hotMeniscus * sharpCrest;

  // Premultiplied alpha output for silky zero-fringe compositing
  vec3 outRgb = oldRgb * oldAlpha + rimLight;
  float outA = clamp(oldAlpha + outerHalo * 0.72 + sharpCrest * 0.82, 0.0, 1.0);
  fragColor = vec4(min(outRgb, vec3(outA)), outA);
}
`;

let activeCancel = null;

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function buildViewportSnapshotSlot(viewW, viewH, bgColor) {
  const slot = document.createElement('div');
  slot.setAttribute('drawable', '');
  slot.setAttribute('inert', '');
  slot.setAttribute('aria-hidden', 'true');
  slot.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;height:${viewH}px;max-height:${viewH}px;` +
    `background:${bgColor};overflow:hidden;contain:strict;box-sizing:border-box;pointer-events:none;`;

  const scrollWrap = document.createElement('div');
  scrollWrap.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;` +
    `transform:translate3d(0,${-Math.round(window.scrollY || 0)}px,0);` +
    `box-sizing:border-box;pointer-events:none;`;

  const flowSelectors = ['.site-hero', '#page-shell', '.site-footer'];
  for (const sel of flowSelectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const clone = sanitizeCaptureClone(el.cloneNode(true));
    scrollWrap.appendChild(clone);
  }
  slot.appendChild(scrollWrap);

  const header = document.querySelector('.site-header');
  if (header) {
    const headerClone = sanitizeCaptureClone(header.cloneNode(true));
    headerClone.style.position = 'absolute';
    headerClone.style.top = '0';
    headerClone.style.left = '0';
    headerClone.style.right = '0';
    headerClone.style.zIndex = '40';
    slot.appendChild(headerClone);
  }

  return slot;
}

export function runThemeRipple({
  originX = window.innerWidth * 0.85,
  originY = 32,
  applyTheme,
  onComplete = null,
} = {}) {
  if (typeof activeCancel === 'function') {
    activeCancel();
    activeCancel = null;
  }

  const safeApply = () => {
    if (typeof applyTheme === 'function') applyTheme();
  };

  if (!canUseHic() || typeof document === 'undefined' || !document.body) {
    if (!prefersReducedMotion() && typeof document.startViewTransition === 'function') {
      try {
        const vt = document.startViewTransition(() => safeApply());
        return vt.finished.catch(() => {}).finally(() => onComplete?.());
      } catch {
        safeApply();
        onComplete?.();
        return Promise.resolve();
      }
    }
    safeApply();
    onComplete?.();
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.max(1, Math.round(viewW * dpr));
    const backingH = Math.max(1, Math.round(viewH * dpr));

    const oxCss = Number.isFinite(originX) ? originX : viewW * 0.85;
    const oyCss = Number.isFinite(originY) ? originY : 32;
    const oxPx = oxCss * dpr;
    const oyPx = (viewH - oyCss) * dpr; // WebGL bottom-left origin
    const maxRadiusPx =
      Math.hypot(Math.max(oxCss, viewW - oxCss), Math.max(oyCss, viewH - oyCss)) * dpr + 48 * dpr;

    const bgColor =
      getComputedStyle(document.body).backgroundColor || resolveCssColorString('var(--page-bg)', '#f5f6fa');

    const canvas = document.createElement('canvas');
    canvas.className = 'theme-ripple-canvas';
    canvas.setAttribute('content', 'drawable');
    canvas.width = backingW;
    canvas.height = backingH;
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:9500;pointer-events:none;display:block;';

    const oldSlot = buildViewportSnapshotSlot(viewW, viewH, bgColor);
    canvas.appendChild(oldSlot);
    document.body.appendChild(canvas);

    let finished = false;
    let applied = false;
    let captured = false;
    let rafId = 0;
    let swapTimer = 0;
    let safetyTimer = 0;
    let ctxRecord = null;
    let program = null;
    let quad = null;
    let oldTex = null;
    let primaryRgb = [0.86, 0.33, 0.34];
    let orangeRgb = [1.0, 0.56, 0.28];
    let pinkRgb = [0.98, 0.34, 0.58];

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (swapTimer) clearTimeout(swapTimer);
      if (safetyTimer) clearTimeout(safetyTimer);
      canvas.onpaint = null;
      const gl = ctxRecord?.gl;
      if (gl) {
        if (program) program.destroy();
        if (quad) quad.destroy();
        if (oldTex) gl.deleteTexture(oldTex.texture);
      }
      if (ctxRecord) {
        disposeContext(ctxRecord);
        ctxRecord = null;
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (activeCancel === cancel) activeCancel = null;
    };

    const finish = () => {
      cleanup();
      if (!applied) {
        applied = true;
        safeApply();
      }
      onComplete?.();
      resolve();
    };

    const cancel = () => finish();
    activeCancel = cancel;

    ctxRecord = createContext(canvas, 'theme-ripple', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    const gl = ctxRecord?.gl;
    if (!gl) {
      finish();
      return;
    }

    program = createProgram(gl, FULLSCREEN_VS, THEME_RIPPLE_FS);
    if (!program) {
      finish();
      return;
    }
    quad = createQuadVAO(gl);
    oldTex = createTexture(gl);

    const drawFrame = (rawProgress) => {
      if (finished) return;
      const eased = easeInOutCubic(rawProgress);
      gl.viewport(0, 0, backingW, backingH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      program.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, oldTex.texture);
      program.set1i('uOldTex', 0);
      program.set2f('uResolution', backingW, backingH);
      program.set2f('uOrigin', oxPx, oyPx);
      program.set1f('uMaxRadius', maxRadiusPx);
      program.set1f('uProgress', eased);
      program.set1f('uRawProgress', rawProgress);
      program.set1f('uDpr', dpr);
      program.set3fv('uPrimary', primaryRgb);
      program.set3fv('uAccentOrange', orangeRgb);
      program.set3fv('uAccentPink', pinkRgb);
      quad.draw();
    };

    const startAnimation = () => {
      if (finished) return;
      const animStart = performance.now();
      const step = (now) => {
        if (finished) return;
        const raw = Math.min(1, (now - animStart) / RIPPLE_DURATION_MS);
        drawFrame(raw);
        if (raw >= 1) {
          finish();
          return;
        }
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    };

    // Bind onpaint BEFORE requestPaint(); keep onpaint 100% read-only GPU upload + draw!
    canvas.onpaint = () => {
      if (finished || captured) return;
      const ok = uploadElementTexture(gl, canvas, oldSlot, oldTex, backingW, backingH);
      if (!ok) {
        swapTimer = setTimeout(() => finish(), 0);
        return;
      }
      captured = true;
      drawFrame(0);
      // Defer DOM mutation (slot removal + theme switch) strictly outside canvas.onpaint!
      swapTimer = setTimeout(() => {
        if (finished) return;
        if (oldSlot.parentNode) oldSlot.parentNode.removeChild(oldSlot);
        if (!applied) {
          applied = true;
          safeApply();
        }
        primaryRgb = resolveCssColorRGB('var(--primary)', [0.86, 0.33, 0.34]);
        orangeRgb = resolveCssColorRGB('var(--accent-orange)', [1.0, 0.56, 0.28]);
        pinkRgb = resolveCssColorRGB('var(--accent-pink)', [0.98, 0.34, 0.58]);
        startAnimation();
      }, 0);
    };

    safetyTimer = setTimeout(() => {
      if (!captured && !finished) finish();
    }, 900);

    try {
      canvas.requestPaint();
    } catch {
      finish();
    }
  });
}
