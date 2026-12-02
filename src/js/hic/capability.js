// Chrome 158 native html-in-canvas capability detection, context tracking,
// live CSS color resolution (OKLCH/color-mix -> linear sRGB), and test hook.

const activeContexts = new Set();
let heroActive = false;
let avatarActive = false;
let ambientActive = false;

let colorProbeEl = null;
let colorCanvasCtx = null;

function isReducedMotion() {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

function isDisabledByQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('hic') === 'off';
  } catch {
    return false;
  }
}

export function hasNativeHtmlInCanvas() {
  if (typeof window === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return false;
  }
  if (typeof WebGL2RenderingContext === 'undefined') {
    return false;
  }
  return (
    'content' in HTMLCanvasElement.prototype &&
    'requestPaint' in HTMLCanvasElement.prototype &&
    'getElementImageDefaultSize' in HTMLCanvasElement.prototype &&
    'updateElementGeometry' in HTMLCanvasElement.prototype &&
    'texElementSubImage2D' in WebGL2RenderingContext.prototype
  );
}

export function canUseHic() {
  return hasNativeHtmlInCanvas() && !isReducedMotion() && !isDisabledByQuery();
}

export function canUseAmbientGl() {
  if (typeof window === 'undefined' || typeof WebGL2RenderingContext === 'undefined') {
    return false;
  }
  return !isReducedMotion() && !isDisabledByQuery();
}

export function isHicDisabled() {
  return isDisabledByQuery();
}

export function prefersReducedMotion() {
  return isReducedMotion();
}

function syncDebugHook() {
  if (typeof window === 'undefined') return;
  const supported = hasNativeHtmlInCanvas();
  if (!window.__BLOG_HIC__) {
    window.__BLOG_HIC__ = {
      supported,
      heroActive,
      avatarActive,
      ambientActive,
      activeContexts: activeContexts.size,
    };
  } else {
    window.__BLOG_HIC__.supported = supported;
    window.__BLOG_HIC__.heroActive = heroActive;
    window.__BLOG_HIC__.avatarActive = avatarActive;
    window.__BLOG_HIC__.ambientActive = ambientActive;
    window.__BLOG_HIC__.activeContexts = activeContexts.size;
  }
}

export function registerContext(record) {
  if (!record) return;
  activeContexts.add(record);
  syncDebugHook();
}

export function unregisterContext(record) {
  if (!record) return;
  activeContexts.delete(record);
  syncDebugHook();
}

export function getActiveContextCount() {
  return activeContexts.size;
}

export function setHeroActive(active) {
  heroActive = Boolean(active);
  syncDebugHook();
}

export function setAvatarActive(active) {
  avatarActive = Boolean(active);
  syncDebugHook();
}

export function setAmbientActive(active) {
  ambientActive = Boolean(active);
  syncDebugHook();
}

export function initHicDebugHook() {
  syncDebugHook();
  return window.__BLOG_HIC__;
}

function ensureColorTools() {
  if (!colorCanvasCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    colorCanvasCtx = c.getContext('2d', { willReadFrequently: true });
  }
  if (!colorProbeEl && typeof document !== 'undefined' && document.documentElement) {
    colorProbeEl = document.createElement('span');
    colorProbeEl.setAttribute('aria-hidden', 'true');
    colorProbeEl.style.cssText =
      'position:fixed;top:-9999px;left:-9999px;width:0;height:0;visibility:hidden;pointer-events:none;';
    document.documentElement.appendChild(colorProbeEl);
  }
}

/**
 * Resolves any CSS color / custom property (including oklch(...) and color-mix(...))
 * into exact normalized sRGB floats [r, g, b] in [0, 1] matching live rendered pixels.
 */
export function resolveCssColorRGB(cssColor, fallback = [0.955, 0.96, 0.98]) {
  try {
    ensureColorTools();
    if (!colorCanvasCtx || !colorProbeEl) return fallback;
    if (typeof cssColor === 'string') {
      const varMatch = cssColor.trim().match(/^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/);
      if (varMatch) {
        const rawProp = getComputedStyle(document.documentElement)
          .getPropertyValue(varMatch[1])
          .trim();
        if (!rawProp) return fallback;
      }
    }
    colorProbeEl.style.color = '';
    colorProbeEl.style.color = cssColor;
    const computed = getComputedStyle(colorProbeEl).color;
    if (!computed) return fallback;
    colorCanvasCtx.clearRect(0, 0, 1, 1);
    colorCanvasCtx.fillStyle = computed;
    colorCanvasCtx.fillRect(0, 0, 1, 1);
    const data = colorCanvasCtx.getImageData(0, 0, 1, 1).data;
    if (data[3] === 0) return fallback;
    return [data[0] / 255, data[1] / 255, data[2] / 255];
  } catch {
    return fallback;
  }
}

export function resolveCssColorString(cssColor, fallback = '#f5f6fa') {
  try {
    ensureColorTools();
    if (!colorProbeEl) return fallback;
    colorProbeEl.style.color = '';
    colorProbeEl.style.color = cssColor;
    return getComputedStyle(colorProbeEl).color || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Sanitizes a cloned DOM subtree for safe inclusion inside an offscreen
 * viewport-bounded html-in-canvas capture slot: unwraps drawable canvases
 * (preserving their child DOM like .hero-visual), removes empty canvases,
 * strips scripts/ids/drawable/data-hic-* attributes to prevent nested HIC crashes.
 */
export function sanitizeCaptureClone(root) {
  if (!root || root.nodeType !== 1) return root;
  root.removeAttribute('id');
  root.removeAttribute('drawable');
  root.removeAttribute('data-hic-active');
  root.removeAttribute('data-hic-ready');

  // Unwrap drawable canvases that wrap DOM (e.g., .hero-hic-canvas -> .hero-visual)
  // and drop any plain canvases
  const canvases = Array.from(root.querySelectorAll('canvas'));
  for (const c of canvases) {
    if (c.childNodes.length > 0) {
      const frag = document.createDocumentFragment();
      while (c.firstChild) {
        frag.appendChild(c.firstChild);
      }
      c.replaceWith(frag);
    } else {
      c.remove();
    }
  }

  root.querySelectorAll('script, noscript').forEach((el) => el.remove());
  root.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  root.querySelectorAll('[drawable]').forEach((el) => el.removeAttribute('drawable'));
  root.querySelectorAll('[data-hic-active]').forEach((el) => el.removeAttribute('data-hic-active'));
  root.querySelectorAll('[data-hic-ready]').forEach((el) => el.removeAttribute('data-hic-ready'));
  root.querySelectorAll('[data-hic-avatar-ready]').forEach((el) => el.removeAttribute('data-hic-avatar-ready'));
  // Freeze CSS entrance animations (e.g., cardReveal starting at opacity: 0) on cloned snapshots
  root.querySelectorAll('.post-card, .blog-card, .site-hero, .hero-title, .hero-subtitle').forEach((el) => {
    el.style.animation = 'none';
    el.style.transition = 'none';
  });
  return root;
}
