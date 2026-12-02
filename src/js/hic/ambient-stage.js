// Full-viewport reactive optical aurora & GPU card halo stage (Context #3).
// Mounts a single transparent WebGL2 canvas inside `#ambient-stage-host` (behind `.page-shell`).
// - Flowing warm Orange / Red / Pink volumetric aurora mesh
// - Smart reading attenuation (~18% on `/posts/*` pages)
// - Real-time SDF rounded-box reactive liquid aurora halo behind hovered cards
// - Interactive pointer comet glow & expanding click caustic rings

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

const TRAIL_COUNT = 6;
const CLICK_COUNT = 5;

const AMBIENT_STAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uCssRes;
uniform float uTime;
uniform float uScrollY;
uniform float uIsDark;
uniform float uAttenuation;
uniform vec3 uPrimary;
uniform vec3 uAccentOrange;
uniform vec3 uAccentPink;

uniform vec4 uCardRect;    // (centerX, centerY, halfW, halfH) in CSS px (bottom-left origin)
uniform float uCardRadius; // CSS px
uniform float uCardAlpha;  // 0..1 smooth hover visibility

uniform vec2 uTrail[6];    // CSS px (bottom-left origin)
uniform float uPointerVis; // 0..1
uniform vec4 uClicks[5];   // (x, y, birthTime, strength) in CSS px

