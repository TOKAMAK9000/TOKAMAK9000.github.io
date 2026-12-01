// Shared WebGL2 context budget manager (<= 4 active contexts), shader/program
// compiler, subdivided mesh builders, image texture loader & 3D matrix math.

export const MAX_WEBGL_CONTEXTS = 4;

const activeContexts = new Set();
const telemetryListeners = new Set();

export function onContextBudgetChange(cb) {
  telemetryListeners.add(cb);
  return () => telemetryListeners.delete(cb);
}

function notifyBudgetChange() {
  for (const cb of telemetryListeners) {
    try { cb(activeContexts.size); } catch { /* ignore */ }
  }
}

export function getActiveContextCount() {
  return activeContexts.size;
}

export function getActiveContextOwners() {
  return Array.from(activeContexts, (r) => r.ownerId);
}

/**
 * Acquires a WebGL2 context while strictly enforcing MAX_WEBGL_CONTEXTS <= 4.
 * If at budget, evicts the lowest-priority registered context first.
 */
export function acquireWebGL2Context(canvas, ownerId, opts = {}) {
  if (!canvas) return null;
  const {
    priority = 1,
    alpha = true,
    antialias = true,
    premultipliedAlpha = true,
    preserveDrawingBuffer = false,
    powerPreference = 'high-performance',
    onEvict = null,
  } = opts;

  while (activeContexts.size >= MAX_WEBGL_CONTEXTS) {
    let victim = null;
    for (const rec of activeContexts) {
      if (rec.ownerId === ownerId) continue;
      if (!victim || rec.priority < victim.priority || (rec.priority === victim.priority && rec.createdAt < victim.createdAt)) {
        victim = rec;
      }
    }
    if (!victim) break;
    if (typeof victim.onEvict === 'function') {
      try { victim.onEvict(); } catch { /* ignore */ }
    }
    releaseWebGL2Context(victim);
  }

  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha,
      antialias,
      premultipliedAlpha,
      preserveDrawingBuffer,
      depth: false,
      stencil: false,
      powerPreference,
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const record = {
    gl,
    canvas,
    ownerId,
    priority,
    onEvict,
    createdAt: performance.now(),
    released: false,
  };
  activeContexts.add(record);
  notifyBudgetChange();
  return record;
}

export function releaseWebGL2Context(record) {
  if (!record || record.released) return;
  record.released = true;
  activeContexts.delete(record);
  try {
    const ext = record.gl?.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
  } catch { /* ignore */ }
  notifyBudgetChange();
}

export function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    console.warn('[fx] shader compile error:', log);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[fx] program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniformCache = new Map();
  return {
    program,
    use() {
      gl.useProgram(program);
    },
    loc(name) {
      if (!uniformCache.has(name)) {
        uniformCache.set(name, gl.getUniformLocation(program, name));
      }
      return uniformCache.get(name);
    },
    set1f(name, v) { const l = this.loc(name); if (l !== null) gl.uniform1f(l, v); },
    set1i(name, v) { const l = this.loc(name); if (l !== null) gl.uniform1i(l, v); },
    set2f(name, x, y) { const l = this.loc(name); if (l !== null) gl.uniform2f(l, x, y); },
    set3f(name, x, y, z) { const l = this.loc(name); if (l !== null) gl.uniform3f(l, x, y, z); },
    set3fv(name, arr) { const l = this.loc(name); if (l !== null) gl.uniform3fv(l, arr); },
    set4f(name, x, y, z, w) { const l = this.loc(name); if (l !== null) gl.uniform4f(l, x, y, z, w); },
    set4fv(name, arr) { const l = this.loc(name); if (l !== null) gl.uniform4fv(l, arr); },
    setMat4(name, mat) { const l = this.loc(name); if (l !== null) gl.uniformMatrix4fv(l, false, mat); },
    destroy() {
      gl.deleteProgram(program);
      uniformCache.clear();
    },
  };
}

export function createFullscreenQuadVAO(gl) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  // x, y, u, v
  const data = new Float32Array([
    -1, -1, 0, 0,
     1, -1, 1, 0,
    -1,  1, 0, 1,
     1, -1, 1, 0,
     1,  1, 1, 1,
    -1,  1, 0, 1,
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);
  return {
    vao,
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
    },
    destroy() {
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
    },
  };
}

