// Interactive Chrome 158 html-in-canvas WebGL2 avatar stage (Context #2).
// Wraps `.profile-avatar-wrap img` inside `<canvas content="drawable">`:
// - Clear fishing-pond bottom-left water-caustic micro-ripple (uv.x < 0.45, uv.y < 0.28)
// - Hover Sobel ink-edge 3D studio relighting, sapphire-glass specular streak & single-accent bevel
// - Crisp physical water-drop click ripples & 0.92 dark-mode softening.

import {
  canUseHic,
  setAvatarActive,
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

const AVATAR_RIPPLE_COUNT = 4;

const AVATAR_STAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDomTex;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;
uniform float uIsDark;
uniform vec3 uPrimary;
uniform vec4 uRipples[4];

float sq(float x) {
  return x * x;
}

float safePow(float x, float e) {
  return x > 0.0 ? pow(x, e) : 0.0;
}

void main() {
  // Subtle silky micro-zoom on pointer hover (leaves face & ink doodle razor sharp)
  float zoom = 1.0 + uHover * 0.026;
  vec2 zoomCenter = mix(vec2(0.5), uMouse, 0.24);
  vec2 uv = (vUv - zoomCenter) / zoom + zoomCenter;

  // 1. Bespoke clear fishing-pond water-caustic micro-ripple in bottom-left zone
  //    (uv.x < 0.45, uv.y < 0.28 -> face & upper ink doodle stay 100% sharp & untouched)
  float maskX = smoothstep(0.45, 0.29, vUv.x) * smoothstep(0.01, 0.08, vUv.x);
  float maskY = smoothstep(0.28, 0.15, vUv.y) * smoothstep(0.01, 0.05, vUv.y);
  float waterMask = maskX * maskY;

  vec2 bobber = vec2(0.225, 0.125);
  vec2 wd = (vUv - bobber) * vec2(1.0, 2.35);
  float wDist = length(wd);
  float bobPulse = 0.68 + 0.32 * sin(uTime * 1.55);
  float wave1 = sin(wDist * 56.0 - uTime * 2.35);
  float wave2 = sin(wDist * 92.0 - uTime * 3.4 + 1.2) * 0.42;
  float waterDecay = exp(-wDist * 4.4);
  vec2 wDir = wDist > 0.001 ? normalize(wd * vec2(1.0, 0.42)) : vec2(1.0, 0.0);
  vec2 waterOffset = wDir * (wave1 + wave2) * waterDecay * waterMask * bobPulse * 0.0040;
  float waterGlint = safePow(max(0.0, wave1), 3.6) * waterDecay * waterMask * bobPulse;
  float waterShade = safePow(max(0.0, -wave1), 2.2) * waterDecay * waterMask * bobPulse;

  // 2. Crisp colorless physical water-drop click ripples (analytical wave slope)
  vec2 interNormal = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 1.55 && rp.w > 0.001) {
      vec2 d = vUv - rp.xy;
      float dist = length(d);
      vec2 dir = dist > 0.001 ? d / dist : vec2(0.0, 1.0);
      float centerGuard = smoothstep(0.0, 0.018, dist);
      float front = age * 0.68;
      float sigma = 0.058 + age * 0.042;
      float u = (dist - front) / max(0.006, sigma);
      float gauss = exp(-u * u);
      float env = smoothstep(0.0, 0.035, age) * exp(-age * 2.15) * rp.w * centerGuard;
      float dhdu = gauss * (-2.8 * sin(2.8 * u) - 2.0 * u * cos(2.8 * u));
      interNormal += dir * dhdu * env * 0.34;
    }
  }

  vec2 interOffset = clamp(interNormal * 0.015, vec2(-0.014), vec2(0.014));
  vec2 sampleUv = clamp(uv + waterOffset + interOffset, vec2(0.001), vec2(0.999));
  vec2 dispUv = clamp(interNormal * 0.0024, vec2(-0.003), vec2(0.003));

  vec4 sR = texture(uDomTex, clamp(sampleUv + dispUv, vec2(0.001), vec2(0.999)));
  vec4 sG = texture(uDomTex, sampleUv);
  vec4 sB = texture(uDomTex, clamp(sampleUv - dispUv, vec2(0.001), vec2(0.999)));
  vec3 baseBg = mix(vec3(1.0), vec3(0.92), uIsDark);
  vec3 col = vec3(
    mix(baseBg.r, sR.r, sR.a),
    mix(baseBg.g, sG.g, sG.a),
    mix(baseBg.b, sB.b, sB.a)
  );

  // Single shader-side 0.92 dark-mode brightness softening
  col *= mix(1.0, 0.92, uIsDark);

  // Pure clear sunlight water-glint caustics in bottom-left fishing pond (colorless)
  col *= (1.0 - waterShade * mix(0.032, 0.025, uIsDark));
  col = mix(col, vec3(1.0), waterGlint * mix(0.36, 0.28, uIsDark));

  // 3. Hover 3D Studio Relighting (Sobel ink-edge relief + spotlight + sapphire streak + single-accent bevel)
  if (uHover > 0.001) {
    // 3a. Mouse-following 3D studio key-light spotlight + subtle Sobel ink-edge relief
    float md = length(vUv - uMouse);
    float spotPool = exp(-md * md * 4.6) * uHover;
    float baseLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col *= 1.0 + spotPool * mix(0.060, 0.092, uIsDark);
    col += vec3(1.0) * spotPool * mix(0.014, 0.022, uIsDark) * (0.35 + 0.65 * baseLuma);

    vec2 stepUv = (vec2(1.0) / max(uResolution, vec2(1.0))) * 1.25;
    vec3 lumW = vec3(0.2126, 0.7152, 0.0722);
    vec4 tL = texture(uDomTex, clamp(sampleUv - vec2(stepUv.x, 0.0), vec2(0.001), vec2(0.999)));
    vec4 tR = texture(uDomTex, clamp(sampleUv + vec2(stepUv.x, 0.0), vec2(0.001), vec2(0.999)));
    vec4 tD = texture(uDomTex, clamp(sampleUv - vec2(0.0, stepUv.y), vec2(0.001), vec2(0.999)));
    vec4 tU = texture(uDomTex, clamp(sampleUv + vec2(0.0, stepUv.y), vec2(0.001), vec2(0.999)));
    float gx = dot(mix(baseBg, tR.rgb, tR.a), lumW) - dot(mix(baseBg, tL.rgb, tL.a), lumW);
    float gy = dot(mix(baseBg, tU.rgb, tU.a), lumW) - dot(mix(baseBg, tD.rgb, tD.a), lumW);

    float edgeMask = smoothstep(0.035, 0.24, length(vec2(gx, gy)));
    vec3 N_ink = normalize(vec3(-gx * 3.2, -gy * 3.2, 1.0));
    vec3 L_pt = normalize(vec3(uMouse.x - vUv.x, uMouse.y - vUv.y, 0.42));
    vec3 H_pt = normalize(L_pt + vec3(0.0, 0.0, 1.0));
    float ndoth = max(0.0, dot(N_ink, H_pt));
    float inkFalloff = exp(-md * md * 5.8) * uHover;
    float inkSpec = (safePow(ndoth, 30.0) * 0.40 + safePow(ndoth, 88.0) * 0.52) * edgeMask * inkFalloff;
    vec3 inkSpecCol = mix(vec3(1.0), uPrimary, 0.16);
    col = mix(col, inkSpecCol, clamp(inkSpec * mix(0.42, 0.56, uIsDark), 0.0, 0.42));

    // 3b. Sapphire-glass diagonal specular reflection streak (pure optical white, zero rainbow foil)
    vec2 tilt = (uMouse - 0.5) * 0.58;
    float diag = (vUv.x - 0.5 - tilt.x * 0.85) * 0.78 + (vUv.y - 0.5 - tilt.y * 0.85) * 0.62;
    float perp = -(vUv.x - 0.5) * 0.62 + (vUv.y - 0.5) * 0.78;
    float streakEnv = exp(-perp * perp * 1.15);

    float mainStreak = exp(-sq((diag - 0.02) / 0.095)) * 0.80;
    float edgeStreak = exp(-sq((diag + 0.145) / 0.032)) * 0.36;
    float ambientShadow = exp(-sq((diag - 0.18) / 0.14)) * (1.0 - uIsDark) * 0.028;

    col *= (1.0 - ambientShadow * streakEnv * uHover);
    float glassGlare = (mainStreak + edgeStreak) * streakEnv * uHover * mix(0.28, 0.24, uIsDark);
    col = mix(col, vec3(1.0), clamp(glassGlare, 0.0, 0.36));

    // 3c. Subtle single-accent uPrimary + optical white edge-bevel catch on cursor-facing side
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float bevel = 1.0 - smoothstep(0.0, 0.048, edgeDist);
    vec2 toCursor = uMouse - 0.5;
    vec2 lightDir = length(toCursor) > 0.02 ? normalize(toCursor) : normalize(vec2(-0.18, 0.26));
    vec2 fromCenter = vUv - 0.5;
    vec2 centerDir = length(fromCenter) > 0.001 ? normalize(fromCenter) : vec2(0.0, 1.0);
    float dirBias = 0.18 + 0.82 * safePow(max(0.0, dot(centerDir, lightDir)), 1.5);
    vec3 bevelCol = mix(vec3(1.0), uPrimary, mix(0.38, 0.42, uIsDark) * dirBias);
    col = mix(col, bevelCol, clamp(bevel * dirBias * uHover * mix(0.32, 0.30, uIsDark), 0.0, 0.42));
    col = clamp(col, vec3(0.0), vec3(1.0));
  }

  // 4. Crisp physical water-drop specular & refraction contrast
  float dropSlope = length(interNormal);
  if (dropSlope > 0.008) {
    vec3 N = normalize(vec3(-interNormal.x * 2.0, -interNormal.y * 2.0, 1.0));
    vec3 L = normalize(vec3(-0.38, 0.60, 0.70));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float mask = smoothstep(0.015, 0.14, dropSlope);
    float spec = safePow(max(0.0, dot(N, H)), 48.0) * mask;
    float backShadow = max(0.0, -dot(interNormal, normalize(vec2(-0.38, 0.60)))) * mask;
    col *= (1.0 - clamp(backShadow * 0.08, 0.0, 0.07));
    vec3 dropSpecCol = mix(vec3(1.0), uPrimary, 0.16);
    col = mix(col, dropSpecCol, clamp(spec * mix(0.46, 0.42, uIsDark), 0.0, 0.50));
  }

  fragColor = vec4(col, 1.0);
}
`;

const NOOP_AVATAR = {
  onThemeChange() {},
  destroy() {},
};

export function mountAvatarStage(root = document) {
  if (!root || !canUseHic()) {
    setAvatarActive(false);
    return NOOP_AVATAR;
  }

  const wrapEl = root.querySelector('.profile-avatar-wrap');
  const imgEl = wrapEl?.querySelector('img.profile-avatar, img');
  if (!wrapEl || !imgEl) {
    setAvatarActive(false);
    return NOOP_AVATAR;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'avatar-hic-canvas';
  canvas.setAttribute('content', 'drawable');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:inherit;';

  const originalNextSibling = imgEl.nextSibling;
  const savedFilter = imgEl.style.filter;
  const savedTransform = imgEl.style.transform;
  imgEl.style.filter = 'none';
  imgEl.style.transform = 'none';
  imgEl.setAttribute('drawable', '');
  canvas.appendChild(imgEl);

  if (originalNextSibling && originalNextSibling.parentNode === wrapEl) {
    wrapEl.insertBefore(canvas, originalNextSibling);
  } else {
    wrapEl.appendChild(canvas);
  }

  const ctxRecord = createContext(canvas, 'avatar-stage', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
  });

  const restoreDom = () => {
    imgEl.removeAttribute('drawable');
    imgEl.style.filter = savedFilter;
    imgEl.style.transform = savedTransform;
    delete wrapEl.dataset.hicAvatarReady;
    if (canvas.contains(imgEl)) {
      if (originalNextSibling && originalNextSibling.parentNode === wrapEl) {
        wrapEl.insertBefore(imgEl, originalNextSibling);
      } else {
        wrapEl.prepend(imgEl);
      }
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  };

  if (!ctxRecord) {
    restoreDom();
    setAvatarActive(false);
    return NOOP_AVATAR;
  }

  const { gl } = ctxRecord;
  const program = createProgram(gl, FULLSCREEN_VS, AVATAR_STAGE_FS);
  if (!program) {
    disposeContext(ctxRecord);
    restoreDom();
    setAvatarActive(false);
    return NOOP_AVATAR;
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
  const startTime = performance.now();

  let isDark = 0.0;
  let primary = [0.82, 0.52, 0.14];

  let mouseTargetX = 0.5;
  let mouseTargetY = 0.5;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let hoverTarget = 0.0;
  let hover = 0.0;

  const rippleData = new Float32Array(AVATAR_RIPPLE_COUNT * 4);
  for (let i = 0; i < AVATAR_RIPPLE_COUNT; i += 1) {
    rippleData[i * 4 + 2] = -100.0;
  }
  let rippleCursor = 0;
  let lastRippleX = -10;
  let lastRippleY = -10;
  let lastRippleAt = 0;

  const seedRipple = (nx, ny, strength) => {
    const idx = rippleCursor * 4;
    rippleCursor = (rippleCursor + 1) % AVATAR_RIPPLE_COUNT;
    rippleData[idx] = Math.max(0, Math.min(1, nx));
    rippleData[idx + 1] = Math.max(0, Math.min(1, ny));
    rippleData[idx + 2] = (performance.now() - startTime) * 0.001;
    rippleData[idx + 3] = strength;
  };

  const refreshTokens = () => {
    isDark = document.documentElement.getAttribute('data-theme') === 'dark' ? 1.0 : 0.0;
    primary = resolveCssColorRGB(
      'var(--primary)',
      isDark > 0.5 ? [0.92, 0.72, 0.34] : [0.82, 0.52, 0.14]
    );
  };

  const renderFrame = (now) => {
    if (destroyed || !hasUploaded || canvas.width <= 0 || canvas.height <= 0) return;
    mouseX += (mouseTargetX - mouseX) * 0.14;
    mouseY += (mouseTargetY - mouseY) * 0.14;
    hover += (hoverTarget - hover) * 0.12;
    if (hoverTarget <= 0.001 && hover < 0.001) {
      hover = 0.0;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(1.0, 1.0, 1.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    program.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, domTex.texture);
    program.set1i('uDomTex', 0);
    program.set2f('uResolution', canvas.width, canvas.height);
    program.set1f('uTime', (now - startTime) * 0.001);
    program.set2f('uMouse', mouseX, mouseY);
    program.set1f('uHover', hover);
    program.set1f('uIsDark', isDark);
    program.set3fv('uPrimary', primary);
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
    const rect = wrapEl.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || wrapEl.offsetWidth || 188));
    const cssH = Math.max(1, Math.round(rect.height || wrapEl.offsetHeight || 188));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(1, Math.round(cssW * dpr));
    const nextH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    requestRepaint();
  };

  // Bind onpaint BEFORE first requestPaint() — strictly read-only GPU upload + draw!
  canvas.onpaint = () => {
    paintQueued = false;
    if (destroyed) return;
    const uploaded = uploadElementTexture(gl, canvas, imgEl, domTex, canvas.width, canvas.height);
    if (!uploaded) return;
    try {
      canvas.updateElementGeometry(imgEl, { canvasTransform: new DOMMatrix() });
    } catch {
      // Geometry sync optional if detached mid-frame
    }
    hasUploaded = true;
    renderFrame(performance.now());
    if (!readyMarked) {
      readyMarked = true;
      readyTimer = setTimeout(() => {
        if (destroyed) return;
        wrapEl.dataset.hicAvatarReady = 'true';
        setAvatarActive(true);
        ensureLoop();
      }, 0);
    } else {
      ensureLoop();
    }
  };

  const onImgLoad = () => {
    if (destroyed) return;
    if (typeof imgEl.decode === 'function') {
      imgEl.decode().then(() => {
        if (!destroyed) requestRepaint();
      }).catch(() => {
        if (!destroyed) requestRepaint();
      });
    } else {
      requestRepaint();
    }
  };

  if (!imgEl.complete) {
    imgEl.addEventListener('load', onImgLoad, { once: true });
  } else if (typeof imgEl.decode === 'function') {
    imgEl.decode().then(() => {
      if (!destroyed) requestRepaint();
    }).catch(() => {});
  }

  const updatePointer = (e, mode = 'move') => {
    const rect = wrapEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    if (hover <= 0.001 && hoverTarget <= 0.001) {
      mouseX = nx;
      mouseY = ny;
    }
    mouseTargetX = nx;
    mouseTargetY = ny;
    hoverTarget = 1.0;

    const now = performance.now();
    const dist = Math.hypot(nx - lastRippleX, ny - lastRippleY);
    if (mode === 'enter' || (dist >= 0.24 && now - lastRippleAt >= 260)) {
      seedRipple(nx, ny, mode === 'enter' ? 0.42 : 0.34);
      lastRippleX = nx;
      lastRippleY = ny;
      lastRippleAt = now;
    }
  };

  const onPointerEnter = (e) => updatePointer(e, 'enter');
  const onPointerMove = (e) => updatePointer(e, 'move');
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const rect = wrapEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    mouseTargetX = nx;
    mouseTargetY = ny;
    hoverTarget = 1.0;
    seedRipple(nx, ny, 1.05);
    lastRippleX = nx;
    lastRippleY = ny;
    lastRippleAt = performance.now();
  };
  const onPointerLeave = () => {
    hoverTarget = 0.0;
  };
  const onVisibility = () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  };

  wrapEl.addEventListener('pointerenter', onPointerEnter, { passive: true });
  wrapEl.addEventListener('pointermove', onPointerMove, { passive: true });
  wrapEl.addEventListener('pointerdown', onPointerDown, { passive: true });
  wrapEl.addEventListener('pointerleave', onPointerLeave, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  const resizeObs = new ResizeObserver(() => {
    syncSize();
  });
  resizeObs.observe(wrapEl);

  const intersectionObs = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      isVisible = Boolean(entry?.isIntersecting);
      if (isVisible) ensureLoop();
      else stopLoop();
    },
    { threshold: 0.01 }
  );
  intersectionObs.observe(wrapEl);

  refreshTokens();
  syncSize();

  return {
    onThemeChange() {
      if (destroyed) return;
      refreshTokens();
      if (hasUploaded) renderFrame(performance.now());
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      if (readyTimer) clearTimeout(readyTimer);
      canvas.onpaint = null;
      resizeObs.disconnect();
      intersectionObs.disconnect();
      wrapEl.removeEventListener('pointerenter', onPointerEnter);
      wrapEl.removeEventListener('pointermove', onPointerMove);
      wrapEl.removeEventListener('pointerdown', onPointerDown);
      wrapEl.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      imgEl.removeEventListener('load', onImgLoad);
      program.destroy();
      quad.destroy();
      gl.deleteTexture(domTex.texture);
      disposeContext(ctxRecord);
      restoreDom();
      setAvatarActive(false);
    },
  };
}
