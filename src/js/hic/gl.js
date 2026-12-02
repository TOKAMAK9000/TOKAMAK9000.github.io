// Minimal WebGL2 utilities for Chrome 158 html-in-canvas modules:
// context lifecycle, shader compilation, fullscreen quad VAO, and
// safe straight-RGBA texElementSubImage2D uploads.

import { registerContext, unregisterContext } from './capability.js';

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export function createContext(canvas, owner = 'hic', opts = {}) {
  if (!canvas) return null;
  const {
    alpha = true,
    antialias = true,
    premultipliedAlpha = true,
    preserveDrawingBuffer = false,
  } = opts;

  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha,
      antialias,
      premultipliedAlpha,
      preserveDrawingBuffer,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const record = { gl, canvas, owner, disposed: false };
  registerContext(record);
  return record;
}

export function disposeContext(record) {
  if (!record || record.disposed) return;
  record.disposed = true;
  unregisterContext(record);
  try {
    record.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // Ignore context loss errors during teardown
  }
}

export function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    console.warn('[hic/gl] Shader compile error:', log);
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
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    console.warn('[hic/gl] Program link error:', log);
    return null;
  }

  const uniforms = new Map();
  const loc = (name) => {
    if (!uniforms.has(name)) {
      uniforms.set(name, gl.getUniformLocation(program, name));
    }
    return uniforms.get(name);
  };

  return {
    program,
    use() {
      gl.useProgram(program);
    },
    set1f(name, v) {
      const l = loc(name);
      if (l !== null) gl.uniform1f(l, v);
    },
    set1i(name, v) {
      const l = loc(name);
      if (l !== null) gl.uniform1i(l, v);
    },
    set2f(name, x, y) {
      const l = loc(name);
      if (l !== null) gl.uniform2f(l, x, y);
    },
    set2fv(name, arr) {
      const l = loc(name);
      if (l !== null) gl.uniform2fv(l, arr);
    },
    set3f(name, x, y, z) {
      const l = loc(name);
      if (l !== null) gl.uniform3f(l, x, y, z);
    },
    set3fv(name, arr) {
      const l = loc(name);
      if (l !== null) gl.uniform3fv(l, arr);
    },
    set4f(name, x, y, z, w) {
      const l = loc(name);
      if (l !== null) gl.uniform4f(l, x, y, z, w);
    },
    set4fv(name, arr) {
      const l = loc(name);
      if (l !== null) gl.uniform4fv(l, arr);
    },
    destroy() {
      gl.deleteProgram(program);
      uniforms.clear();
    },
  };
}

export function createQuadVAO(gl) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  // x, y, u, v (bottom-left 0,0 -> top-right 1,1)
  const verts = new Float32Array([
    -1, -1, 0, 0,
     1, -1, 1, 0,
    -1,  1, 0, 1,
     1, -1, 1, 0,
     1,  1, 1, 1,
    -1,  1, 0, 1,
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);

  return {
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

export function createTexture(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { texture, width: 0, height: 0 };
}

/**
 * Uploads a `[drawable]` child DOM element into a WebGL2 RGBA8 texture via
 * Chrome 158's 5-argument `gl.texElementSubImage2D` (straight RGBA).
 * MUST ONLY be called synchronously inside `canvas.onpaint`!
 *
 * Note: `maxWidth`/`maxHeight` are retained for signature compatibility only.
 * Texture storage is always allocated to `Math.ceil(def.width) x Math.ceil(def.height)`
 * and uploaded via the 5-argument overload to avoid Chrome 158's 6-argument
 * options double-DPR-shrink bug and 1px `glCopySubTextureCHROMIUM` overflows
 * at fractional devicePixelRatio / browser zoom.
 */
export function uploadElementTexture(gl, canvas, el, slot, maxWidth = 0, maxHeight = 0) {
  void maxWidth;
  void maxHeight;
  if (!gl || !canvas || !el || !slot?.texture) return null;
  if (typeof canvas.getElementImageDefaultSize !== 'function') return null;

  let def;
  try {
    def = canvas.getElementImageDefaultSize(el);
  } catch {
    return null;
  }
  if (!def || def.width <= 0 || def.height <= 0) return null;

  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  const w = Math.max(1, Math.ceil(def.width));
  const h = Math.max(1, Math.ceil(def.height));
  if (w > maxTex || h > maxTex) return null;

  gl.bindTexture(gl.TEXTURE_2D, slot.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  if (slot.width !== w || slot.height !== h) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    slot.width = w;
    slot.height = h;
  }

  try {
    gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, el);
    return { width: w, height: h };
  } catch {
    return null;
  }
}
