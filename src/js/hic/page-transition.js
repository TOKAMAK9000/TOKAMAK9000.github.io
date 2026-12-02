// Sleek Optical Frosted-Glass SPA page transition (360ms) powered by
// Chrome 158 native html-in-canvas WebGL2 (`<canvas content="drawable">`).
// Captures the full outgoing viewport below the floating header (hero + shell + footer),
// swaps DOM cleanly outside onpaint, and disposes its transient context on completion.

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

const TRANSITION_DURATION_MS = 360;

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

float sq(float x) {
  return x * x;
}

void main() {
  // Gentle radial depth morph (1.0 -> 1.014) + subtle optical lift
  float zoom = 1.0 + uProgress * 0.014;
  float liftUv = (uProgress * 6.0 * uDpr) / max(1.0, uResolution.y);
  vec2 zoomedUv = (vUv - 0.5) / zoom + 0.5 - vec2(0.0, liftUv);

  // Smooth architectural diagonal frosted refraction wipe
  float wave = sin(vUv.y * 4.2 - uRawProgress * 3.0) * 0.012;
  float diag = vUv.x * 0.62 + (1.0 - vUv.y) * 0.38 + wave;
  float front = mix(-0.16, 1.18, uProgress);
  float feather = 0.11;

  // 1 = outgoing scene visible ahead of glass front, 0 = new live DOM revealed behind
  float oldMask = smoothstep(front - feather, front + feather, diag);
  float glassBand = exp(-sq((diag - front) / 0.072));
  float env = sin(clamp(uRawProgress, 0.0, 1.0) * 3.14159265);

  if (oldMask < 0.002 && glassBand * env < 0.004) {
    fragColor = vec4(0.0);
    return;
  }

  // Diagonal curved-glass Snell refraction + micro optical dispersion
  vec2 curtainDir = normalize(vec2(0.62, -0.38));
  vec2 invRes = vec2(1.0) / max(uResolution, vec2(1.0));
  float refractPx = glassBand * env * 12.0 * uDpr;
  vec2 sampleBase = zoomedUv - curtainDir * refractPx * invRes;

  float inBounds = step(0.0, sampleBase.x) * step(sampleBase.x, 1.0)
                 * step(0.0, sampleBase.y) * step(sampleBase.y, 1.0);

  vec2 dispUv = curtainDir * (glassBand * env * 3.4 * uDpr) * invRes;
  vec4 cR = texture(uOldTex, clamp(sampleBase + dispUv, 0.001, 0.999));
  vec4 cG = texture(uOldTex, clamp(sampleBase, 0.001, 0.999));
  vec4 cB = texture(uOldTex, clamp(sampleBase - dispUv, 0.001, 0.999));
  vec3 prismRgb = vec3(cR.r, cG.g, cB.b);

  // Crisp 4-tap rotated frosted-glass diffusion along the glass boundary
  vec2 blurStep = invRes * ((0.6 + glassBand * 3.8) * env * uDpr);
  vec3 f1 = texture(uOldTex, clamp(sampleBase + vec2( blurStep.x,  blurStep.y), 0.001, 0.999)).rgb;
  vec3 f2 = texture(uOldTex, clamp(sampleBase + vec2(-blurStep.x, -blurStep.y), 0.001, 0.999)).rgb;
  vec3 f3 = texture(uOldTex, clamp(sampleBase + vec2(-blurStep.x,  blurStep.y), 0.001, 0.999)).rgb;
  vec3 f4 = texture(uOldTex, clamp(sampleBase + vec2( blurStep.x, -blurStep.y), 0.001, 0.999)).rgb;
  vec3 blurRgb = (f1 + f2 + f3 + f4) * 0.25;
  vec3 frostedRgb = mix(prismRgb, blurRgb, clamp(glassBand * 0.52, 0.0, 0.56));

  float baseAlpha = cG.a * oldMask * inBounds * (1.0 - smoothstep(0.86, 1.0, uRawProgress));

  // Whisper-thin optical glass specular edge with subtle ~24% single-accent glint on hairline
  float edgeHairline = exp(-sq((diag - front) / 0.018)) * env;
  float edgeLightBias = 0.76 + 0.24 * clamp(vUv.y - vUv.x * 0.25 + 0.2, 0.0, 1.0);
  float hairA = edgeHairline * 0.22 * edgeLightBias;
  float bandA = glassBand * env * 0.055 * edgeLightBias;
  float specA = clamp(hairA + bandA, 0.0, 0.30);
  float hairShare = hairA / max(0.0001, hairA + bandA);
  vec3 specCol = mix(vec3(1.0), uPrimary, 0.24 * hairShare);

  // Porter-Duff src-over of optical glass edge specular over frosted outgoing scene
  vec3 outRgb = (specCol * specA) + (frostedRgb * baseAlpha) * (1.0 - specA);
  float outA = clamp(specA + baseAlpha * (1.0 - specA), 0.0, 1.0);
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

function decodeSnapshotImages(slot, viewW, viewH, timeoutMs = 180) {
  const imgs = Array.from(slot.querySelectorAll('img'));
  if (!imgs.length) return Promise.resolve();
  const pending = [];
  for (const img of imgs) {
    if (img.classList.contains('profile-avatar')) {
      img.style.filter = '';
    }
    if (!img.getAttribute('src') && !img.currentSrc) continue;
    const rect = img.getBoundingClientRect();
    if (rect.bottom < -32 || rect.top > viewH + 32 || rect.right < -32 || rect.left > viewW + 32) {
      continue;
    }
    img.decoding = 'sync';
    img.loading = 'eager';
    const loaded =
      img.complete && img.naturalWidth > 0
        ? Promise.resolve()
        : new Promise((resolve) => {
            const done = () => {
              img.removeEventListener('load', done);
              img.removeEventListener('error', done);
              resolve();
            };
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
    pending.push(
      loaded.then(() => {
        if (img.naturalWidth > 0 && typeof img.decode === 'function') {
          return img.decode().catch(() => {});
        }
        return undefined;
      })
    );
  }
  if (!pending.length) return Promise.resolve();
  return Promise.race([
    Promise.all(pending),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

function buildViewportSnapshotSlot(fromShell, viewW, viewH, bgColor) {
  const slot = document.createElement('div');
  slot.setAttribute('drawable', '');
  slot.setAttribute('inert', '');
  slot.setAttribute('aria-hidden', 'true');
  slot.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;height:${viewH}px;max-height:${viewH}px;` +
    `background:${bgColor};overflow:hidden;contain:strict;box-sizing:border-box;pointer-events:none;`;

  // Capture the full outgoing document flow beneath the persistent floating header
  // (hero + shell + footer) at its exact scroll offset so home <-> compact height
  // changes never expose a double avatar or overlapping cards during the reveal.
  const scrollWrap = document.createElement('div');
  scrollWrap.style.cssText =
    `position:absolute;top:0;left:0;width:${viewW}px;min-height:${viewH}px;` +
    `display:flex;flex-direction:column;` +
    `transform:translate3d(0,${-Math.round(window.scrollY || 0)}px,0);` +
    `box-sizing:border-box;pointer-events:none;`;

  const flowNodes = [
    document.querySelector('.site-hero'),
    fromShell || document.querySelector('#page-shell'),
    document.querySelector('.site-footer'),
  ];
  for (const el of flowNodes) {
    if (!el) continue;
    const clone = sanitizeCaptureClone(el.cloneNode(true));
    scrollWrap.appendChild(clone);
  }
  slot.appendChild(scrollWrap);
  return slot;
}

export function runPageTransition({ fromShell = null, performDomSwap } = {}) {
  if (typeof activeCancel === 'function') {
    activeCancel();
    activeCancel = null;
  }

  const safeSwap = (hicActive = false) => {
    if (typeof performDomSwap === 'function') performDomSwap({ hicActive });
  };

  if (!canUseHic() || !fromShell || typeof document === 'undefined' || !document.body) {
    return runCssFallbackTransition(() => safeSwap(false));
  }

  return new Promise((resolve) => {
    const viewW = Math.max(1, document.documentElement.clientWidth || window.innerWidth);
    const viewH = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.max(1, Math.ceil(viewW * dpr));
    const backingH = Math.max(1, Math.ceil(viewH * dpr));
    const bgColor =
      getComputedStyle(document.body).backgroundColor || resolveCssColorString('var(--page-bg)', '#f6f6f7');
    const primary = resolveCssColorRGB('var(--primary)', [0.85, 0.56, 0.18]);

    const canvas = document.createElement('canvas');
    canvas.className = 'page-transition-canvas';
    canvas.setAttribute('content', 'drawable');
    canvas.width = backingW;
    canvas.height = backingH;
    // z-index 35 sits cleanly beneath the frosted floating header (z-index 40);
    // explicit viewW x viewH px prevents scrollbar aspect mismatch vs oldSlot.
    canvas.style.cssText =
      `position:fixed;top:0;left:0;width:${viewW}px;height:${viewH}px;z-index:35;pointer-events:none;display:block;`;

    const oldSlot = buildViewportSnapshotSlot(fromShell, viewW, viewH, bgColor);
    canvas.appendChild(oldSlot);
    document.body.appendChild(canvas);

    let finished = false;
    let swapped = false;
    let captured = false;
    let readyToCapture = false;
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
        safeSwap(false);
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
      program.set3fv('uPrimary', primary);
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
      if (finished || captured || !readyToCapture) return;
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
          safeSwap(true);
        }
        startAnimation();
      }, 0);
    };

    safetyTimer = setTimeout(() => {
      if (!captured && !finished) finish();
    }, 900);

    // Ensure cloned visible <img> elements (hero banner, avatar, figures) are loaded
    // and decoded in the offscreen capture slot before requesting the first GPU paint.
    decodeSnapshotImages(oldSlot, viewW, viewH).then(() => {
      if (finished || captured) return;
      readyToCapture = true;
      try {
        canvas.requestPaint();
      } catch {
        finish();
      }
    });
  });
}
