// Full-viewport Zero-Pollution On-Demand Architectural Optics stage (Context #3).
// Mounts a single transparent WebGL2 canvas inside `#ambient-stage-host` (behind `.page-shell`).
// - At rest (no hovered card, no active click rings): outputs vec4(0.0) and auto-pauses RAF (0% idle GPU)
// - On card hover: crisp architectural SDF optical glass edge-light (dark) / neutral elevation (light)
// - On click anywhere: razor-thin colorless optical glass caustic ring fading cleanly in 680ms.

import {
  canUseAmbientGl,
  setAmbientActive,
  resolveCssColorRGB,
} from './capability.js';
import {
  FULLSCREEN_VS,
  createContext,
  disposeContext,
  createProgram,
  createQuadVAO,
} from './gl.js';

const CLICK_COUNT = 5;
const CLICK_DURATION_SEC = 0.68;

const AMBIENT_STAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uCssRes;
uniform float uTime;
uniform float uIsDark;
uniform float uAttenuation;
uniform vec3 uPrimary;

uniform vec4 uCardRect;    // (centerX, centerY, halfW, halfH) in CSS px (bottom-left origin)
uniform float uCardRadius; // CSS px
uniform float uCardAlpha;  // 0..1 smooth hover visibility

uniform vec2 uPointer;     // Current pointer CSS px (bottom-left origin)
uniform vec4 uClicks[5];   // (x, y, birthTime, strength) in CSS px

