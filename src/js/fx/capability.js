// Verified 2026 W3C html-in-canvas capability detection, tier routing & theme palettes.

let cachedCaps = null;

/**
 * Exact shipped Chrome/Edge 157+/158 html-in-canvas IDL feature detection.
 * NEVER checks deprecated `layoutsubtree` or `texElementImage2D`.
 */
export function detectHtmlInCanvas() {
  if (cachedCaps) return { ...cachedCaps };
  if (typeof window === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return { supported: false, canvas2d: false, webgl2: false, webgpu: false, geometry: false };
  }
  const c = document.createElement('canvas');
  let drawable = false;
  if ('content' in HTMLCanvasElement.prototype) {
    c.setAttribute('content', 'drawable');
    drawable = c.content === 'drawable';
  }
  const canvas2d = Boolean(
    drawable &&
    typeof c.requestPaint === 'function' &&
    typeof CanvasRenderingContext2D !== 'undefined' &&
    typeof CanvasRenderingContext2D.prototype.drawElementImage === 'function'
  );
  const webgl2 = Boolean(
    drawable &&
    typeof c.requestPaint === 'function' &&
    typeof WebGL2RenderingContext !== 'undefined' &&
    typeof WebGL2RenderingContext.prototype.texElementSubImage2D === 'function'
  );
  const webgpu = Boolean(
    drawable &&
    typeof GPUQueue !== 'undefined' &&
    typeof GPUQueue.prototype.drawElementImageToTexture === 'function'
  );
  const geometry = Boolean(
    drawable &&
    typeof c.updateElementGeometry === 'function' &&
    typeof c.getElementImageDefaultSize === 'function'
  );
  cachedCaps = {
    supported: Boolean((canvas2d || webgl2) && geometry),
    canvas2d,
    webgl2,
    webgpu,
    geometry,
  };
  return { ...cachedCaps };
}

/**
 * Returns true if Tier 2 fallback is explicitly forced via URL param (?hic=fallback)
 * or test hook (window.__HIC_FORCE_FALLBACK__).
 */
export function isFallbackForced() {
  if (typeof window === 'undefined') return false;
  if (window.__HIC_FORCE_FALLBACK__ === true) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = (params.get('hic') || '').toLowerCase();
    return val === 'fallback' || val === 'tier2' || val === '0' || val === 'false';
  } catch {
    return false;
  }
}

/**
 * Resolves effective FX rendering tier for the given mode ('cinema' | 'overdrive' | 'paper').
 */
export function resolveFxTier(mode = 'cinema') {
  if (mode === 'paper') return 'paper';
  if (isFallbackForced()) return 'fallback';
  const caps = detectHtmlInCanvas();
  return caps.webgl2 && caps.geometry ? 'native' : 'fallback';
}

const PALETTES = {
  paper: {
    isDark: 0.0,
    bg: [245 / 255, 241 / 255, 232 / 255],       // #F5F1E8
    surface: [251 / 255, 249 / 255, 243 / 255],  // #FBF9F3
    recessed: [236 / 255, 230 / 255, 216 / 255], // #ECE6D8
    ink: [20 / 255, 19 / 255, 17 / 255],         // #141311
    muted: [94 / 255, 88 / 255, 78 / 255],       // #5E584E
    vermilion: [217 / 255, 43 / 255, 43 / 255],  // #D92B2B
    amber: [224 / 255, 120 / 255, 0 / 255],      // #E07800
    indigo: [30 / 255, 58 / 255, 95 / 255],      // #1E3A5F
    hex: {
      bg: '#F5F1E8',
      surface: '#FBF9F3',
      ink: '#141311',
      vermilion: '#D92B2B',
      amber: '#E07800',
      indigo: '#1E3A5F',
    },
  },
  reactor: {
    isDark: 1.0,
    bg: [17 / 255, 16 / 255, 14 / 255],          // #11100E
    surface: [25 / 255, 23 / 255, 20 / 255],     // #191714
    recessed: [34 / 255, 31 / 255, 27 / 255],    // #221F1B
    ink: [242 / 255, 236 / 255, 224 / 255],      // #F2ECE0
    muted: [156 / 255, 147 / 255, 132 / 255],    // #9C9384
    vermilion: [240 / 255, 68 / 255, 56 / 255],  // #F04438
    amber: [255 / 255, 160 / 255, 26 / 255],     // #FFA01A
    indigo: [116 / 255, 168 / 255, 216 / 255],   // #74A8D8
    hex: {
      bg: '#11100E',
      surface: '#191714',
      ink: '#F2ECE0',
      vermilion: '#F04438',
      amber: '#FFA01A',
      indigo: '#74A8D8',
    },
  },
};

export function getThemePalette(theme = 'paper') {
  return theme === 'reactor' ? PALETTES.reactor : PALETTES.paper;
}
