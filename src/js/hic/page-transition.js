// Cinematic liquid-prism glass-curtain SPA page transition (520ms) powered by
// Chrome 158 native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Strictly viewport-bounded capture + deferred DOM swap outside onpaint + clean loseContext().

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

const TRANSITION_DURATION_MS = 520;

const PAGE_TRANSITION_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uOldTex;
uniform vec2 uResolution;
uniform float uProgress;    // 0..1 eased
uniform float uRawProgress; // 0..1 linear
uniform float uDpr;
uniform vec3 uPrimary;
uniform vec3 uAccentOrange;
uniform vec3 uAccentPink;

vec3 warmSunset(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 c1 = mix(uAccentOrange, uPrimary, smoothstep(0.0, 0.52, x));
  return mix(c1, uAccentPink, smoothstep(0.45, 1.0, x));
}

void main() {
  // Subtle radial depth zoom (1.0 -> 1.028) + graceful upward light-lift
  float zoom = 1.0 + uProgress * 0.028;
  float liftUv = (uProgress * 14.0 * uDpr) / max(1.0, uResolution.y);
  vec2 zoomedUv = (vUv - 0.5) / zoom + 0.5 - vec2(0.0, liftUv);

  // Smooth diagonal organic light-curtain sweeping from top-left to bottom-right
  float wave = sin(vUv.y * 6.8 - uRawProgress * 4.4) * 0.044
             + cos(vUv.x * 7.6 + uRawProgress * 3.6) * 0.028;
  float diag = vUv.x * 0.60 + (1.0 - vUv.y) * 0.40 + wave;
  float front = mix(-0.20, 1.24, uProgress);
  float feather = 0.135;

  // 1 = outgoing scene visible ahead of curtain, 0 = new live DOM revealed behind
  float oldMask = smoothstep(front - feather, front + feather, diag);
  float curtainBand = exp(-pow((diag - front) / 0.088, 2.0));
  float env = sin(clamp(uRawProgress, 0.0, 1.0) * 3.14159265);

  if (oldMask < 0.002 && curtainBand * env < 0.004) {
    fragColor = vec4(0.0);
    return;
  }

  // Diagonal liquid-prism glass refraction & RGB spectral fringe along curtain edge
  vec2 curtainDir = normalize(vec2(0.60, -0.40));
  float refractPx = curtainBand * env * 18.0 * uDpr;
  vec2 sampleBase = zoomedUv - (curtainDir * refractPx) / max(uResolution, vec2(1.0));

  float inBounds = step(0.0, sampleBase.x) * step(sampleBase.x, 1.0)
                 * step(0.0, sampleBase.y) * step(sampleBase.y, 1.0);

  vec2 dispUv = (curtainDir * curtainBand * env * 8.5 * uDpr) / max(uResolution, vec2(1.0));
  vec2 blurStep = (vec2(1.0) / max(uResolution, vec2(1.0))) * ((0.5 + curtainBand * 3.0) * uProgress * uDpr);

  vec4 cR = texture(uOldTex, clamp(sampleBase + dispUv, 0.001, 0.999));
  vec4 cG = texture(uOldTex, clamp(sampleBase, 0.001, 0.999));
  vec4 cB = texture(uOldTex, clamp(sampleBase - dispUv, 0.001, 0.999));
  vec4 f1 = texture(uOldTex, clamp(sampleBase + vec2( blurStep.x,  blurStep.y), 0.001, 0.999));
  vec4 f2 = texture(uOldTex, clamp(sampleBase + vec2(-blurStep.x, -blurStep.y), 0.001, 0.999));

  vec3 prismRgb = vec3(cR.r, cG.g, cB.b);
  vec3 frostedRgb = mix(prismRgb, (f1.rgb + f2.rgb) * 0.5, curtainBand * 0.36);
  float baseAlpha = cG.a * oldMask * inBounds * (1.0 - smoothstep(0.88, 1.0, uRawProgress));

  // Warm sunset glass-curtain edge glow (Orange -> Coral-Red -> Sakura-Pink)
  float edgeCore = exp(-pow((diag - front) / 0.036, 2.0)) * env;
  float gradT = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 2.8 + uRawProgress * 2.8);
  vec3 edgeCol = warmSunset(gradT);
  vec3 hotCore = mix(edgeCol, vec3(1.0, 0.95, 0.90), 0.52);

  float glowA = curtainBand * env * 0.48 + edgeCore * 0.62;
  vec3 outRgb = frostedRgb * baseAlpha + edgeCol * (curtainBand * env * 0.50) + hotCore * (edgeCore * 0.64);
  float outA = clamp(baseAlpha + glowA * 0.85, 0.0, 1.0);
  fragColor = vec4(min(outRgb, vec3(outA)), outA);
}
`;

let activeCancel = null;

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function runCssFallbackTransition(performDomSwap) {
  if (prefersReducedMotion()) {
    performDomSwap();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    performDomSwap();
    const nextShell = document.getElementById('page-shell');
    if (!nextShell || typeof nextShell.animate !== 'function') {
      resolve();
      return;
    }
    const anim = nextShell.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    anim.onfinish = () => resolve();
    anim.oncancel = () => resolve();
  });
}

function buildShellSnapshotSlot(fromShell, viewW, viewH, bgColor) {
  const fromRect = fromShell.getBoundingClientRect();
  const translateY = Number.isFinite(fromRect.top)
    ? Math.round(fromRect.top)
    : -Math.round(window.scrollY || 0);

  const slot = document.createElement('div');
  slot.setAttribute('drawable', '');
  slot.setAttribute('inert', '');
  slot.setAttribute('aria-hidden', 'true');
  slot.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;height:${viewH}px;max-height:${viewH}px;` +
    `background:transparent;overflow:hidden;contain:strict;box-sizing:border-box;pointer-events:none;`;

  // Fill page background with a soft top feather below the hero so the live hero blends cleanly
  const bgTop = Math.max(0, translateY);
  if (bgTop < viewH) {
    const backdrop = document.createElement('div');
    backdrop.style.cssText =
      `position:absolute;top:${bgTop}px;left:0;right:0;bottom:0;` +
      `background:linear-gradient(to bottom, transparent 0px, ${bgColor} 56px, ${bgColor} 100%);pointer-events:none;`;
    slot.appendChild(backdrop);
  }

  const inner = document.createElement('div');
  inner.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;` +
    `transform:translate3d(0,${translateY}px,0);box-sizing:border-box;pointer-events:none;`;

  const shellClone = sanitizeCaptureClone(fromShell.cloneNode(true));
  inner.appendChild(shellClone);
  slot.appendChild(inner);
  return slot;
}

export function runPageTransition({ fromShell = null, performDomSwap } = {}) {
  if (typeof activeCancel === 'function') {
    activeCancel();
    activeCancel = null;
  }

  const safeSwap = () => {
    if (typeof performDomSwap === 'function') performDomSwap();
  };

  if (!canUseHic() || !fromShell || typeof document === 'undefined' || !document.body) {
    return runCssFallbackTransition(safeSwap);
  }

  return new Promise((resolve) => {
    const viewW = Math.max(1, window.innerWidth);
    const viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.max(1, Math.round(viewW * dpr));
    const backingH = Math.max(1, Math.round(viewH * dpr));
    const bgColor =
      getComputedStyle(document.body).backgroundColor || resolveCssColorString('var(--page-bg)', '#f5f6fa');

    const canvas = document.createElement('canvas');
    canvas.className = 'page-transition-canvas';
    canvas.setAttribute('content', 'drawable');
    canvas.width = backingW;
    canvas.height = backingH;
    // z-index 35 sits cleanly beneath the frosted floating header (z-index 40)
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;z-index:35;pointer-events:none;display:block;';

    const oldSlot = buildShellSnapshotSlot(fromShell, viewW, viewH, bgColor);
    canvas.appendChild(oldSlot);
    document.body.appendChild(canvas);

    let finished = false;
    let swapped = false;
    let captured = false;
    let rafId = 0;
    let swapTimer = 0;
    let safetyTimer = 0;
    let ctxRecord = null;
    let program = null;
    let quad = null;
    let oldTex = null;
    const primaryRgb = resolveCssColorRGB('var(--primary)', [0.86, 0.33, 0.34]);
    const orangeRgb = resolveCssColorRGB('var(--accent-orange)', [1.0, 0.56, 0.28]);
    const pinkRgb = resolveCssColorRGB('var(--accent-pink)', [0.98, 0.34, 0.58]);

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
      if (!swapped) {
        swapped = true;
        safeSwap();
      }
      resolve();
    };

    const cancel = () => finish();
    activeCancel = cancel;

    ctxRecord = createContext(canvas, 'page-transition', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    const gl = ctxRecord?.gl;
    if (!gl) {
      finish();
      return;
    }

    program = createProgram(gl, FULLSCREEN_VS, PAGE_TRANSITION_FS);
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
        const raw = Math.min(1, (now - animStart) / TRANSITION_DURATION_MS);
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
      // Defer slot removal + DOM swap + window.scrollTo strictly outside canvas.onpaint!
      swapTimer = setTimeout(() => {
        if (finished) return;
        if (oldSlot.parentNode) oldSlot.parentNode.removeChild(oldSlot);
        if (!swapped) {
          swapped = true;
          safeSwap();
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
