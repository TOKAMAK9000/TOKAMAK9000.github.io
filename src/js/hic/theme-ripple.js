// Pure Optical Liquid-Glass wavefront theme & hue transition (560ms) powered by
// Chrome 158 native html-in-canvas WebGL2 (`<canvas content="drawable">`).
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

const RIPPLE_DURATION_MS = 560;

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
uniform vec3 uPrimary;

float sq(float x) {
  return x * x;
}

void main() {
  vec2 px = vUv * uResolution;
  vec2 delta = px - uOrigin;
  float dist = length(delta);
  vec2 dir = dist > 0.001 ? delta / dist : vec2(0.0, 1.0);

  // Precision circular optical curved-glass wavefront
  float radius = uProgress * uMaxRadius;
  float feather = mix(12.0, 24.0, uRawProgress) * uDpr;
  float rimWidth = mix(18.0, 34.0, uRawProgress) * uDpr;

  // Smooth radial reveal mask: 1 = old snapshot visible, 0 = new theme revealed
  float oldMask = smoothstep(radius - feather, radius + feather, dist);

  // Analytical curved-glass wave normal (Snell refraction) + delicate trailing secondary ripple
  float dFront = dist - radius;
  float u = dFront / max(1.0, rimWidth);
  float glassBand = exp(-u * u);
  float uTrail = (dFront - 22.0 * uDpr) / max(1.0, rimWidth * 1.15);
  float trailSlope = -2.0 * uTrail * exp(-uTrail * uTrail) * 0.28;
  float glassSlope = -2.0 * u * glassBand + trailSlope;

  float env = sin(clamp(uRawProgress, 0.0, 1.0) * 3.14159265);
  float refractPx = glassSlope * 20.0 * uDpr * env * smoothstep(0.02, 0.40, oldMask);
  vec2 baseUv = clamp(vUv - (dir * refractPx) / max(uResolution, vec2(1.0)), 0.001, 0.999);

  // Physically subtle thin-film RGB optical dispersion strictly along the curved glass slope
  float dispPx = abs(glassSlope) * env * 4.8 * uDpr * smoothstep(0.02, 0.35, oldMask);
  vec2 dispUv = (dir * dispPx) / max(uResolution, vec2(1.0));
  vec4 sR = texture(uOldTex, clamp(baseUv + dispUv, 0.001, 0.999));
  vec4 sG = texture(uOldTex, baseUv);
  vec4 sB = texture(uOldTex, clamp(baseUv - dispUv, 0.001, 0.999));
  vec3 oldRgb = vec3(sR.r, sG.g, sB.b);
  float oldAlpha = sG.a * oldMask;

  // Crisp optical glass Fresnel specular crest with subtle ~24% single-accent glint on hairline
  float crest = exp(-sq(dFront / max(1.0, 5.5 * uDpr)));
  float bevelSheen = exp(-sq((dFront - 4.0 * uDpr) / max(1.0, 14.0 * uDpr)));
  float lightCatch = 0.65 + 0.35 * max(0.0, dot(dir, normalize(vec2(-0.45, 0.89))));
  float crestA = crest * 0.44 * lightCatch * env;
  float sheenA = bevelSheen * 0.14 * lightCatch * env;
  float specA = clamp(crestA + sheenA, 0.0, 0.60);
  float crestShare = crestA / max(0.0001, crestA + sheenA);
  vec3 specCol = mix(vec3(1.0), uPrimary, 0.24 * crestShare);

  // Porter-Duff src-over of optical glass Fresnel specular over old snapshot
  vec3 outRgb = (specCol * specA) + (oldRgb * oldAlpha) * (1.0 - specA);
  float outA = clamp(specA + oldAlpha * (1.0 - specA), 0.0, 1.0);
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
      getComputedStyle(document.body).backgroundColor || resolveCssColorString('var(--page-bg)', '#f6f6f7');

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
    let primary = resolveCssColorRGB('var(--primary)', [0.85, 0.56, 0.18]);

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
      program.set3fv('uPrimary', primary);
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
          primary = resolveCssColorRGB('var(--primary)', primary);
        }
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
