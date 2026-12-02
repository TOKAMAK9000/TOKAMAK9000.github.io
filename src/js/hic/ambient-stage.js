// Full-viewport Single-Accent Mouse Studio Light & Directional Card SDF Optics (Context #3).
// Mounts a single transparent WebGL2 canvas inside `#ambient-stage-host` (behind `.page-shell`).
// - At rest before pointer entry (uPointerVis == 0, uCardAlpha == 0, no clicks): outputs vec4(0.0) (0% idle GPU)
// - On pointer move: physically smooth velocity-elongated single-accent studio key-light (freezes RAF when still, keeping lit frame!)
// - On card hover: directional mouse-lit rounded-box SDF backlight + crisp Fresnel rim
// - On click anywhere: razor-thin optical glass caustic ring with subtle single-accent crest fading in 680ms.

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

uniform vec2 uPointer;     // Smoothed pointer CSS px (bottom-left origin)
uniform vec2 uPointerPrev; // Trailing damped pointer CSS px for velocity elongation
uniform float uPointerVis; // 0..1 smooth pointer presence in viewport
uniform vec4 uClicks[5];   // (x, y, birthTime, strength) in CSS px

float sq(float x) {
  return x * x;
}

float safePow(float x, float e) {
  return x > 0.0 ? pow(x, e) : 0.0;
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float denom = dot(ba, ba);
  float h = denom > 1e-4 ? clamp(dot(pa, ba) / denom, 0.0, 1.0) : 0.0;
  return length(pa - ba * h);
}

