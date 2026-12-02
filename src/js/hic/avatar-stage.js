// Interactive Chrome 158 html-in-canvas WebGL2 avatar stage (Context #2).
// Wraps `.profile-avatar-wrap img` inside `<canvas content="drawable">`:
// - Living bottom-left fishing-hook water-caustic micro-ripple (uv.x < 0.45, uv.y < 0.28)
// - Hover warm sunset-orange -> rose-pink holographic sheen & gentle interactive ripples
// - Dark-mode 0.92 brightness softening + IntersectionObserver auto-pause & zero-leak teardown.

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
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;
uniform float uIsDark;
uniform vec3 uPrimary;
uniform vec3 uAccentOrange;
uniform vec3 uAccentPink;
uniform vec4 uRipples[4];

vec3 warmSheenColor(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 a = mix(uAccentOrange, uPrimary, smoothstep(0.0, 0.55, x));
  return mix(a, uAccentPink, smoothstep(0.45, 1.0, x));
}

void main() {
  // Subtle silky micro-zoom on pointer hover (leaves face & doodle razor sharp)
  float zoom = 1.0 + uHover * 0.032;
  vec2 zoomCenter = mix(vec2(0.5), uMouse, 0.28);
  vec2 uv = (vUv - zoomCenter) / zoom + zoomCenter;

  // 1. Living water-caustic micro-ripple strictly inside bottom-left fishing-hook zone
  //    (uv.x < 0.45, uv.y < 0.28 -> face & upper body stay 100% crisp & undistorted!)
  float maskX = smoothstep(0.45, 0.29, vUv.x) * smoothstep(0.01, 0.09, vUv.x);
  float maskY = smoothstep(0.28, 0.15, vUv.y) * smoothstep(0.01, 0.06, vUv.y);
  float waterMask = maskX * maskY;

  vec2 bobber = vec2(0.225, 0.125);
  vec2 wd = (vUv - bobber) * vec2(1.0, 2.35);
  float wDist = length(wd);
  float bobPulse = 0.68 + 0.32 * sin(uTime * 1.55);
  float wave1 = sin(wDist * 56.0 - uTime * 2.35);
  float wave2 = sin(wDist * 92.0 - uTime * 3.4 + 1.2) * 0.42;
  float waterDecay = exp(-wDist * 4.4);
  vec2 wDir = wDist > 0.001 ? normalize(wd * vec2(1.0, 0.42)) : vec2(1.0, 0.0);
  vec2 waterOffset = wDir * (wave1 + wave2) * waterDecay * waterMask * bobPulse * 0.0042;
  float waterCaustic = pow(max(0.0, wave1), 3.0) * waterDecay * waterMask * bobPulse;

  // 2. Interactive pointer hover & click liquid ripples across the avatar
  vec2 interOffset = vec2(0.0);
  float interGlow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 1.65 && rp.w > 0.001) {
      vec2 d = vUv - rp.xy;
      float dist = length(d);
      vec2 dir = dist > 0.001 ? d / dist : vec2(0.0, 1.0);
      float front = age * 0.72;
      float band = exp(-pow((dist - front) / (0.075 + age * 0.05), 2.0));
      float env = smoothstep(0.0, 0.04, age) * exp(-age * 2.1) * band * rp.w;
      float osc = -sin((dist - front) * 42.0);
      interOffset += dir * osc * env * 0.0095;
      interGlow += env * (0.45 + 0.55 * max(0.0, cos((dist - front) * 28.0)));
    }
  }

  vec2 sampleUv = clamp(uv + waterOffset + clamp(interOffset, vec2(-0.015), vec2(0.015)), vec2(0.001), vec2(0.999));
  vec4 dom = texture(uDomTex, sampleUv);
  vec3 baseBg = mix(vec3(1.0), vec3(0.92), uIsDark);
  vec3 col = mix(baseBg, dom.rgb, dom.a);

  // Dark mode gentle 0.92 brightness softening cleanly in shader
  col *= mix(1.0, 0.92, uIsDark);

  // Delicate fishing-water glint in bottom-left ripple rings
  vec3 waterTint = mix(vec3(0.98, 0.92, 0.88), mix(uAccentOrange, uAccentPink, 0.45), 0.35);
  col = mix(col, min(vec3(1.0), col + waterTint * 0.34), waterCaustic * 0.65);

  // 3. Silky warm sunset-orange -> rose-pink holographic sheen sweep on hover
  if (uHover > 0.001) {
    float diag = (vUv.x - uMouse.x) * 0.85 + (vUv.y - uMouse.y) * 0.62;
    float sheenBand = exp(-pow(diag / 0.28, 2.0));
    float radial = exp(-dot(vUv - uMouse, vUv - uMouse) * 4.2);
    // Smooth periodic phase (no fract wrap seam!)
    float prismPhase = 0.5 + 0.5 * sin((vUv.x * 2.2 + vUv.y * 1.5 - uMouse.x * 1.8) + uTime * 0.85);
    vec3 holoCol = warmSheenColor(prismPhase);
    float sheenAmt = (sheenBand * 0.58 + radial * 0.42) * uHover;
    // Tint linework & paper with warm luminous glass sheen without washing out the adorable ink lines
    col = mix(col, mix(col, holoCol, 0.22) + holoCol * 0.14, sheenAmt * mix(0.62, 0.54, uIsDark));
    // Soft warm edge rim glow on hover
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float rim = (1.0 - smoothstep(0.0, 0.085, edgeDist)) * uHover;
    col = mix(col, holoCol, rim * 0.24);
  }

  // Interactive ripple warm caustic highlight
  if (interGlow > 0.001) {
    vec3 ringCol = warmSheenColor(0.5 + 0.5 * sin(vUv.x * 3.6 + vUv.y * 2.4 + uTime * 1.4));
    col = mix(col, min(vec3(1.0), col + ringCol * 0.42), clamp(interGlow * 0.55, 0.0, 0.65));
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
  let primary = [0.86, 0.33, 0.34];
  let accentOrange = [1.0, 0.56, 0.28];
  let accentPink = [0.98, 0.34, 0.58];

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
    primary = resolveCssColorRGB('var(--primary)', [0.86, 0.33, 0.34]);
    accentOrange = resolveCssColorRGB('var(--accent-orange)', [1.0, 0.56, 0.28]);
    accentPink = resolveCssColorRGB('var(--accent-pink)', [0.98, 0.34, 0.58]);
  };

  const renderFrame = (now) => {
    if (destroyed || !hasUploaded || canvas.width <= 0 || canvas.height <= 0) return;
    mouseX += (mouseTargetX - mouseX) * 0.14;
    mouseY += (mouseTargetY - mouseY) * 0.14;
    hover += (hoverTarget - hover) * 0.12;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(1.0, 1.0, 1.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    program.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, domTex.texture);
    program.set1i('uDomTex', 0);
    program.set1f('uTime', (now - startTime) * 0.001);
    program.set2f('uMouse', mouseX, mouseY);
    program.set1f('uHover', hover);
    program.set1f('uIsDark', isDark);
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

  const updatePointer = (e, seedHoverRipple = false) => {
    const rect = wrapEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    mouseTargetX = nx;
    mouseTargetY = ny;
    hoverTarget = 1.0;

    if (seedHoverRipple) {
      const now = performance.now();
      if (now - lastRippleAt >= 180) {
        seedRipple(nx, ny, 0.55);
        lastRippleAt = now;
      }
    }
  };

  const onPointerEnter = (e) => updatePointer(e, true);
  const onPointerMove = (e) => updatePointer(e, true);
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
