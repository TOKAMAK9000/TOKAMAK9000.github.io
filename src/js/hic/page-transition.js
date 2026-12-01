// Restrained, crash-proof Chrome 158 html-in-canvas SPA page transition:
// optical frost-dissolve & subtle upward light-drift fade (340ms).
// Strictly viewport-bounded capture + deferred DOM swap outside onpaint.

import {
  canUseHic,
  prefersReducedMotion,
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

const TRANSITION_DURATION_MS = 340;

const PAGE_TRANSITION_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uOldTex;
uniform vec2 uResolution;
uniform float uProgress; // 0..1 eased
uniform float uDpr;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

void main() {
  // Subtle upward light-drift (~18px CSS) as outgoing page gently lifts away
  float liftCss = uProgress * 18.0;
  vec2 driftUv = vec2(vUv.x, vUv.y - (liftCss * uDpr) / max(1.0, uResolution.y));

  if (driftUv.y < 0.0 || driftUv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  // Gentle 5-tap optical frost softness growing smoothly with dissolve
  vec2 blurStep = (vec2(1.0) / max(uResolution, vec2(1.0))) * (uProgress * 3.2 * uDpr);
  vec4 c0 = texture(uOldTex, driftUv);
  vec4 c1 = texture(uOldTex, clamp(driftUv + vec2( blurStep.x,  blurStep.y), 0.0, 1.0));
  vec4 c2 = texture(uOldTex, clamp(driftUv + vec2(-blurStep.x,  blurStep.y), 0.0, 1.0));
  vec4 c3 = texture(uOldTex, clamp(driftUv + vec2( blurStep.x, -blurStep.y), 0.0, 1.0));
  vec4 c4 = texture(uOldTex, clamp(driftUv + vec2(-blurStep.x, -blurStep.y), 0.0, 1.0));
  vec4 frosted = c0 * 0.44 + (c1 + c2 + c3 + c4) * 0.14;

  // Soft vertical frost-veil dissolve with subtle fine organic grain
  float grain = (hash21(floor(vUv * uResolution * 0.25)) - 0.5) * 0.06;
  float veil = clamp(uProgress * 1.18 - (1.0 - vUv.y) * 0.18 + grain, 0.0, 1.0);
  float alpha = frosted.a * (1.0 - smoothstep(0.0, 1.0, veil));

  // Premultiplied alpha output
  fragColor = vec4(frosted.rgb * alpha, alpha);
}
`;

let activeCancel = null;

function easeOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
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

  // Fill page background only below the hero overlap zone so the live hero stays visible above
  const bgTop = Math.max(0, translateY + 52);
  if (bgTop < viewH) {
    const backdrop = document.createElement('div');
    backdrop.style.cssText =
      `position:absolute;top:${bgTop}px;left:0;right:0;bottom:0;background:${bgColor};pointer-events:none;`;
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
      const eased = easeOutCubic(rawProgress);
      gl.viewport(0, 0, backingW, backingH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      program.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, oldTex.texture);
      program.set1i('uOldTex', 0);
      program.set2f('uResolution', backingW, backingH);
      program.set1f('uProgress', eased);
      program.set1f('uDpr', dpr);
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