void main() {
  vec2 cssPos = vUv * uCssRes;
  vec3 accumRgb = vec3(0.0);
  float accumA = 0.0;

  // 1. Velocity-elongated single-accent studio key-light following cursor (ZERO multi-hue blending)
  if (uPointerVis > 0.001) {
    vec2 trail = uPointerPrev - uPointer;
    float trailLen = length(trail);
    vec2 segEnd = uPointer + (trailLen > 0.001 ? (trail / trailLen) * min(trailLen * 0.72, 46.0) : vec2(0.0));
    float dPoint = length(cssPos - uPointer);
    float dCapsule = sdSegment(cssPos, uPointer, segEnd);
    float dCore = mix(dPoint, dCapsule, 0.52);

    float spillRad = mix(235.0, 275.0, uIsDark);
    float coreRad = mix(98.0, 112.0, uIsDark);
    float spillBaseA = mix(0.125, 0.180, uIsDark);
    float coreBaseA = mix(0.115, 0.160, uIsDark);

    float envVis = uPointerVis * uAttenuation;
    float spillA = exp(-sq(dCapsule / spillRad) * 1.90) * spillBaseA * envVis;
    float coreA = exp(-sq(dCore / coreRad) * 2.10) * coreBaseA * envVis;

    vec3 spillCol = mix(uPrimary, vec3(1.0), mix(0.06, 0.08, uIsDark));
    vec3 coreCol = mix(uPrimary, vec3(1.0), mix(0.24, 0.28, uIsDark));

    if (spillA > 0.0005) {
      accumRgb = spillCol * spillA;
      accumA = spillA;
    }
    if (coreA > 0.0005) {
      accumRgb = coreCol * coreA + accumRgb * (1.0 - coreA);
      accumA = coreA + accumA * (1.0 - coreA);
    }
  }

  // 2. Directional mouse-lit rounded-box SDF card backlight + Fresnel rim
  if (uCardAlpha > 0.002 && uCardRect.z > 2.0 && uCardRect.w > 2.0) {
    vec2 rel = cssPos - uCardRect.xy;
    float sdf = sdRoundBox(rel, uCardRect.zw, uCardRadius);
    float outerDist = max(sdf, 0.0);
    float outsideMask = smoothstep(-2.5, 0.5, sdf);

    // Strongly biased toward cursor direction around the card perimeter
    vec2 toPtr = uPointer - uCardRect.xy;
    float ptrBias = 0.45;
    if (length(toPtr) > 1.0 && length(rel) > 1.0) {
      vec2 dir = normalize(rel);
      vec2 toPtrDir = normalize(toPtr);
      ptrBias = 0.22 + 0.78 * safePow(max(0.0, dot(dir, toPtrDir)), 1.6);
    }

    float tightRim = exp(-outerDist / 16.0) * outsideMask;
    float softHalo = exp(-outerDist / 58.0) * outsideMask;
    float fresnelEdge = exp(-sq(max(sdf, -1.0) / 2.6));

    // Light mode: clean neutral elevation shadow + pure single-accent directional rim & halo (alpha <= 0.24)
    float sdfShadow = sdRoundBox(rel + vec2(0.0, 5.0), uCardRect.zw, uCardRadius);
    float shadowA = exp(-max(sdfShadow, 0.0) / 18.0) * smoothstep(-4.0, 2.0, sdfShadow) * 0.066 * uCardAlpha;
    vec3 shadowCol = vec3(0.05, 0.055, 0.07);

    float lightGlowA = clamp(
      (tightRim * 0.21 * ptrBias + softHalo * 0.085 * (0.30 + 0.70 * ptrBias)) * uCardAlpha,
      0.0,
      0.24
    );
    vec3 lightGlowCol = mix(uPrimary, vec3(1.0), exp(-outerDist / 4.2) * 0.24 * ptrBias);
    vec3 lightCardRgb = lightGlowCol * lightGlowA + (shadowCol * shadowA) * (1.0 - lightGlowA);
    float lightCardA = lightGlowA + shadowA * (1.0 - lightGlowA);

    // Dark mode: crisp single-accent + silver-white Fresnel edge & atmospheric halo (alpha <= 0.34)
    float darkCardA = clamp(
      (fresnelEdge * 0.16 * ptrBias + tightRim * 0.24 * ptrBias + softHalo * 0.125 * (0.28 + 0.72 * ptrBias)) * uCardAlpha,
      0.0,
      0.34
    );
    vec3 darkGlowCol = mix(uPrimary, vec3(1.0), clamp(fresnelEdge * 0.52 + tightRim * 0.18 * ptrBias, 0.0, 0.66));
    vec3 darkCardRgb = darkGlowCol * darkCardA;

    vec3 cardRgb = mix(lightCardRgb, darkCardRgb, uIsDark);
    float cardA = mix(lightCardA, darkCardA, uIsDark);
    if (cardA > 0.0005) {
      accumRgb = cardRgb + accumRgb * (1.0 - cardA);
      accumA = cardA + accumA * (1.0 - cardA);
    }
  }

  // 3. Razor-thin optical glass caustic ring on click (680ms clean fade, ~28% single-accent crest)
  float clickAtten = mix(0.62, 1.0, uAttenuation);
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
      float env = smoothstep(0.0, 0.06, t) * safePow(invT, 1.85) * ck.w * clickAtten;

      // Subtle neutral outer refraction contrast in light mode so clear glass reads cleanly on #f6f6f7
      float outerRef = exp(-sq((dist - (radius + 1.6)) / (band * 0.9))) * (1.0 - uIsDark);
      float refA = outerRef * env * 0.14;
      if (refA > 0.0005) {
        vec3 refCol = vec3(0.24, 0.26, 0.30);
        accumRgb = refCol * refA + accumRgb * (1.0 - refA);
        accumA = refA + accumA * (1.0 - refA);
      }

      // Pure white/silver specular ring with ~28% whisper of single active uPrimary on sharp caustic crest
      vec3 ringSpec = mix(vec3(0.76, 0.78, 0.82), vec3(1.0), max(uIsDark, coreCrest * 0.85));
      vec3 crestCol = mix(ringSpec, uPrimary, 0.28 * clamp(coreCrest * 0.92 + ring * 0.28, 0.0, 1.0));
      float ca = clamp((ring * 0.20 + coreCrest * 0.15) * env * mix(0.88, 1.08, uIsDark), 0.0, 0.36);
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

  // Subtle sub-LSB dither prevents 8-bit Mach banding on wide studio light pools
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (0.75 / 255.0);
  float finalA = clamp(accumA + dither * smoothstep(0.004, 0.02, accumA), 0.0, 1.0);
  vec3 finalRgb = clamp(accumRgb + vec3(dither) * smoothstep(0.004, 0.02, accumA), vec3(0.0), vec3(finalA));
  fragColor = vec4(finalRgb, finalA);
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
  let pointerPrevX = pointerTargetX;
  let pointerPrevY = pointerTargetY;
  let pointerVisTarget = 0.0;
  let pointerVis = 0.0;
  let needsStaticRedraw = false;

  const clickData = new Float32Array(CLICK_COUNT * 4);
  for (let i = 0; i < CLICK_COUNT; i += 1) {
    clickData[i * 4 + 2] = -100.0;
  }
  let clickCursor = 0;

  const snapLerp = (cur, target, factor, eps) => {
    const next = cur + (target - cur) * factor;
    return Math.abs(target - next) < eps ? target : next;
  };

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

  const hasVisibleContent = (nowSec) =>
    pointerVis > 0.0015 || cardAlpha > 0.0015 || hasActiveClicks(nowSec);

  const isConverged = (nowSec) => {
    if (needsStaticRedraw || hasActiveClicks(nowSec)) return false;
    if (Math.abs(isDarkTarget - isDark) >= 0.0015) return false;
    if (Math.abs(attenTarget - attenuation) >= 0.0015) return false;
    if (Math.abs(pointerVisTarget - pointerVis) >= 0.0015) return false;
    if (Math.abs(cardTargetAlpha - cardAlpha) >= 0.0015) return false;
    if (pointerVisTarget > 0.001 || pointerVis > 0.0015) {
      if (
        Math.abs(pointerTargetX - pointerX) >= 0.0015 ||
        Math.abs(pointerTargetY - pointerY) >= 0.0015 ||
        Math.abs(pointerX - pointerPrevX) >= 0.0015 ||
        Math.abs(pointerY - pointerPrevY) >= 0.0015
      ) {
        return false;
      }
    }
    if (cardTargetAlpha > 0.001 || cardAlpha > 0.0015) {
      if (
        Math.abs(cardTargetCx - cardCx) >= 0.0015 ||
        Math.abs(cardTargetCy - cardCy) >= 0.0015 ||
        Math.abs(cardTargetHx - cardHx) >= 0.0015 ||
        Math.abs(cardTargetHy - cardHy) >= 0.0015 ||
        Math.abs(cardTargetRadius - cardRadius) >= 0.0015
      ) {
        return false;
      }
    }
    return true;
  };

  const clearCanvas = () => {
    if (destroyed || canvas.width <= 0 || canvas.height <= 0) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const refreshTokens = () => {
    isDarkTarget = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    primary = resolveCssColorRGB(
      'var(--primary)',
      isDarkTarget > 0.5 ? [0.92, 0.72, 0.34] : [0.82, 0.52, 0.14]
    );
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

  const stepState = () => {
    isDark = snapLerp(isDark, isDarkTarget, 0.18, 0.0015);
    attenuation = snapLerp(attenuation, attenTarget, 0.14, 0.0015);
    pointerVis = snapLerp(
      pointerVis,
      pointerVisTarget,
      pointerVisTarget > pointerVis ? 0.18 : 0.12,
      0.0015
    );
    pointerX = snapLerp(pointerX, pointerTargetX, 0.24, 0.0015);
    pointerY = snapLerp(pointerY, pointerTargetY, 0.24, 0.0015);
    pointerPrevX = snapLerp(pointerPrevX, pointerX, 0.22, 0.0015);
    pointerPrevY = snapLerp(pointerPrevY, pointerY, 0.22, 0.0015);

    const cardLerp = cardAlpha < 0.02 && cardTargetAlpha > 0.5 ? 1.0 : 0.22;
    cardCx = snapLerp(cardCx, cardTargetCx, cardLerp, 0.0015);
    cardCy = snapLerp(cardCy, cardTargetCy, cardLerp, 0.0015);
    cardHx = snapLerp(cardHx, cardTargetHx, cardLerp, 0.0015);
    cardHy = snapLerp(cardHy, cardTargetHy, cardLerp, 0.0015);
    cardRadius = snapLerp(cardRadius, cardTargetRadius, cardLerp, 0.0015);
    cardAlpha = snapLerp(
      cardAlpha,
      cardTargetAlpha,
      cardTargetAlpha > cardAlpha ? 0.22 : 0.16,
      0.0015
    );
  };

  const renderFrame = (nowSec) => {
    if (destroyed || canvas.width <= 0 || canvas.height <= 0) return;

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
    program.set2f('uPointerPrev', pointerPrevX, pointerPrevY);
    program.set1f('uPointerVis', pointerVis);
    program.set4fv('uClicks[0]', clickData);
    quad.draw();
  };

  const tick = (now) => {
    rafId = 0;
    if (destroyed || document.hidden) return;
    const nowSec = (now - startTime) * 0.001;
    stepState();

    if (!hasVisibleContent(nowSec) && pointerVisTarget <= 0.001 && cardTargetAlpha <= 0.001) {
      pointerVis = 0.0;
      cardAlpha = 0.0;
      isDark = isDarkTarget;
      attenuation = attenTarget;
      needsStaticRedraw = false;
      clearCanvas();
      return;
    }

    needsStaticRedraw = false;
    renderFrame(nowSec);

    if (isConverged(nowSec)) {
      if (!hasVisibleContent(nowSec)) {
        clearCanvas();
      }
      // Power-saving freeze: stop RAF while preserving the last lit frame on canvas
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
    if (e.pointerType === 'touch') return;
    const nx = e.clientX;
    const ny = cssH - e.clientY;
    if (pointerVis <= 0.0015 && pointerVisTarget <= 0.001) {
      pointerX = nx;
      pointerY = ny;
      pointerPrevX = nx;
      pointerPrevY = ny;
    }
    pointerTargetX = nx;
    pointerTargetY = ny;
    pointerVisTarget = 1.0;
    wakeLoop();
  };

  const onPointerLeave = () => {
    if (pointerVisTarget > 0 || pointerVis > 0.0015) {
      pointerVisTarget = 0.0;
      wakeLoop();
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const cx = e.clientX;
    const cy = cssH - e.clientY;
    if (e.pointerType !== 'touch') {
      if (pointerVis <= 0.0015 && pointerVisTarget <= 0.001) {
        pointerX = cx;
        pointerY = cy;
        pointerPrevX = cx;
        pointerPrevY = cy;
      }
      pointerTargetX = cx;
      pointerTargetY = cy;
      pointerVisTarget = 1.0;
    }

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
    if (hasVisibleContent(nowSec) || pointerVisTarget > 0.001 || cardTargetAlpha > 0.001) {
      needsStaticRedraw = true;
      renderFrame(nowSec);
      wakeLoop();
    }
  };

  const onVisibility = () => {
    if (document.hidden) {
      stopLoop();
    } else {
      const nowSec = (performance.now() - startTime) * 0.001;
      if (hasVisibleContent(nowSec) || pointerVisTarget > 0.001 || cardTargetAlpha > 0.001) {
        needsStaticRedraw = true;
        wakeLoop();
      }
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('blur', onPointerLeave, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeave, { passive: true });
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
      if (hasVisibleContent(nowSec) || pointerVisTarget > 0.001 || cardTargetAlpha > 0.001) {
        needsStaticRedraw = true;
        wakeLoop();
      } else {
        isDark = isDarkTarget;
      }
    },
    setPageMode(mode) {
      if (destroyed) return;
      attenTarget = mode === 'post' ? 0.45 : 1.0;
      const nowSec = (performance.now() - startTime) * 0.001;
      if (hasVisibleContent(nowSec) || pointerVisTarget > 0.001 || cardTargetAlpha > 0.001) {
        needsStaticRedraw = true;
        wakeLoop();
      } else {
        attenuation = attenTarget;
      }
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
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('resize', onResize);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      program.destroy();
      quad.destroy();
      disposeContext(ctxRecord);
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      setAmbientActive(false);
    },
  };
}