export function createSubdividedGridMesh(gl, cols, rows) {
  const vertCount = (cols + 1) * (rows + 1);
  const verts = new Float32Array(vertCount * 2);
  let ptr = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      verts[ptr++] = c / cols;
      verts[ptr++] = v;
    }
  }
  const indices = new Uint16Array(cols * rows * 6);
  let iptr = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * (cols + 1) + c;
      const i1 = i0 + 1;
      const i2 = i0 + (cols + 1);
      const i3 = i2 + 1;
      indices[iptr++] = i0; indices[iptr++] = i1; indices[iptr++] = i2;
      indices[iptr++] = i1; indices[iptr++] = i3; indices[iptr++] = i2;
    }
  }
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return {
    vao,
    indexCount: indices.length,
    draw() {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    },
    destroy() {
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteVertexArray(vao);
    },
  };
}

export function createEmptyTexture(gl, linear = true) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const filter = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 0])
  );
  return { texture, width: 1, height: 1 };
}

const maskedCanvasCache = new Map();

function createBorderFloodMaskedCanvas(img, keyMode, defaultKeyColor) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { source: img, keyColor: defaultKeyColor.slice() };
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample exact paper color from bright inset corners
  const samplePts = keyMode === 'hero-cutout'
    ? [[10, 10], [10, Math.max(0, h - 11)], [Math.floor(w * 0.12), 10]]
    : [[8, 8], [Math.max(0, w - 9), 8], [8, Math.max(0, h - 9)], [Math.max(0, w - 9), Math.max(0, h - 9)]];

  let kr = 0, kg = 0, kb = 0, kn = 0;
  for (const [sx, sy] of samplePts) {
    const p = (sy * w + sx) * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma > 205) { kr += r; kg += g; kb += b; kn++; }
  }
  if (kn > 0) {
    kr /= kn; kg /= kn; kb /= kn;
  } else {
    kr = defaultKeyColor[0] * 255;
    kg = defaultKeyColor[1] * 255;
    kb = defaultKeyColor[2] * 255;
  }

  const tolSq = 46 * 46;
  const isPaper = (idx) => {
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const dr = r - kr, dg = g - kg, db = b - kb;
    if (dr * dr + dg * dg + db * db > tolSq) return false;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma <= 196) return false;
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    return (mx - mn) < 50;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (idx) => {
    if (!visited[idx] && isPaper(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed outer perimeter edges (stops strictly at dark sumi-ink outlines -> face & white coat stay 100% solid!)
  for (let x = 0; x < w; x++) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    trySeed(y * w);
    trySeed(y * w + (w - 1));
  }

  // For hero-atelier: also clear open sky pockets inside the amber/vermilion wireframe blueprints
  // (upper torus x<0.64, upper-right concentric rings x>0.78, lower-left blueprint ring x<0.55 & y>0.58)
  // while staying strictly outside Maki's face & white coat (sealed by black sumi-ink outlines)!
  if (keyMode === 'hero-cutout') {
    const maxY = Math.floor(h * 0.44);
    const leftTopX = Math.floor(w * 0.62);
    const leftShoulderX = Math.floor(w * 0.65);
    const shoulderY0 = Math.floor(h * 0.23);
    const rightX = Math.floor(w * 0.78);
    const lowerY0 = Math.floor(h * 0.56);
    const lowerXMax = Math.floor(w * 0.55);
    for (let y = 2; y < maxY; y += 3) {
      const lx = y >= shoulderY0 ? leftShoulderX : leftTopX;
      for (let x = 2; x < lx; x += 3) trySeed(y * w + x);
      for (let x = rightX; x < w - 2; x += 3) trySeed(y * w + x);
    }
    for (let y = lowerY0; y < h - 2; y += 3) {
      for (let x = 2; x < lowerXMax; x += 3) trySeed(y * w + x);
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) { const n = idx - 1; if (!visited[n] && isPaper(n)) { visited[n] = 1; queue[tail++] = n; } }
    if (x + 1 < w) { const n = idx + 1; if (!visited[n] && isPaper(n)) { visited[n] = 1; queue[tail++] = n; } }
    if (y > 0) { const n = idx - w; if (!visited[n] && isPaper(n)) { visited[n] = 1; queue[tail++] = n; } }
    if (y + 1 < h) { const n = idx + w; if (!visited[n] && isPaper(n)) { visited[n] = 1; queue[tail++] = n; } }
  }

  // Write clean transparent exterior alpha + 1px soft anti-aliased fringe feathering
  for (let idx = 0; idx < w * h; idx++) {
    const p = idx * 4;
    if (visited[idx]) {
      data[p + 3] = 0;
      continue;
    }
    const x = idx % w;
    const y = (idx - x) / w;
    const touchesBg =
      (x > 0 && visited[idx - 1]) ||
      (x + 1 < w && visited[idx + 1]) ||
      (y > 0 && visited[idx - w]) ||
      (y + 1 < h && visited[idx + w]);
    if (touchesBg) {
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const dist = Math.hypot(r - kr, g - kg, b - kb);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (dist < 76 && luma > 175) {
        const a = Math.max(0.15, Math.min(1.0, (dist - 32) / 44));
        data[p + 3] = Math.round(a * 255);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return { source: c, keyColor: [kr / 255, kg / 255, kb / 255] };
}

/**
 * Loads a same-origin image URL into a WebGL2 texture asynchronously.
 * Supports optional border flood-fill alpha masking ('border-cutout' | 'hero-cutout')
 * so character faces & white coats stay 100% opaque in both Paper and Night Reactor themes.
 */
export function loadImageTexture(
  gl,
  url,
  onLoaded = null,
  defaultKeyColor = [0.945, 0.918, 0.835],
  { keyMode = 'none' } = {}
) {
  const slot = createEmptyTexture(gl, true);
  const state = {
    texture: slot.texture,
    width: 1,
    height: 1,
    loaded: false,
    failed: false,
    keyColor: defaultKeyColor.slice(),
    image: null,
    destroy() {
      try { gl.deleteTexture(slot.texture); } catch { /* ignore */ }
    },
  };
  if (!url) {
    state.failed = true;
    return state;
  }
  const cacheKey = `${keyMode}::${url}`;
  const uploadSource = (source, w, h, keyColor) => {
    state.width = w;
    state.height = h;
    state.keyColor = keyColor;
    gl.bindTexture(gl.TEXTURE_2D, state.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    state.loaded = true;
    if (typeof onLoaded === 'function') onLoaded(state);
  };

  if (maskedCanvasCache.has(cacheKey)) {
    const cached = maskedCanvasCache.get(cacheKey);
    try {
      uploadSource(cached.source, cached.w, cached.h, cached.keyColor);
      return state;
    } catch { /* fall through to reload */ }
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    if (!img.naturalWidth || !img.naturalHeight) {
      state.failed = true;
      return;
    }
    try {
      state.image = img;
      let uploadEl = img;
      let keyColor = defaultKeyColor.slice();
      if (keyMode === 'border-cutout' || keyMode === 'hero-cutout') {
        const masked = createBorderFloodMaskedCanvas(img, keyMode, defaultKeyColor);
        uploadEl = masked.source;
        keyColor = masked.keyColor;
        maskedCanvasCache.set(cacheKey, {
          source: uploadEl,
          w: img.naturalWidth,
          h: img.naturalHeight,
          keyColor,
        });
      }
      uploadSource(uploadEl, img.naturalWidth, img.naturalHeight, keyColor);
    } catch {
      state.failed = true;
    }
  };
  img.onerror = () => {
    state.failed = true;
  };
  img.src = url;
  return state;
}

/**
 * Builds a DOMMatrix matching a centered 3D card tilt + uniform scale in CSS px
 * relative to the canvas top-left, for 1:1 updateElementGeometry hit-testing.
 */
export function buildCardHitTransform(left, top, width, height, rotXDeg, rotYDeg, scale, perspectivePx = 920) {
  const cx = left + width * 0.5;
  const cy = top + height * 0.5;
  try {
    const m = new DOMMatrix();
    m.translateSelf(cx, cy, 0);
    // Perspective projection term m34 = -1 / perspectivePx
    const p = new DOMMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / perspectivePx, 0, 0, 0, 1]);
    m.multiplySelf(p);
    m.rotateAxisAngleSelf(1, 0, 0, rotXDeg);
    m.rotateAxisAngleSelf(0, 1, 0, rotYDeg);
    m.scaleSelf(scale, scale, 1);
    m.translateSelf(-width * 0.5, -height * 0.5, 0);
    return m;
  } catch {
    return new DOMMatrix().translate(left, top);
  }
}