float sq(float x) {
  return x * x;
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 cssPos = vUv * uCssRes;
  vec3 accumRgb = vec3(0.0);
  float accumA = 0.0;

  // 1. Architectural optical glass edge-light / depth halo hugging hovered card SDF
  if (uCardAlpha > 0.002 && uCardRect.z > 2.0 && uCardRect.w > 2.0) {
    vec2 rel = cssPos - uCardRect.xy;
    float sdf = sdRoundBox(rel, uCardRect.zw, uCardRadius);
    float outerDist = max(sdf, 0.0);

    // Pointer-directional Fresnel bias
    vec2 toPtr = uPointer - uCardRect.xy;
    float ptrBias = 0.56;
    if (length(toPtr) > 1.0 && length(rel) > 1.0) {
      ptrBias = 0.40 + 0.60 * pow(max(0.0, dot(normalize(rel), normalize(toPtr))), 1.4);
    }

    float hairline = exp(-sq(max(sdf, -1.0) / 1.8));
    float softDiff = exp(-outerDist / 12.0);

    // Dark mode: monochrome silver-white optical rim light + 12px soft glass diffusion (alpha <= 0.14)
    float darkEdgeA = clamp(
      (hairline * 0.105 * (0.55 + 0.45 * ptrBias) + softDiff * 0.058 * ptrBias) * uCardAlpha,
      0.0,
      0.14
    );
    vec3 darkCardRgb = vec3(darkEdgeA);

    // Light mode: whisper-clean neutral architectural elevation shadow + crisp optical rim highlight
    float sdfShadow = sdRoundBox(rel + vec2(0.0, 4.0), uCardRect.zw, uCardRadius);
    float shadowOuter = max(sdfShadow, 0.0);
    float shadowA = exp(-shadowOuter / 16.0) * smoothstep(-4.0, 2.0, sdfShadow) * 0.062 * uCardAlpha;
    vec3 shadowCol = vec3(0.05, 0.055, 0.07);
    float lightSpecA = hairline * ptrBias * 0.10 * uCardAlpha;
    vec3 lightCardRgb = vec3(lightSpecA) + (shadowCol * shadowA) * (1.0 - lightSpecA);
    float lightCardA = lightSpecA + shadowA * (1.0 - lightSpecA);

    accumRgb = mix(lightCardRgb, darkCardRgb, uIsDark);
    accumA = mix(lightCardA, darkEdgeA, uIsDark);
  }

  // 2. Razor-thin colorless optical glass caustic ring on click (680ms clean fade)
  float clickAtten = mix(0.58, 1.0, uAttenuation);
  for (int i = 0; i < 5; i++) {
    vec4 ck = uClicks[i];
    float age = uTime - ck.z;
    if (age > 0.0 && age < 0.68 && ck.w > 0.001) {
      float t = age / 0.68;
      float invT = max(0.0, 1.0 - t);
      float ease = 1.0 - invT * invT * invT;
      float dist = length(cssPos - ck.xy);
      float radius = 8.0 + ease * 116.0;
      float band = mix(2.0, 3.8, t);

      float ring = exp(-sq((dist - radius) / band));
      float coreCrest = exp(-sq((dist - radius) / max(0.9, band * 0.42)));
      float env = smoothstep(0.0, 0.06, t) * pow(invT, 1.85) * ck.w * clickAtten;

      // Subtle neutral outer refraction contrast in light mode so clear glass reads cleanly on #f6f6f7
      float outerRef = exp(-sq((dist - (radius + 1.6)) / (band * 0.9))) * (1.0 - uIsDark);
      float refA = outerRef * env * 0.14;
      if (refA > 0.0005) {
        vec3 refCol = vec3(0.24, 0.26, 0.30);
        accumRgb = refCol * refA + accumRgb * (1.0 - refA);
        accumA = refA + accumA * (1.0 - refA);
      }

      // Pure white/silver specular ring with at most 12% whisper of active uPrimary at sharpest crest
      vec3 ringSpec = mix(vec3(0.76, 0.78, 0.82), vec3(1.0), max(uIsDark, coreCrest * 0.85));
      vec3 crestCol = mix(ringSpec, uPrimary, 0.12 * coreCrest);
      float ca = clamp((ring * 0.19 + coreCrest * 0.14) * env * mix(0.85, 1.05, uIsDark), 0.0, 0.34);
      if (ca > 0.0005) {
        accumRgb = crestCol * ca + accumRgb * (1.0 - ca);
        accumA = ca + accumA * (1.0 - ca);
      }
    }
  }

  if (accumA <= 0.0005) {
    fragColor = vec4(0.0);
    return;
  }

  fragColor = vec4(min(accumRgb, vec3(accumA)), clamp(accumA, 0.0, 1.0));
}
`;

const NOOP_AMBIENT = {
  onThemeChange() {},
  setPageMode() {},
  setHoveredCardRect() {},
  destroy() {},
};

export function mountAmbientStage(hostEl = document.getElementById('ambient-stage-host')) {
  if (!hostEl || !canUseAmbientGl()) {
    setAmbientActive(false);
    return NOOP_AMBIENT;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'ambient-gl-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  hostEl.appendChild(canvas);

  const ctxRecord = createContext(canvas, 'ambient-stage', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });

  if (!ctxRecord) {
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    setAmbientActive(false);
    return NOOP_AMBIENT;
  }

  const { gl } = ctxRecord;
  const program = createProgram(gl, FULLSCREEN_VS, AMBIENT_STAGE_FS);
  if (!program) {
    disposeContext(ctxRecord);
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    setAmbientActive(false);
    return NOOP_AMBIENT;
  }

  const quad = createQuadVAO(gl);
  const startTime = performance.now();

  let destroyed = false;
  let rafId = 0;
  let cssW = Math.max(1, window.innerWidth);
  let cssH = Math.max(1, window.innerHeight);

  let isDarkTarget = 0.0;
  let isDark = 0.0;
  let attenTarget = 1.0;
  let attenuation = 1.0;
  let primary = [0.85, 0.56, 0.18];

  let cardTargetCx = cssW * 0.5;
  let cardTargetCy = cssH * 0.5;
  let cardTargetHx = 0;
  let cardTargetHy = 0;
  let cardTargetRadius = 18;
  let cardTargetAlpha = 0;

  let cardCx = cardTargetCx;
  let cardCy = cardTargetCy;
  let cardHx = 0;
  let cardHy = 0;
  let cardRadius = 18;
  let cardAlpha = 0;

  let pointerTargetX = cssW * 0.5;
  let pointerTargetY = cssH * 0.5;
  let pointerX = pointerTargetX;
  let pointerY = pointerTargetY;

  const clickData = new Float32Array(CLICK_COUNT * 4);
  for (let i = 0; i < CLICK_COUNT; i += 1) {
    clickData[i * 4 + 2] = -100.0;
  }
  let clickCursor = 0;

  const hasActiveClicks = (nowSec) => {
    for (let i = 0; i < CLICK_COUNT; i += 1) {
      const birth = clickData[i * 4 + 2];
      const strength = clickData[i * 4 + 3];
      const age = nowSec - birth;
      if (strength > 0.001 && age >= -0.02 && age < CLICK_DURATION_SEC + 0.04) {
        return true;
      }
    }
    return false;
  };

  const hasActiveWork = (nowSec) =>
    cardTargetAlpha > 0.001 || cardAlpha > 0.0015 || hasActiveClicks(nowSec);

  const clearCanvas = () => {
    if (destroyed || canvas.width <= 0 || canvas.height <= 0) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const refreshTokens = () => {
    isDarkTarget = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    primary = resolveCssColorRGB('var(--primary)', [0.85, 0.56, 0.18]);
    if (!rafId) {
      isDark = isDarkTarget;
    }
  };

  const syncSize = () => {
    if (destroyed) return;
    cssW = Math.max(1, window.innerWidth);
    cssH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextW = Math.max(1, Math.round(cssW * dpr));
    const nextH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
      clearCanvas();
    }
  };

  const renderFrame = (nowSec) => {
    if (destroyed || canvas.width <= 0 || canvas.height <= 0) return;

    isDark += (isDarkTarget - isDark) * 0.18;
    attenuation += (attenTarget - attenuation) * 0.14;
    pointerX += (pointerTargetX - pointerX) * 0.24;
    pointerY += (pointerTargetY - pointerY) * 0.24;

    const cardLerp = cardAlpha < 0.02 && cardTargetAlpha > 0.5 ? 1.0 : 0.22;
    cardCx += (cardTargetCx - cardCx) * cardLerp;
    cardCy += (cardTargetCy - cardCy) * cardLerp;
    cardHx += (cardTargetHx - cardHx) * cardLerp;
    cardHy += (cardTargetHy - cardHy) * cardLerp;
    cardRadius += (cardTargetRadius - cardRadius) * cardLerp;
    cardAlpha += (cardTargetAlpha - cardAlpha) * (cardTargetAlpha > cardAlpha ? 0.22 : 0.16);
    if (cardTargetAlpha <= 0.001 && cardAlpha <= 0.0015) {
      cardAlpha = 0.0;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    program.use();
    program.set2f('uCssRes', cssW, cssH);
    program.set1f('uTime', nowSec);
    program.set1f('uIsDark', isDark);
    program.set1f('uAttenuation', attenuation);
    program.set3fv('uPrimary', primary);
    program.set4f('uCardRect', cardCx, cardCy, cardHx, cardHy);
    program.set1f('uCardRadius', cardRadius);
    program.set1f('uCardAlpha', cardAlpha);
    program.set2f('uPointer', pointerX, pointerY);
    program.set4fv('uClicks[0]', clickData);
    quad.draw();
  };

  const tick = (now) => {
    rafId = 0;
    if (destroyed || document.hidden) return;
    const nowSec = (now - startTime) * 0.001;
    if (!hasActiveWork(nowSec)) {
      cardAlpha = 0.0;
      isDark = isDarkTarget;
      attenuation = attenTarget;
      clearCanvas();
      return;
    }
    renderFrame(nowSec);
    if (!hasActiveWork(nowSec)) {
      cardAlpha = 0.0;
      clearCanvas();
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  const wakeLoop = () => {
    if (!destroyed && !document.hidden && !rafId) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const onPointerMove = (e) => {
    pointerTargetX = e.clientX;
    pointerTargetY = cssH - e.clientY;
    if (!rafId) {
      pointerX = pointerTargetX;
      pointerY = pointerTargetY;
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const cx = e.clientX;
    const cy = cssH - e.clientY;
    pointerTargetX = cx;
    pointerTargetY = cy;
    pointerX = cx;
    pointerY = cy;

    const idx = clickCursor * 4;
    clickCursor = (clickCursor + 1) % CLICK_COUNT;
    clickData[idx] = cx;
    clickData[idx + 1] = cy;
    clickData[idx + 2] = (performance.now() - startTime) * 0.001;
    clickData[idx + 3] = 1.0;
    wakeLoop();
  };

  const onResize = () => {
    syncSize();
    const nowSec = (performance.now() - startTime) * 0.001;
    if (hasActiveWork(nowSec)) wakeLoop();
  };

  const onVisibility = () => {
    if (document.hidden) {
      stopLoop();
    } else {
      const nowSec = (performance.now() - startTime) * 0.001;
      if (hasActiveWork(nowSec)) wakeLoop();
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  refreshTokens();
  isDark = isDarkTarget;
  syncSize();
  clearCanvas();
  setAmbientActive(true);

  return {
    onThemeChange() {
      if (destroyed) return;
      refreshTokens();
      const nowSec = (performance.now() - startTime) * 0.001;
      if (hasActiveWork(nowSec)) wakeLoop();
    },
    setPageMode(mode) {
      if (destroyed) return;
      attenTarget = mode === 'post' ? 0.55 : 1.0;
      if (!rafId) attenuation = attenTarget;
    },
    setHoveredCardRect(rectOrNull) {
      if (destroyed) return;
      if (!rectOrNull || rectOrNull.width <= 0 || rectOrNull.height <= 0) {
        if (cardTargetAlpha > 0 || cardAlpha > 0.0015) {
          cardTargetAlpha = 0.0;
          wakeLoop();
        }
        return;
      }
      cardTargetCx = rectOrNull.left + rectOrNull.width * 0.5;
      cardTargetCy = cssH - (rectOrNull.top + rectOrNull.height * 0.5);
      cardTargetHx = rectOrNull.width * 0.5;
      cardTargetHy = rectOrNull.height * 0.5;
      cardTargetRadius = Number.isFinite(rectOrNull.radius) ? rectOrNull.radius : 18;
      cardTargetAlpha = 1.0;
      wakeLoop();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      program.destroy();
      quad.destroy();
      disposeContext(ctxRecord);
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      setAmbientActive(false);
    },
  };
}