vec3 warmTriColor(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 c1 = mix(uAccentOrange, uPrimary, smoothstep(0.0, 0.52, x));
  return mix(c1, uAccentPink, smoothstep(0.46, 1.0, x));
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float smoothBlob(vec2 p, vec2 center, vec2 radii) {
  vec2 d = (p - center) / max(radii, vec2(0.001));
  return exp(-dot(d, d) * 1.45);
}

void main() {
  vec2 cssPos = vUv * uCssRes;
  float aspect = uCssRes.x / max(1.0, uCssRes.y);
  vec2 np = vec2(vUv.x * aspect, vUv.y);
  float scrollPhase = uScrollY * 0.00022;

  // 1. Living Warm Orange / Red / Pink Volumetric Aurora Mesh
  //    Softly domain-warped organic light clouds drifting lazily across viewport
  vec2 warp = vec2(
    sin(np.y * 2.1 + uTime * 0.19 - scrollPhase * 1.4) * 0.14 +
    cos(np.x * 1.6 - uTime * 0.13) * 0.09,
    cos(np.x * 1.9 + uTime * 0.16 + scrollPhase) * 0.12 +
    sin(np.y * 2.4 - uTime * 0.11) * 0.07
  );
  vec2 wp = np + warp;

  vec2 c1 = vec2((0.18 + 0.14 * sin(uTime * 0.17)) * aspect, 0.78 + 0.11 * cos(uTime * 0.14 - scrollPhase));
  vec2 c2 = vec2((0.82 + 0.13 * cos(uTime * 0.15 + 1.2)) * aspect, 0.66 + 0.14 * sin(uTime * 0.18 + scrollPhase));
  vec2 c3 = vec2((0.48 + 0.18 * sin(uTime * 0.13 + 2.4)) * aspect, 0.24 + 0.12 * cos(uTime * 0.16));
  vec2 c4 = vec2((0.86 + 0.10 * sin(uTime * 0.21 + 4.0)) * aspect, 0.18 + 0.11 * cos(uTime * 0.12));

  float b1 = smoothBlob(wp, c1, vec2(0.56 * aspect, 0.44));
  float b2 = smoothBlob(wp, c2, vec2(0.52 * aspect, 0.48));
  float b3 = smoothBlob(wp, c3, vec2(0.60 * aspect, 0.42));
  float b4 = smoothBlob(wp, c4, vec2(0.45 * aspect, 0.36));

  // Silky diagonal ribbon shimmer weaving through the aurora clouds
  float ribbonWave = 0.5 + 0.5 * sin(wp.x * 2.4 + wp.y * 3.1 - uTime * 0.28 + scrollPhase * 2.2);
  float ribbon = pow(ribbonWave, 2.5) * 0.34 * (b1 + b2 + b3);

  vec3 auroraCol =
      uAccentOrange * (b1 * 1.05 + b4 * 0.45)
    + uPrimary      * (b3 * 0.92 + ribbon * 0.65)
    + uAccentPink   * (b2 * 1.02 + b4 * 0.72 + ribbon * 0.45);
  float auroraWeight = b1 + b2 + b3 + b4 + ribbon + 0.0001;
  vec3 auroraNorm = auroraCol / auroraWeight;
  float auroraAlpha = clamp((b1 * 0.42 + b2 * 0.40 + b3 * 0.36 + b4 * 0.30 + ribbon * 0.35), 0.0, 1.0);
  auroraAlpha *= mix(0.24, 0.34, uIsDark) * uAttenuation;

  vec3 accumRgb = auroraNorm * auroraAlpha;
  float accumA = auroraAlpha;

  // 2. Real-Time Reactive GPU Card Halo (exact rounded-box SDF behind hovered card)
  if (uCardAlpha > 0.002 && uCardRect.z > 2.0 && uCardRect.w > 2.0) {
    vec2 rel = cssPos - uCardRect.xy;
    float sdf = sdRoundBox(rel, uCardRect.zw, uCardRadius);
    float outerDist = max(sdf, 0.0);
    // Soft luminous bloom radiating outward from card silhouette; zero harsh border!
    float innerFill = smoothstep(8.0, -10.0, sdf) * 0.28;
    float closeAura = exp(-outerDist / 34.0) * 0.85;
    float wideAura = exp(-outerDist / 96.0) * 0.42;

    float ang = atan(rel.y, rel.x);
    float flowPhase = 0.5 + 0.5 * sin(ang - uTime * 0.95);
    float waveMod = 0.84 + 0.16 * sin(ang * 3.0 + uTime * 1.4);
    // Brighten subtly along the side facing the pointer
    vec2 toPtr = uTrail[0] - uCardRect.xy;
    float ptrBias = 1.0;
    if (length(toPtr) > 1.0 && length(rel) > 1.0) {
      ptrBias = 0.82 + 0.36 * max(0.0, dot(normalize(rel), normalize(toPtr)));
    }

    vec3 haloCol = mix(warmTriColor(flowPhase), vec3(1.0, 0.94, 0.90), exp(-outerDist / 16.0) * 0.22);
    float haloStrength = (closeAura + wideAura + innerFill) * waveMod * ptrBias * uCardAlpha;
    float haloA = clamp(haloStrength * mix(0.46, 0.58, uIsDark) * mix(0.72, 1.0, uAttenuation), 0.0, 0.72);
    accumRgb += haloCol * haloA;
    accumA = clamp(accumA + haloA * (1.0 - accumA * 0.45), 0.0, 0.88);
  }

  // 3. Interactive Pointer Comet Glow
  if (uPointerVis > 0.002) {
    float ptrAtten = mix(0.32, 1.0, uAttenuation);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float frac = fi / 5.0;
      float rad = mix(118.0, 42.0, frac);
      float d = length(cssPos - uTrail[i]);
      float glow = exp(-(d * d) / (rad * rad)) * (1.0 - frac * 0.72);
      vec3 trailCol = warmTriColor(0.5 + 0.5 * sin(frac * 3.2 + uTime * 0.75));
      float ta = glow * uPointerVis * mix(0.068, 0.095, uIsDark) * ptrAtten;
      accumRgb += trailCol * ta;
      accumA = clamp(accumA + ta * (1.0 - accumA * 0.5), 0.0, 0.90);
    }
  }

  // 4. Click Caustic Rings
  float clickAtten = mix(0.42, 1.0, uAttenuation);
  for (int i = 0; i < 5; i++) {
    vec4 ck = uClicks[i];
    float age = uTime - ck.z;
    if (age > 0.0 && age < 1.35 && ck.w > 0.001) {
      float dist = length(cssPos - ck.xy);
      float radius = 14.0 + age * 265.0;
      float band = 14.0 + age * 24.0;
      float ring = exp(-pow((dist - radius) / band, 2.0));
      float innerRing = exp(-pow((dist - radius * 0.78) / (band * 0.85), 2.0)) * 0.38;
      float env = smoothstep(0.0, 0.05, age) * exp(-age * 2.15) * ck.w;
      vec3 cCol = mix(warmTriColor(0.5 + 0.5 * sin(age * 4.2 + float(i) * 1.35)), vec3(1.0, 0.95, 0.90), 0.25);
      float ca = (ring + innerRing) * env * mix(0.30, 0.42, uIsDark) * clickAtten;
      accumRgb += cCol * ca;
      accumA = clamp(accumA + ca * (1.0 - accumA * 0.4), 0.0, 0.92);
    }
  }

  // Output cleanly in premultiplied alpha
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
  let primary = [0.86, 0.33, 0.34];
  let accentOrange = [1.0, 0.56, 0.28];
  let accentPink = [0.98, 0.34, 0.58];
  let scrollY = window.scrollY || 0;

  // Smoothly interpolated hovered card SDF state (CSS px, WebGL bottom-left origin)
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

  // Damped 6-node pointer comet trail
  let pointerTargetX = cssW * 0.5;
  let pointerTargetY = cssH * 0.5;
  let pointerVisTarget = 0;
  let pointerVis = 0;
  const trailData = new Float32Array(TRAIL_COUNT * 2);
  for (let i = 0; i < TRAIL_COUNT; i += 1) {
    trailData[i * 2] = pointerTargetX;
    trailData[i * 2 + 1] = pointerTargetY;
  }

  // Click caustic rings ring buffer
  const clickData = new Float32Array(CLICK_COUNT * 4);
  for (let i = 0; i < CLICK_COUNT; i += 1) {
    clickData[i * 4 + 2] = -100.0;
  }
  let clickCursor = 0;

  const refreshTokens = () => {
    isDarkTarget = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    primary = resolveCssColorRGB('var(--primary)', [0.86, 0.33, 0.34]);
    accentOrange = resolveCssColorRGB('var(--accent-orange)', [1.0, 0.56, 0.28]);
    accentPink = resolveCssColorRGB('var(--accent-pink)', [0.98, 0.34, 0.58]);
  };

  const syncSize = () => {
    if (destroyed) return;
    cssW = Math.max(1, window.innerWidth);
    cssH = Math.max(1, window.innerHeight);
    // Cap DPR <= 1.5 for effortless 60fps full-viewport optical aurora!
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextW = Math.max(1, Math.round(cssW * dpr));
    const nextH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
  };

  const renderFrame = (now) => {
    if (destroyed || canvas.width <= 0 || canvas.height <= 0) return;

    isDark += (isDarkTarget - isDark) * 0.14;
    attenuation += (attenTarget - attenuation) * 0.08;
    pointerVis += (pointerVisTarget - pointerVis) * 0.1;

    // Update comet trail chain smoothly
    trailData[0] += (pointerTargetX - trailData[0]) * 0.22;
    trailData[1] += (pointerTargetY - trailData[1]) * 0.22;
    for (let i = 1; i < TRAIL_COUNT; i += 1) {
      const prevX = trailData[(i - 1) * 2];
      const prevY = trailData[(i - 1) * 2 + 1];
      trailData[i * 2] += (prevX - trailData[i * 2]) * 0.26;
      trailData[i * 2 + 1] += (prevY - trailData[i * 2 + 1]) * 0.26;
    }

    // Smoothly glide card halo rect & visibility
    const cardLerp = cardAlpha < 0.02 && cardTargetAlpha > 0.5 ? 1.0 : 0.2;
    cardCx += (cardTargetCx - cardCx) * cardLerp;
    cardCy += (cardTargetCy - cardCy) * cardLerp;
    cardHx += (cardTargetHx - cardHx) * cardLerp;
    cardHy += (cardTargetHy - cardHy) * cardLerp;
    cardRadius += (cardTargetRadius - cardRadius) * cardLerp;
    cardAlpha += (cardTargetAlpha - cardAlpha) * (cardTargetAlpha > cardAlpha ? 0.18 : 0.12);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    program.use();
    program.set2f('uCssRes', cssW, cssH);
    program.set1f('uTime', (now - startTime) * 0.001);
    program.set1f('uScrollY', scrollY);
    program.set1f('uIsDark', isDark);
    program.set1f('uAttenuation', attenuation);
    program.set3fv('uPrimary', primary);
    program.set3fv('uAccentOrange', accentOrange);
    program.set3fv('uAccentPink', accentPink);
    program.set4f('uCardRect', cardCx, cardCy, cardHx, cardHy);
    program.set1f('uCardRadius', cardRadius);
    program.set1f('uCardAlpha', cardAlpha);
    program.set2fv('uTrail[0]', trailData);
    program.set1f('uPointerVis', pointerVis);
    program.set4fv('uClicks[0]', clickData);
    quad.draw();
  };

  const tick = (now) => {
    rafId = 0;
    if (destroyed || document.hidden) return;
    renderFrame(now);
    rafId = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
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
    pointerVisTarget = 1.0;
  };

  const onPointerLeaveWindow = () => {
    pointerVisTarget = 0.0;
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const cx = e.clientX;
    const cy = cssH - e.clientY;
    pointerTargetX = cx;
    pointerTargetY = cy;
    pointerVisTarget = 1.0;

    const idx = clickCursor * 4;
    clickCursor = (clickCursor + 1) % CLICK_COUNT;
    clickData[idx] = cx;
    clickData[idx + 1] = cy;
    clickData[idx + 2] = (performance.now() - startTime) * 0.001;
    clickData[idx + 3] = 1.0;
  };

  const onScroll = () => {
    scrollY = window.scrollY || 0;
  };

  const onResize = () => {
    syncSize();
  };

  const onVisibility = () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeaveWindow, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  refreshTokens();
  isDark = isDarkTarget;
  syncSize();
  setAmbientActive(true);
  renderFrame(performance.now());
  ensureLoop();

  return {
    onThemeChange() {
      if (destroyed) return;
      refreshTokens();
    },
    setPageMode(mode) {
      if (destroyed) return;
      attenTarget = mode === 'post' ? 0.18 : 1.0;
    },
    setHoveredCardRect(rectOrNull) {
      if (destroyed) return;
      if (!rectOrNull || rectOrNull.width <= 0 || rectOrNull.height <= 0) {
        cardTargetAlpha = 0.0;
        return;
      }
      cardTargetCx = rectOrNull.left + rectOrNull.width * 0.5;
      cardTargetCy = cssH - (rectOrNull.top + rectOrNull.height * 0.5);
      cardTargetHx = rectOrNull.width * 0.5;
      cardTargetHy = rectOrNull.height * 0.5;
      cardTargetRadius = Number.isFinite(rectOrNull.radius) ? rectOrNull.radius : 18;
      cardTargetAlpha = 1.0;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeaveWindow);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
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
