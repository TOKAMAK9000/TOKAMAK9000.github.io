// Progressive W3C 2026 html-in-canvas DOM capture, lifecycle, hit-test sync,
// ResizeObserver backing-pixel management & Tier 2 SVG filter helpers.

import { detectHtmlInCanvas } from './capability.js';

let svgFilterInjected = false;

/**
 * Injects a lightweight hidden inline SVG filter for Tier 2 chromatic ink-edge refraction.
 */
export function ensureSvgInkFilter() {
  if (svgFilterInjected || typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('tokamak-fx-svg-defs')) {
    svgFilterInjected = true;
    return;
  }
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.id = 'tokamak-fx-svg-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;';
  svg.innerHTML = `
    <defs>
      <filter id="tokamak-ink-chromatic" color-interpolation-filters="sRGB">
        <feColorMatrix in="SourceGraphic" type="matrix"
          values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
        <feOffset in="red" dx="1.2" dy="0" result="redShift"/>
        <feColorMatrix in="SourceGraphic" type="matrix"
          values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb"/>
        <feOffset in="gb" dx="-0.8" dy="0" result="gbShift"/>
        <feBlend in="redShift" in2="gbShift" mode="screen" result="merged"/>
        <feComposite in="merged" in2="SourceGraphic" operator="atop"/>
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);
  svgFilterInjected = true;
}

/**
 * Returns layout offset (CSS px) of `el` relative to `container` (walking offsetParent)
 * so updateElementGeometry transforms never corrupt base layout measurements.
 */
export function getElementLayoutInCanvas(el, canvas) {
  let left = 0;
  let top = 0;
  let cur = el;
  let guard = 0;
  while (cur && cur !== canvas && guard < 16) {
    left += cur.offsetLeft || 0;
    top += cur.offsetTop || 0;
    cur = cur.offsetParent;
    guard++;
  }
  return {
    left,
    top,
    width: el.offsetWidth || 0,
    height: el.offsetHeight || 0,
  };
}

/**
 * Safely uploads a `[drawable]` DOM element into a WebGL2 texture slot using the
 * verified 2026 Chrome 157+/158 `gl.texElementSubImage2D` API with pre-allocation.
 * MUST only be called inside `canvas.onpaint` after first paint!
 */
export function uploadDrawableTexture(gl, canvas, el, slot, sliceConfig = null) {
  if (!gl || !canvas || !el || !slot?.texture) return null;
  if (typeof canvas.getElementImageDefaultSize !== 'function') return null;

  let defSize;
  try {
    defSize = canvas.getElementImageDefaultSize(el);
  } catch {
    return null;
  }
  if (!defSize || defSize.width <= 0 || defSize.height <= 0) return null;

  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 8192;
  let texW;
  let texH;
  let cfg = null;

  if (sliceConfig) {
    const sx = Math.max(0, Math.min(defSize.width - 1, sliceConfig.sx || 0));
    const sy = Math.max(0, Math.min(defSize.height - 1, sliceConfig.sy || 0));
    const sw = Math.max(1, Math.min(defSize.width - sx, sliceConfig.swidth || defSize.width));
    const sh = Math.max(1, Math.min(defSize.height - sy, sliceConfig.sheight || defSize.height));
    texW = Math.max(1, Math.min(maxTex, Math.ceil(sliceConfig.width || sw)));
    texH = Math.max(1, Math.min(maxTex, Math.ceil(sliceConfig.height || sh)));
    cfg = { sx, sy, swidth: sw, sheight: sh, width: texW, height: texH };
  } else {
    texW = Math.max(1, Math.min(maxTex, Math.ceil(defSize.width)));
    texH = Math.max(1, Math.min(maxTex, Math.ceil(defSize.height)));
    if (texW !== defSize.width || texH !== defSize.height) {
      cfg = {
        sx: 0,
        sy: 0,
        swidth: defSize.width,
        sheight: defSize.height,
        width: texW,
        height: texH,
      };
    }
  }

  gl.bindTexture(gl.TEXTURE_2D, slot.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  if (slot.width !== texW || slot.height !== texH) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    slot.width = texW;
    slot.height = texH;
  }
  try {
    if (cfg) {
      gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el, cfg);
    } else {
      gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el);
    }
    return { width: texW, height: texH, defaultWidth: defSize.width, defaultHeight: defSize.height };
  } catch {
    return null;
  }
}

/**
 * Safely calls canvas.updateElementGeometry(el, ...) in CSS pixels relative to
 * canvas content box. Mandatory for WebGL2 hit-testing & text selection!
 */
export function syncElementGeometry(canvas, el, { canvasTransform, canvasClip, preserveHitTestOrder = true } = {}) {
  if (!canvas || !el || typeof canvas.updateElementGeometry !== 'function') return;
  try {
    const opts = { preserveHitTestOrder };
    if (canvasTransform) opts.canvasTransform = canvasTransform;
    if (canvasClip) opts.canvasClip = canvasClip;
    canvas.updateElementGeometry(el, opts);
  } catch {
    /* ignore if element detached during transition */
  }
}

/**
 * Progressively mounts `<canvas content="drawable">` inside `stageEl`, reparenting
 * `drawables` inside with boolean `drawable` attribute, managing backing resolution
 * via ResizeObserver('device-pixel-content-box'), font-load repaint, and 100% clean
 * unmount back to original semantic DOM.
 */
export function mountDrawableStage({
  stageEl,
  drawables = [],
  preserveGrid = false,
  stickyViewport = false,
  stickyTopPx = 56,
  canvasClass = 'hic-stage-canvas',
  onPaint,
  onResize,
}) {
  const caps = detectHtmlInCanvas();
  if (!stageEl || !caps.webgl2 || !caps.geometry) return null;

  const drawableList = Array.from(drawables).filter(Boolean);
  if (drawableList.length === 0) return null;

  // Snapshot original DOM positions and stage inline styles so unmount is lossless
  const savedNodes = drawableList.map((el) => ({
    el,
    parent: el.parentNode,
    nextSibling: el.nextSibling,
    hadDrawable: el.hasAttribute('drawable'),
    prevWidth: el.style.width,
    prevMinHeight: el.style.minHeight,
  }));
  const savedStageStyle = {
    position: stageEl.style.position,
    minHeight: stageEl.style.minHeight,
    display: stageEl.style.display,
    padding: stageEl.style.padding,
    gap: stageEl.style.gap,
  };

  const canvas = document.createElement('canvas');
  canvas.setAttribute('content', 'drawable');
  canvas.className = canvasClass;
  canvas.dataset.hicManaged = 'true';

  let layoutMirror = null;

  if (stickyViewport) {
    canvas.style.display = 'block';
    canvas.style.position = 'sticky';
    canvas.style.top = `${stickyTopPx}px`;
    canvas.style.width = '100%';
    canvas.style.height = `calc(100vh - ${stickyTopPx}px)`;
    canvas.style.zIndex = '2';
    stageEl.style.position = stageEl.style.position || 'relative';
  } else {
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.position = 'relative';
  }

  // If preserving a CSS Grid container (e.g. .manga-grid), create an inner mirror
  // carrying the stage's CSS classes so `.manga-grid > .manga-card` rules stay 100% valid!
  if (preserveGrid) {
    layoutMirror = document.createElement('div');
    layoutMirror.className = stageEl.className;
    layoutMirror.dataset.hicGridMirror = 'true';
    layoutMirror.style.width = '100%';
    layoutMirror.style.margin = '0';
    // Prevent outer stage from doubling grid padding/columns while hosting the single canvas
    stageEl.classList.add('hic-grid-host');
    stageEl.style.display = 'block';
    stageEl.style.padding = '0';
    canvas.appendChild(layoutMirror);
  }

  for (const item of savedNodes) {
    item.el.setAttribute('drawable', '');
    if (!preserveGrid) {
      item.el.style.width = '100%';
    }
    if (layoutMirror) {
      layoutMirror.appendChild(item.el);
    } else {
      canvas.appendChild(item.el);
    }
  }

  stageEl.appendChild(canvas);
  stageEl.dataset.hicActive = 'native';

  let disposed = false;
  let hasFirstPaint = false;
  let paintPending = false;
  let backingW = 1;
  let backingH = 1;
  let cssW = 1;
  let cssH = 1;

  function syncCanvasCssHeight() {
    if (disposed) return;
    if (stickyViewport) {
      const targetEl = drawableList[0];
      const fullH = Math.max(targetEl.scrollHeight || 0, targetEl.offsetHeight || 0, 320);
      stageEl.style.minHeight = `${Math.ceil(fullH)}px`;
      const vh = Math.max(240, window.innerHeight - stickyTopPx);
      const clampedH = Math.min(vh, Math.ceil(fullH));
      canvas.style.height = `${clampedH}px`;
    } else {
      const measureEl = layoutMirror || drawableList[0];
      let stageMinH = 0;
      if (!preserveGrid) {
        const cs = getComputedStyle(stageEl);
        stageMinH = parseFloat(cs.minHeight) || 0;
      }
      if (!preserveGrid && drawableList.length === 1) {
        drawableList[0].style.minHeight = stageMinH > 0 ? `${Math.ceil(stageMinH)}px` : savedNodes[0].prevMinHeight;
      }
      const h = Math.max(measureEl.scrollHeight || 0, measureEl.offsetHeight || 0, stageMinH, 64);
      canvas.style.height = `${Math.ceil(h)}px`;
    }
  }

  syncCanvasCssHeight();

  function requestPaint() {
    if (disposed || paintPending) return;
    paintPending = true;
    try {
      canvas.requestPaint();
    } catch {
      paintPending = false;
    }
  }

  canvas.onpaint = (event) => {
    paintPending = false;
    if (disposed) return;
    hasFirstPaint = true;
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    if (typeof onPaint === 'function') {
      onPaint({
        canvas,
        event,
        backingWidth: canvas.width,
        backingHeight: canvas.height,
        cssWidth: cssW,
        cssHeight: cssH,
        requestPaint,
      });
    }
  };

  // Device-pixel-exact backing size via ResizeObserver('device-pixel-content-box')
  const dpbObserver = new ResizeObserver((entries) => {
    if (disposed) return;
    const entry = entries[0];
    if (!entry) return;
    let w = 0;
    let h = 0;
    if (entry.devicePixelContentBoxSize && entry.devicePixelContentBoxSize[0]) {
      w = Math.round(entry.devicePixelContentBoxSize[0].inlineSize);
      h = Math.round(entry.devicePixelContentBoxSize[0].blockSize);
    } else {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      w = Math.round(entry.contentRect.width * dpr);
      h = Math.round(entry.contentRect.height * dpr);
    }
    w = Math.max(1, w);
    h = Math.max(1, h);
    if (w !== backingW || h !== backingH) {
      backingW = w;
      backingH = h;
      canvas.width = w;
      canvas.height = h;
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      if (typeof onResize === 'function') {
        onResize({ backingWidth: w, backingHeight: h, cssWidth: cssW, cssHeight: cssH });
      }
      requestPaint();
    }
  });

  try {
    dpbObserver.observe(canvas, { box: 'device-pixel-content-box' });
  } catch {
    dpbObserver.observe(canvas);
  }

  // Observe layout size of content inside canvas so height adapts on font/filter/resize
  const contentObserver = new ResizeObserver(() => {
    if (disposed) return;
    syncCanvasCssHeight();
    requestPaint();
  });
  contentObserver.observe(layoutMirror || drawableList[0]);

  const onWinResize = () => {
    if (disposed) return;
    syncCanvasCssHeight();
    requestPaint();
  };
  window.addEventListener('resize', onWinResize, { passive: true });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!disposed) {
        syncCanvasCssHeight();
        requestPaint();
      }
    }).catch(() => {});
  }

  // Kick off initial paint safely
  requestPaint();

  return {
    canvas,
    layoutMirror,
    drawables: drawableList,
    get hasFirstPaint() { return hasFirstPaint; },
    requestPaint,
    syncHeight() {
      syncCanvasCssHeight();
      requestPaint();
    },
    unmount() {
      if (disposed) return;
      disposed = true;
      canvas.onpaint = null;
      dpbObserver.disconnect();
      contentObserver.disconnect();
      window.removeEventListener('resize', onWinResize);

      for (const item of savedNodes) {
        try {
          if (typeof canvas.clearElementGeometry === 'function') {
            canvas.clearElementGeometry(item.el);
          }
        } catch { /* ignore */ }
        if (!item.hadDrawable) item.el.removeAttribute('drawable');
        item.el.style.width = item.prevWidth;
        item.el.style.minHeight = item.prevMinHeight;
        if (item.parent) {
          if (item.nextSibling && item.nextSibling.parentNode === item.parent) {
            item.parent.insertBefore(item.el, item.nextSibling);
          } else {
            item.parent.appendChild(item.el);
          }
        }
      }

      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      stageEl.classList.remove('hic-grid-host');
      stageEl.style.position = savedStageStyle.position;
      stageEl.style.minHeight = savedStageStyle.minHeight;
      stageEl.style.display = savedStageStyle.display;
      stageEl.style.padding = savedStageStyle.padding;
      stageEl.style.gap = savedStageStyle.gap;
      delete stageEl.dataset.hicActive;
    },
  };
}
