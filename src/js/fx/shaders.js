// GLSL ES 3.00 shader library for all 6 TOKAMAK // PRESS html-in-canvas set-pieces.
// Strictly adheres to the 4-ink editorial palette: archival washi, sumi ink, NERV vermilion, plasma amber.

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

// ============================================================================
// SET-PIECE #1: HERO ATELIER STAGE (Background + Particles + DOM Composite)
// ============================================================================

export const HERO_BG_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uArtTex;
uniform float uHasArt;
uniform vec2 uResolution;
uniform vec2 uArtSize;
uniform vec2 uMouse;
uniform float uPointerActive;
uniform float uTime;
uniform float uIsDark;
uniform vec3 uBgColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;
uniform vec3 uKeyColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float halftoneDot(vec2 px, float angle, float cell, float radius) {
  float c = cos(angle), s = sin(angle);
  vec2 rot = mat2(c, -s, s, c) * px;
  vec2 gv = fract(rot / cell) - 0.5;
  return 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(gv));
}

void main() {
  vec2 px = vUv * uResolution;
  vec3 col = uBgColor;

  // Subtle architectural drafting-grid ticks (editorial registration marks)
  vec2 grid = abs(fract(px / 48.0 - 0.5) - 0.5) * 48.0;
  float gridLine = 1.0 - smoothstep(0.0, 1.2, min(grid.x, grid.y));
  col = mix(col, uInkColor, gridLine * (uIsDark > 0.5 ? 0.045 : 0.032));

  // Subtle Ben-Day halftone corner accent in upper-right quadrant
  float htMask = smoothstep(0.38, 0.95, vUv.x) * smoothstep(0.25, 0.98, vUv.y);
  float ht = halftoneDot(px, 0.785398, 7.0, 0.22 * htMask);
  col = mix(col, uInkColor, ht * (uIsDark > 0.5 ? 0.07 : 0.05));

  // Mouse parallax shift for depth
  vec2 parallax = (uMouse - 0.5) * vec2(0.014, -0.010);

  if (uHasArt > 0.5) {
    // Anchor 16:9 artwork toward top-right so Maki-9000's head & amber hairpin are NEVER cropped
    float stageAspect = uResolution.x / max(1.0, uResolution.y);
    float artAspect = uArtSize.x / max(1.0, uArtSize.y);
    vec2 uv = vUv + parallax;
    if (stageAspect > artAspect) {
      float scale = artAspect / stageAspect;
      // Top-anchored cover fit (v=1.0 is top of image with UNPACK_FLIP_Y_WEBGL=true)
      uv.y = 1.0 - (1.0 - uv.y) * scale;
    } else {
      float scale = stageAspect / artAspect;
      // Right-anchored cover fit so Maki stays framed cleanly on narrower widths
      uv.x = 1.0 - (1.0 - uv.x) * scale;
    }

    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      vec4 artSample = texture(uArtTex, uv);
      vec3 art = artSample.rgb;
      // Border flood-fill alpha mask in gl-utils.js removes ONLY exterior cream paper,
      // keeping Maki's pale skin, glasses & white lab coat 100% solid and opaque!
      float leftFade = smoothstep(0.06, 0.24, vUv.x);
      // On narrow/portrait viewports (mobile), keep art softly recessed behind hero typography
      float narrowAtten = mix(0.28, 1.0, smoothstep(0.75, 1.18, stageAspect));
      float edgeFade = smoothstep(0.0, 0.025, uv.x) * smoothstep(1.0, 0.975, uv.x)
                     * smoothstep(0.0, 0.03, uv.y) * smoothstep(1.0, 0.985, uv.y);
      float mask = artSample.a * leftFade * edgeFade * narrowAtten;

      if (uIsDark < 0.5) {
        // Paper daylight: seamless #F5F1E8 integration with 100% untouched cel art
        col = mix(col, art, mask);
      } else {
        // MAGI Night Reactor: clean studio-lit cutout + subtle amber silhouette rim, ZERO hollowed face/coat!
        vec2 stepUv = vec2(2.0) / max(uArtSize, vec2(1.0));
        float aL = texture(uArtTex, clamp(uv - vec2(stepUv.x, 0.0), 0.0, 1.0)).a;
        float aR = texture(uArtTex, clamp(uv + vec2(stepUv.x, 0.0), 0.0, 1.0)).a;
        float aU = texture(uArtTex, clamp(uv + vec2(0.0, stepUv.y), 0.0, 1.0)).a;
        float rim = clamp(abs(artSample.a - aL) + abs(artSample.a - aR) + abs(artSample.a - aU), 0.0, 1.0) * mask;
        float sat = max(max(art.r, art.g), art.b) - min(min(art.r, art.g), art.b);
        // Gentle low-glare studio dim on whites while letting amber/vermilion accents glow vividly
        vec3 nightArt = mix(art * 0.88, art * 1.08, smoothstep(0.18, 0.45, sat));
        nightArt = mix(nightArt, uAmber, rim * 0.48);
        col = mix(col, nightArt, mask);
      }
    }
  } else {
    // Graceful procedural Tokamak magnetic blueprint fallback while art loads
    vec2 center = vec2(0.70, 0.52) + parallax * 1.4;
    vec2 d = (vUv - center) * vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    float r = length(d);
    float a = atan(d.y, d.x);
    float ring1 = 1.0 - smoothstep(0.003, 0.008, abs(r - 0.28));
    float ring2 = 1.0 - smoothstep(0.002, 0.006, abs(r - 0.18));
    float spiral = 1.0 - smoothstep(0.002, 0.007, abs(r - (0.23 + 0.05 * sin(a * 6.0 - uTime * 1.2))));
    col = mix(col, uAmber, (ring1 * 0.45 + spiral * 0.55));
    col = mix(col, uVermilion, ring2 * 0.5);
  }

  // Subtle magnetic cursor dipole field ring ONLY when pointer interacts with stage (0 at rest!)
  if (uPointerActive > 0.01) {
    vec2 md = (vUv - uMouse) * vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    float mr = length(md);
    float dipoleRing = (1.0 - smoothstep(0.0015, 0.004, abs(mr - 0.075))) * 0.22 * uPointerActive;
    col = mix(col, uAmber, dipoleRing);
  }

  // Subtle archival paper grain
  float grain = (hash21(floor(px * 0.5) + fract(uTime * 0.01)) - 0.5) * 0.018;
  col += grain;

  fragColor = vec4(col, 1.0);
}
`;

export const HERO_PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;   // NDC [-1, 1]
layout(location = 1) in vec4 aMeta;  // x: size, y: hueMix (0=amber,1=vermilion), z: hitFlash, w: alpha

uniform float uDpr;
out vec4 vMeta;

void main() {
  vMeta = aMeta;
  gl_Position = vec4(aPos, 0.0, 1.0);
  gl_PointSize = clamp(aMeta.x * uDpr * (1.0 + aMeta.z * 0.9), 2.0, 14.0);
}
`;

export const HERO_PARTICLE_FS = `#version 300 es
precision highp float;
in vec4 vMeta;
out vec4 fragColor;

uniform vec3 uAmber;
uniform vec3 uVermilion;
uniform vec3 uInkColor;
uniform float uIsDark;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  // Crisp cel-shaded anime diamond/rhombus spark rather than blurry orb
  float diamond = abs(p.x) + abs(p.y);
  float core = 1.0 - smoothstep(0.45, 0.92, diamond);
  if (core < 0.02) discard;

  vec3 baseCol = mix(uAmber, uVermilion, vMeta.y);
  vec3 flashCol = mix(baseCol, uIsDark > 0.5 ? vec3(1.0, 0.95, 0.85) : uInkColor, vMeta.z * 0.65);
  // Crisp dark/bright ink rim around spark
  float rim = smoothstep(0.55, 0.85, diamond) * (1.0 - smoothstep(0.85, 0.98, diamond));
  vec3 finalCol = mix(flashCol, uInkColor, rim * 0.35);
  float alpha = core * vMeta.w;
  fragColor = vec4(finalCol * alpha, alpha);
}
`;

export const HERO_DOM_COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDomTex;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec2 uMouseVel;
uniform float uTime;
uniform float uOverdrive;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;

float halftoneDot(vec2 px, float cell, float rad) {
  float c = 0.70710678, s = 0.70710678;
  vec2 rot = mat2(c, -s, s, c) * px;
  vec2 gv = fract(rot / cell) - 0.5;
  return 1.0 - smoothstep(rad - 0.08, rad + 0.08, length(gv));
}

void main() {
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec4 center = texture(uDomTex, vUv);

  // Distance to pointer in aspect-corrected space
  float aspect = uResolution.x / max(1.0, uResolution.y);
  float dist = length((vUv - uMouse) * vec2(aspect, 1.0));
  float proximity = 1.0 - smoothstep(0.05, 0.28, dist);

  // Micro-chromatic vermilion/amber split STRICTLY proportional to cursor velocity (0.0 at rest!)
  float velMag = clamp(length(uMouseVel) * 0.012, 0.0, 1.0);
  vec2 velDir = velMag > 0.001 ? normalize(uMouseVel) : vec2(1.0, 0.0);
  float shiftPx = velMag * (1.5 + uOverdrive * 1.2) * (0.25 + 0.75 * proximity);
  vec2 shiftUv = velDir * shiftPx * texel;

  vec4 sPlus = texture(uDomTex, clamp(vUv + shiftUv, 0.0, 1.0));
  vec4 sMinus = texture(uDomTex, clamp(vUv - shiftUv, 0.0, 1.0));

  // Sobel edge detection on DOM alpha + luma near cursor
  float aL = texture(uDomTex, vUv - vec2(texel.x, 0.0)).a;
  float aR = texture(uDomTex, vUv + vec2(texel.x, 0.0)).a;
  float aT = texture(uDomTex, vUv + vec2(0.0, texel.y)).a;
  float aB = texture(uDomTex, vUv - vec2(0.0, texel.y)).a;
  float edge = clamp(abs(aR - aL) + abs(aT - aB), 0.0, 1.0);

  vec3 col = center.rgb;
  float alpha = center.a;

  if (shiftPx > 0.05) {
    float frEdge = abs(sPlus.a - sMinus.a);
    col += uAmber * sPlus.a * frEdge * 0.22;
    col += uVermilion * sMinus.a * frEdge * 0.22;
    alpha = max(alpha, max(sPlus.a, sMinus.a) * 0.35);
  }

  // Subtle Ben-Day halftone sheen & crisp Sobel ink bloom on hovered interactive regions
  float ht = halftoneDot(vUv * uResolution, 6.0, 0.28);
  col = mix(col, mix(col, uAmber, 0.28), proximity * ht * center.a * 0.22);
  col = mix(col, uVermilion, edge * proximity * (0.28 + uOverdrive * 0.2));

  fragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SET-PIECE #2: 16x16 3D SPRING MANGA CARDS (Halftone + Speedlines + Chromatic)
// ============================================================================

export const MANGA_CARD_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aGrid; // [0..1, 0..1] (x: left->right, y: top->bottom)

uniform vec4 uCardRect;   // x: left, y: top, z: width, w: height (CSS px relative to canvas)
uniform vec2 uCanvasCss;  // canvas CSS width, height
uniform vec2 uTilt;       // x: rotX (rad), y: rotY (rad)
uniform float uScale;     // click anticipation compression (e.g. 0.975..1.0)
uniform float uBend;      // cylindrical page-flex amount
uniform float uHover;

out vec2 vUv;
out vec2 vLocal;
out float vLight;

void main() {
  vLocal = aGrid;
  // UNPACK_FLIP_Y_WEBGL = true -> texture v=1 is top, v=0 is bottom
  vUv = vec2(aGrid.x, 1.0 - aGrid.y);

  vec2 p = (aGrid - 0.5) * uCardRect.zw * uScale;
  // Subtle cylindrical page-flex curvature along 16x16 subdivided mesh
  vec2 d = aGrid - 0.5;
  float z = -uBend * (d.x * d.x * 34.0 + d.y * d.y * 14.0) + uHover * 6.0;

  // Match CSS rotateX(rx) * rotateY(ry) in (+X right, +Y down, +Z out)
  float cy = cos(uTilt.y), sy = sin(uTilt.y);
  float cx = cos(uTilt.x), sx = sin(uTilt.x);

  float x1 = p.x * cy + z * sy;
  float z1 = -p.x * sy + z * cy;
  float y2 = p.y * cx - z1 * sx;
  float z2 = p.y * sx + z1 * cx;

  float wPersp = max(0.25, 1.0 - z2 / 920.0);
  vec2 center = uCardRect.xy + uCardRect.zw * 0.5;
  vec2 proj = center + vec2(x1, y2) / wPersp;

  vec2 ndc = vec2(
    (proj.x / max(1.0, uCanvasCss.x)) * 2.0 - 1.0,
    1.0 - (proj.y / max(1.0, uCanvasCss.y)) * 2.0
  );

  // Specular lighting cue from tilt + curvature
  vLight = clamp(0.5 + (d.x * sin(uTilt.y) + d.y * sin(uTilt.x)) * 2.4, 0.0, 1.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

export const MANGA_CARD_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vLocal;
in float vLight;
out vec4 fragColor;

uniform sampler2D uCardTex;
uniform vec2 uCardSize;
uniform vec2 uPointer;      // local [0..1] pointer inside card
uniform float uHover;
uniform float uAngularVel;  // spring angular speed -> chromatic ink-edge split
uniform float uFlash;       // 1-frame Monogatari vermilion click flash
uniform float uTime;
uniform float uIsDark;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;

float halftone45(vec2 px, float cell, float rad) {
  float c = 0.70710678, s = 0.70710678;
  vec2 rot = mat2(c, -s, s, c) * px;
  vec2 gv = fract(rot / cell) - 0.5;
  return 1.0 - smoothstep(rad - 0.09, rad + 0.09, length(gv));
}

void main() {
  vec2 texel = 1.0 / max(uCardSize, vec2(1.0));
  vec4 base = texture(uCardTex, vUv);
  if (base.a < 0.01) discard;

  vec3 col = base.rgb;

  // 1. Velocity-proportional Sobel chromatic ink-edge refraction (0.0 when settled!)
  float vel = clamp(uAngularVel, 0.0, 1.0);
  if (vel > 0.015) {
    vec2 shift = vec2(vel * 2.4, vel * 0.7) * texel;
    float lC = dot(col, vec3(0.299, 0.587, 0.114));
    float lR = dot(texture(uCardTex, clamp(vUv + vec2(texel.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float lU = dot(texture(uCardTex, clamp(vUv + vec2(0.0, texel.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float edge = smoothstep(0.08, 0.35, abs(lR - lC) + abs(lU - lC));
    float lPlus = dot(texture(uCardTex, clamp(vUv + shift, 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    float lMinus = dot(texture(uCardTex, clamp(vUv - shift, 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
    col = mix(col, uAmber, clamp(abs(lPlus - lC) * 2.0, 0.0, 1.0) * edge * vel * 0.55);
    col = mix(col, uVermilion, clamp(abs(lMinus - lC) * 2.0, 0.0, 1.0) * edge * vel * 0.55);
  }

  // 2. 45-degree Ben-Day halftone metallic-paper specular sweep across card on hover
  if (uHover > 0.01) {
    vec2 px = vLocal * uCardSize;
    float diag = (vLocal.x * 0.8 + vLocal.y * 0.6) - (uPointer.x * 0.75 + uPointer.y * 0.45);
    float band = exp(-diag * diag * 26.0);
    float dots = halftone45(px, 6.0, 0.16 + band * 0.24);
    vec3 sheenCol = mix(uAmber, vec3(1.0, 0.98, 0.92), uIsDark > 0.5 ? 0.25 : 0.45);
    col = mix(col, sheenCol, band * dots * uHover * 0.26);

    // 3. Radial manga speedlines (集中線) centered on pointer, masked cleanly to card perimeter gutter
    vec2 dp = vLocal - uPointer;
    float r = length(dp);
    float ang = atan(dp.y, dp.x);
    float spoke = pow(0.5 + 0.5 * sin(ang * 44.0 + sin(ang * 11.0 + uTime * 3.0) * 1.6), 9.0);
    float borderZone = smoothstep(0.32, 0.50, max(abs(vLocal.x - 0.5), abs(vLocal.y - 0.5)));
    float speedMask = spoke * borderZone * smoothstep(0.14, 0.42, r) * uHover;
    vec3 lineCol = mix(uInkColor, uVermilion, 0.65);
    col = mix(col, lineCol, speedMask * 0.42);
  }

  // 4. Click anticipation Monogatari vermilion ink-cut flash
  if (uFlash > 0.01) {
    col = mix(col, uVermilion, uFlash * 0.72);
  }

  fragColor = vec4(col, base.a);
}
`;

// ============================================================================
// SET-PIECE #3: 48x32 PHYSICAL MANGA PAGE-CURL & INK-DISSOLVE TRANSITION
// ============================================================================

export const PAGE_CURL_UNDER_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uNewPageTex;
uniform float uHasNewTex;
uniform float uProgress;
uniform float uDirection; // +1.0 forward (right->left), -1.0 back (left->right)
uniform vec3 uBgColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;

void main() {
  vec3 col = uHasNewTex > 0.5 ? texture(uNewPageTex, vUv).rgb : uBgColor;
  // Grounded cast drop shadow from the lifted curling paper onto the revealed incoming page
  vec2 dir = uDirection >= 0.0 ? vec2(0.9135, -0.4067) : vec2(-0.9135, -0.4067);
  float axis = mix(1.22, -0.58, uProgress);
  vec2 centered = vUv - vec2(0.5);
  float proj = dot(centered, dir) + 0.5;
  float dist = proj - axis;

  float shadowBand = smoothstep(-0.02, 0.05, dist) * (1.0 - smoothstep(0.05, 0.26, dist));
  float shadowMask = shadowBand * sin(clamp(uProgress, 0.0, 1.0) * 3.14159);
  col = mix(col, uInkColor * 0.25, shadowMask * 0.42);
  fragColor = vec4(col, 1.0);
}
`;

export const PAGE_CURL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aGrid; // [0..1, 0..1]

uniform float uProgress;
uniform float uDirection; // +1.0 right->left, -1.0 left->right
uniform float uAspect;

out vec2 vUv;
out float vBackface;
out float vShade;
out float vCreaseDist;

const float PI = 3.14159265;
const float RADIUS = 0.14;

void main() {
  vUv = aGrid;
  // theta = 24 deg (cos=0.9135, sin=0.4067)
  vec2 dir = uDirection >= 0.0 ? vec2(0.9135, -0.4067) : vec2(-0.9135, -0.4067);
  float axis = mix(1.22, -0.58, uProgress);

  vec2 centered = aGrid - vec2(0.5);
  float proj = dot(centered, dir) + 0.5;
  float dist = proj - axis;
  vCreaseDist = dist;

  vec2 pos = aGrid;
  float z = 0.0;
  vBackface = 0.0;
  vShade = 1.0;

  if (dist > 0.0) {
    float arc = dist / RADIUS;
    float along;
    if (arc < PI) {
      along = RADIUS * sin(arc);
      z = RADIUS * (1.0 - cos(arc));
      vBackface = smoothstep(1.42, 1.72, arc);
      vShade = 0.78 + 0.22 * abs(cos(arc));
    } else {
      along = -RADIUS * (arc - PI);
      z = 2.0 * RADIUS;
      vBackface = 1.0;
      vShade = 0.92;
    }
    pos = aGrid - dir * dist + dir * along;
  }

  // Subtle perspective depth lift for physical book feel
  float persp = 1.0 / (1.0 + z * 0.35);
  vec2 ndc = (pos * 2.0 - 1.0) * persp;
  gl_Position = vec4(ndc, -z * 0.5, 1.0);
}
`;

export const PAGE_CURL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in float vBackface;
in float vShade;
in float vCreaseDist;
out vec4 fragColor;

uniform sampler2D uOldPageTex;
uniform sampler2D uEmblemTex;
uniform float uHasOldTex;
uniform float uHasEmblem;
uniform float uProgress;
uniform vec2 uResolution;
uniform vec3 uPaperColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;
uniform vec3 uEmblemKey;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p *= 2.05;
    a *= 0.5;
  }
  return v;
}

void main() {
  // Trailing fBM halftone ink-dissolve along curl ridge as page peels away
  float n = fbm(vUv * 12.0 + vec2(uProgress * 2.5, 0.0));
  float dissolveEdge = smoothstep(0.28, 0.85, vCreaseDist) * smoothstep(0.15, 0.92, uProgress);
  float thresh = dissolveEdge * 1.15;
  if (n < thresh - 0.02) discard;

  vec3 frontCol = uHasOldTex > 0.5 ? texture(uOldPageTex, vUv).rgb : uPaperColor;

  // Backface: warm archival paper + 12% mirrored bleed-through + ex-libris Tokamak torus stamp
  vec2 mirrorUv = vec2(1.0 - vUv.x, vUv.y);
  vec3 bleed = uHasOldTex > 0.5 ? texture(uOldPageTex, mirrorUv).rgb : uPaperColor;
  vec3 backCol = mix(uPaperColor, bleed, 0.12);

  if (uHasEmblem > 0.5) {
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 eUv = (vUv - 0.5) * vec2(aspect, 1.0) * 2.6 + 0.5;
    if (eUv.x >= 0.0 && eUv.x <= 1.0 && eUv.y >= 0.0 && eUv.y <= 1.0) {
      vec3 emb = texture(uEmblemTex, eUv).rgb;
      float keyDist = length(emb - uEmblemKey);
      float embMask = smoothstep(0.05, 0.13, keyDist);
      backCol = mix(backCol, emb, embMask * 0.48);
    }
  }

  vec3 col = mix(frontCol, backCol, vBackface) * vShade;

  // Specular highlight right along the cylindrical curl crest
  float crest = exp(-pow((vCreaseDist - 0.22) * 9.0, 2.0));
  col += vec3(0.08, 0.07, 0.05) * crest;

  // Crisp vermilion/sumi manga ink-dissolve rim along dissolve seam
  float rim = smoothstep(thresh - 0.02, thresh + 0.07, n) * (1.0 - smoothstep(thresh + 0.07, thresh + 0.15, n));
  float inkRimMask = rim * step(0.05, thresh);
  col = mix(col, mix(uVermilion, uInkColor, step(0.5, fract(vUv.x * 40.0 + vUv.y * 40.0))), inkRimMask * 0.9);

  float fadeOut = 1.0 - smoothstep(0.88, 1.0, uProgress);
  fragColor = vec4(col, fadeOut);
}
`;

// Tier 2 Page-Transition Ink-Slash Wipe & Theme Ripple Iris Shader
export const INK_WIPE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uProgress;
uniform float uDirection; // +1 forward, -1 back
uniform float uVariant;   // 0.0 = diagonal manga ink slash, 1.0 = toroidal theme iris ripple
uniform vec2 uResolution;
uniform vec3 uBgColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;

float halftoneDot(vec2 px, float cell, float rad) {
  float c = 0.70710678, s = 0.70710678;
  vec2 rot = mat2(c, -s, s, c) * px;
  vec2 gv = fract(rot / cell) - 0.5;
  return 1.0 - smoothstep(rad - 0.08, rad + 0.08, length(gv));
}

void main() {
  vec2 px = vUv * uResolution;
  float t = clamp(uProgress, 0.0, 1.0);

  if (uVariant > 0.5) {
    // Toroidal theme iris ripple
    float aspect = uResolution.x / max(1.0, uResolution.y);
    vec2 p = (vUv - vec2(0.82, 0.92)) * vec2(aspect, 1.0);
    float r = length(p);
    float maxR = length(vec2(aspect, 1.0)) * 1.15;
    float waveR = t * maxR;
    float ring = exp(-pow((r - waveR) * 14.0, 2.0));
    float innerBand = smoothstep(waveR - 0.14, waveR - 0.02, r) * (1.0 - smoothstep(waveR - 0.02, waveR + 0.04, r));
    float ht = halftoneDot(px, 7.0, 0.32);
    vec3 col = mix(uInkColor, mix(uVermilion, uAmber, ring), clamp(ring * 1.4, 0.0, 1.0));
    float alpha = (ring * 0.85 + innerBand * ht * 0.55) * (1.0 - smoothstep(0.82, 1.0, t));
    fragColor = vec4(col, alpha);
    return;
  }

  // Diagonal Monogatari/Trigger manga ink-slash wipe (sweeps in 0..0.5, unveils 0.5..1.0)
  float diag = uDirection >= 0.0
    ? (vUv.x * 0.85 + (1.0 - vUv.y) * 0.35)
    : ((1.0 - vUv.x) * 0.85 + (1.0 - vUv.y) * 0.35);

  float frontEdge = t * 2.4;
  float backEdge = max(0.0, (t - 0.42) * 2.4);
  float inSlab = smoothstep(backEdge - 0.04, backEdge + 0.02, diag)
               * (1.0 - smoothstep(frontEdge - 0.04, frontEdge + 0.02, diag));

  float edgeLead = exp(-pow((diag - frontEdge) * 22.0, 2.0));
  float edgeTrail = exp(-pow((diag - backEdge) * 22.0, 2.0));
  float ht = halftoneDot(px, 6.0, 0.28);

  vec3 col = mix(uInkColor, uBgColor, ht * 0.14);
  col = mix(col, uVermilion, clamp(edgeLead * 1.2, 0.0, 1.0));
  col = mix(col, uAmber, clamp(edgeTrail * 0.9, 0.0, 1.0));
  float alpha = clamp(inSlab + (edgeLead + edgeTrail) * 0.6, 0.0, 1.0);
  fragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SET-PIECE #4: ARTICLE CHAPTER MASTHEAD (Monogatari/EVA Title-Card Reveal)
// ============================================================================

export const MASTHEAD_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDomTex;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform float uIntro;     // 0.0 -> 1.0 over 900ms entrance
uniform float uTime;
uniform float uIsDark;
uniform vec3 uBgColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;

void main() {
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));

  // Stepped 12fps anime sakuga quantization during chromatic registration snap (0.42 -> 0.88)
  float snapPhase = clamp((uIntro - 0.42) / 0.46, 0.0, 1.0);
  float snapStep = floor(snapPhase * 3.0) / 3.0;
  float snapAmp = (1.0 - snapStep) * step(0.01, uIntro) * (1.0 - step(0.96, uIntro));

  // Horizontal Venetian vermilion/sumi ink-slit reveal (0.0 -> 0.52)
  float slitReveal = clamp(uIntro / 0.52, 0.0, 1.0);
  float bands = 8.0;
  float bandPhase = fract(vUv.y * bands);
  float bandIdx = floor(vUv.y * bands);
  float stagger = clamp((slitReveal * 1.35) - (bandIdx / bands) * 0.35, 0.0, 1.0);
  float slitMask = step(1.0 - stagger, 1.0 - abs(bandPhase - 0.5) * 2.0 + 0.001);

  vec2 jitterUv = vUv;
  if (snapAmp > 0.01) {
    float dir = mod(bandIdx, 2.0) > 0.5 ? 1.0 : -1.0;
    jitterUv.x += dir * snapAmp * 6.0 * texel.x;
  }

  vec4 dom = texture(uDomTex, clamp(jitterUv, 0.0, 1.0));
  vec3 col = dom.rgb;
  float alpha = dom.a;

  // 3-step sakuga chromatic registration snap (strictly 0.0 once settled at uIntro >= 0.96!)
  if (snapAmp > 0.01) {
    vec2 shift = vec2(snapAmp * 5.0 * texel.x, 0.0);
    vec4 domR = texture(uDomTex, clamp(jitterUv + shift, 0.0, 1.0));
    vec4 domB = texture(uDomTex, clamp(jitterUv - shift, 0.0, 1.0));
    float regEdge = abs(domR.a - domB.a);
    col = mix(col, uVermilion, regEdge * 0.65);
    col = mix(col, uAmber, abs(dom.a - domR.a) * 0.45);
    alpha = max(alpha, max(domR.a, domB.a) * 0.7);
  }

  // Vermilion/sumi ink-slit flash edge during reveal
  if (uIntro < 0.60) {
    float slitRim = (1.0 - slitMask) * step(0.02, stagger) * (1.0 - smoothstep(0.45, 0.60, uIntro));
    vec3 slashCol = mod(bandIdx, 2.0) > 0.5 ? uVermilion : uInkColor;
    col = mix(col, slashCol, slitRim * 0.85);
    alpha = mix(alpha * slitMask, max(alpha, 0.85), slitRim);
  }

  // Idle cel-refraction ribbon STRICTLY across top rule / issue serial stamp (top 18% of masthead)
  if (uIntro >= 0.95) {
    float topBand = smoothstep(0.76, 0.86, vUv.y);
    float sweepX = fract(uTime * 0.14 + uMouse.x * 0.35);
    float ribbon = exp(-pow((vUv.x - sweepX) * 14.0, 2.0)) * topBand;
    float sheen = ribbon * (0.28 + 0.25 * (1.0 - abs(vUv.x - uMouse.x)));
    col = mix(col, mix(uAmber, uVermilion, 0.45), sheen * dom.a * 0.55);
  }

  fragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SET-PIECE #5: MAKI-9000 VN STAGE + LIVE ROTATING TOKAMAK TORUS REACTOR
// ============================================================================

export const VN_STAGE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDomTex;
uniform sampler2D uBustTex;
uniform float uHasDom;
uniform float uHasBust;
uniform vec2 uResolution;
uniform vec2 uBustSize;
uniform vec2 uMouse;
uniform float uTime;
uniform float uPhase;         // accumulated torus spin angle driven by scroll velocity
uniform float uScrollVel;     // normalized scroll speed [0..1]
uniform float uProgress;      // reading progress [0..1]
uniform float uCollapsed;     // 1.0 when minimized to 48px circular reactor badge
uniform float uLineJitter;    // brief kinetic speech-frame jitter on new VN line [0..1]
uniform float uIsDark;
uniform vec3 uBgColor;
uniform vec3 uSurfaceColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;
uniform vec3 uBustKey;        // exact sampled #F1EAD5 -> vec3(0.945, 0.918, 0.835)

// Compact raymarched / analytic 3D Tokamak magnetic-confinement torus with helical plasma field lines
vec4 renderTokamakTorus(vec2 uv, float phase, float energy) {
  vec2 p = uv * 2.0 - 1.0;
  float r2d = length(p);
  if (r2d > 1.02) return vec4(0.0);

  // Rotate camera slightly tilted to reveal iconic isometric torus silhouette
  float ca = cos(phase), sa = sin(phase);
  float ct = cos(0.58), st = sin(0.58);

  vec3 ro = vec3(0.0, 0.0, 2.55);
  vec3 rd = normalize(vec3(p, -1.85));

  float t = 0.0;
  float minD = 10.0;
  bool hit = false;
  vec3 hitPos = vec3(0.0);

  for (int i = 0; i < 24; i++) {
    vec3 q = ro + rd * t;
    // Tilt X then spin Y
    vec3 q1 = vec3(q.x, q.y * ct - q.z * st, q.y * st + q.z * ct);
    vec3 q2 = vec3(q1.x * ca + q1.z * sa, q1.y, -q1.x * sa + q1.z * ca);
    vec2 tor = vec2(length(q2.xz) - 0.62, q2.y);
    float d = length(tor) - 0.24;
    minD = min(minD, d);
    if (d < 0.006) {
      hit = true;
      hitPos = q2;
      break;
    }
    t += d * 0.85;
    if (t > 4.5) break;
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // Outer precision compass ring
  float ring = 1.0 - smoothstep(0.015, 0.045, abs(r2d - 0.90));
  col = mix(col, uInkColor, ring * 0.55);
  alpha = max(alpha, ring * 0.65);

  if (hit) {
    float theta = atan(hitPos.z, hitPos.x);
    float phi = atan(hitPos.y, length(hitPos.xz) - 0.62);
    // Helical magnetic confinement field lines (q-factor = 3.0)
    float helix = abs(sin(phi * 3.0 + theta * 5.0 - phase * 2.5));
    float fieldLine = smoothstep(0.72, 0.94, helix);
    float coreRib = smoothstep(0.84, 0.98, abs(cos(theta * 8.0)));
    vec3 plasma = mix(uAmber, uVermilion, 0.35 + 0.45 * sin(theta * 2.0 + phase));
    vec3 shell = mix(uSurfaceColor, uInkColor, uIsDark > 0.5 ? 0.32 : 0.78);
    col = mix(shell, plasma, clamp(fieldLine * (0.65 + energy * 0.35) + coreRib * 0.28, 0.0, 1.0));
    // Crisp cel rim highlight
    float rim = smoothstep(0.16, 0.24, abs(hitPos.y));
    col = mix(col, uAmber, rim * (0.3 + energy * 0.4));
    alpha = 0.96;
  } else if (minD < 0.14) {
    float glow = (1.0 - smoothstep(0.0, 0.14, minD)) * (0.35 + energy * 0.55);
    col = mix(uAmber, uVermilion, 0.35);
    alpha = max(alpha, glow);
  }
  return vec4(col, alpha);
}

void main() {
  vec4 outCol = vec4(0.0);

  if (uCollapsed > 0.5) {
    // Minimized circular Tokamak reactor badge
    vec2 cUv = vUv;
    float d = length(cUv - 0.5);
    if (d > 0.49) discard;
    vec3 bg = mix(uSurfaceColor, uBgColor, 0.35);
    float border = smoothstep(0.42, 0.46, d);
    vec4 tor = renderTokamakTorus(cUv, uPhase, uScrollVel);
    vec3 col = mix(bg, tor.rgb, tor.a);
    // Reading progress arc around badge perimeter
    float ang = fract((atan(cUv.y - 0.5, cUv.x - 0.5) / 6.2831853) + 0.25);
    float arc = smoothstep(0.39, 0.43, d) * (1.0 - smoothstep(0.46, 0.49, d)) * step(ang, uProgress);
    col = mix(col, uInkColor, border * 0.85);
    col = mix(col, uVermilion, arc);
    fragColor = vec4(col, 1.0);
    return;
  }

  // Expanded VN Stage: Maki-9000 silhouette + Tokamak Reactor inside left 27% portrait pane (82/312px) + Live DOM bubble
  vec3 panelBg = uSurfaceColor;
  vec2 px = vUv * uResolution;
  float htMask = 1.0 - smoothstep(0.24, 0.28, vUv.x);
  vec2 gv = fract((mat2(0.707, -0.707, 0.707, 0.707) * px) / 5.0) - 0.5;
  float ht = (1.0 - smoothstep(0.18, 0.26, length(gv))) * htMask;
  panelBg = mix(panelBg, uInkColor, ht * (uIsDark > 0.5 ? 0.14 : 0.09));
  outCol = vec4(panelBg, 0.99);

  // Rotating 3D Tokamak torus reactor glowing inside the portrait pane behind Maki-9000
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 torUv = (vUv - vec2(0.135, 0.72)) * vec2(aspect * 1.9, 1.9) + 0.5;
  if (torUv.x >= 0.0 && torUv.x <= 1.0 && torUv.y >= 0.0 && torUv.y <= 1.0) {
    vec4 tor = renderTokamakTorus(torUv, uPhase, uScrollVel);
    outCol.rgb = mix(outCol.rgb, tor.rgb, tor.a * (uHasBust > 0.5 ? 0.52 : 0.90));
  }

  // Maki-9000 character bust using border flood-fill alpha from gl-utils.js (100% solid face & white lab coat!)
  if (uHasBust > 0.5) {
    float breath = sin(uTime * 2.1) * 0.008;
    vec2 par = (uMouse - 0.5) * vec2(0.014, -0.008);
    // Fit 3:4 bust cleanly inside left 26.5% portrait column (82px of 312px)
    vec2 boxUv = vec2(vUv.x / 0.265, (vUv.y + breath) / 0.98) + par;
    if (boxUv.x >= 0.0 && boxUv.x <= 1.0 && boxUv.y >= 0.0 && boxUv.y <= 1.0) {
      vec4 bustSample = texture(uBustTex, boxUv);
      vec3 bust = bustSample.rgb;
      float silhouette = bustSample.a
                       * smoothstep(0.0, 0.025, boxUv.x) * smoothstep(1.0, 0.975, boxUv.x)
                       * smoothstep(0.0, 0.02, boxUv.y);
      // Clean alpha-silhouette cel rim glow matching Paper / Reactor theme
      vec2 stepUv = vec2(2.0) / max(uBustSize, vec2(1.0));
      float aR = texture(uBustTex, clamp(boxUv + vec2(stepUv.x, 0.0), 0.0, 1.0)).a;
      float aU = texture(uBustTex, clamp(boxUv + vec2(0.0, stepUv.y), 0.0, 1.0)).a;
      float rim = clamp(abs(bustSample.a - aR) + abs(bustSample.a - aU), 0.0, 1.0) * silhouette;
      vec3 litBust = uIsDark > 0.5 ? bust * 0.91 : bust;
      vec3 rimCol = uIsDark > 0.5 ? uAmber : uVermilion;
      vec3 styledBust = mix(litBust, rimCol, rim * (uIsDark > 0.5 ? 0.42 : 0.20));
      outCol.rgb = mix(outCol.rgb, styledBust, silhouette);
    }
  }

  // Composite live [drawable] HTML dialogue bubble & controls on top with subtle new-line kinetic jitter
  if (uHasDom > 0.5) {
    vec2 jUv = vUv + vec2(sin(uTime * 52.0) * uLineJitter * 0.006, 0.0);
    vec4 dom = texture(uDomTex, clamp(jUv, 0.0, 1.0));
    outCol.rgb = mix(outCol.rgb, dom.rgb, dom.a);
    outCol.a = max(outCol.a, dom.a);
  }

  fragColor = outCol;
}
`;

// ============================================================================
// SET-PIECE #6: FULL-PAGE OVERDRIVE SHADER LENS (Viewport-Sliced Article DOM)
// ============================================================================

export const OVERDRIVE_LENS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSliceTex;
uniform vec2 uResolution;
uniform vec2 uSliceFill;     // fraction of viewport covered by slice (<= 1.0 near bottom of article)
uniform vec2 uPointerPx;     // cursor position in backing px relative to canvas top-left (flipped to GL y-up)
uniform float uLoupeRadius;  // 190px * dpr
uniform float uScrollVel;    // normalized scroll speed [0..1]
uniform float uTime;
uniform float uIsDark;
uniform vec3 uBgColor;
uniform vec3 uSurfaceColor;
uniform vec3 uInkColor;
uniform vec3 uVermilion;
uniform vec3 uAmber;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float halftone45(vec2 px, float cell, float rad) {
  float c = 0.70710678, s = 0.70710678;
  vec2 rot = mat2(c, -s, s, c) * px;
  vec2 gv = fract(rot / cell) - 0.5;
  return 1.0 - smoothstep(rad - 0.09, rad + 0.09, length(gv));
}

// Chrome 158 texElementSubImage2D uploads straight RGBA; composite cleanly onto sheet surface color
vec3 sampleSheet(vec2 tc) {
  vec4 s = texture(uSliceTex, clamp(tc, 0.0, 1.0));
  return mix(uSurfaceColor, s.rgb, s.a);
}

void main() {
  // Handle bottom-of-article slice cleanly when remaining height < viewport
  float sampleV = 1.0 - (1.0 - vUv.y) / max(0.001, uSliceFill.y);
  if (sampleV < 0.0 || sampleV > 1.0 || vUv.x > uSliceFill.x) {
    fragColor = vec4(uSurfaceColor, 1.0);
    return;
  }
  vec2 uv = vec2(vUv.x / max(0.001, uSliceFill.x), sampleV);
  vec2 px = vUv * uResolution;
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));

  vec2 toCursor = px - uPointerPx;
  float dist = length(toCursor);
  float normDist = dist / max(1.0, uLoupeRadius);

  // Inside Toroidal Clarity Loupe (R=190px): ultra-crisp 1:1 readable text!
  // Along toroidal boundary (normDist ~ 0.88..1.08): optical plasma-amber & vermilion rim dispersion
  float ringBand = exp(-pow((normDist - 1.0) * 11.0, 2.0));
  float outerZone = smoothstep(0.92, 1.25, normDist);

  vec2 radialDir = dist > 0.5 ? (toCursor / dist) : vec2(1.0, 0.0);
  // Subtle optical refraction ONLY along the toroidal ring rim — zero blur inside the reading loupe!
  vec2 dispUv = radialDir * ringBand * 2.6 * texel;
  vec3 col = sampleSheet(uv);

  if (ringBand > 0.02) {
    float rCh = sampleSheet(uv + dispUv).r;
    float bCh = sampleSheet(uv - dispUv).b;
    col = mix(col, vec3(rCh, col.g, bCh), ringBand * 0.65);
    // Crisp toroidal reticle glow (amber + vermilion split)
    float hairline = exp(-pow((normDist - 1.0) * 38.0, 2.0));
    float angle = atan(toCursor.y, toCursor.x);
    float ticks = smoothstep(0.86, 0.97, abs(cos(angle * 12.0 + uTime * 0.8)));
    vec3 rimTint = mix(uAmber, uVermilion, 0.5 + 0.5 * sin(angle * 2.0 - uTime * 2.0));
    col = mix(col, rimTint, hairline * (0.45 + ticks * 0.35));
  }

  // Outside the loupe: Sobel sumi-ink edge highlight + peripheral Risograph Ben-Day halftone + scroll-velocity speedlines
  if (outerZone > 0.01) {
    float lC = dot(col, vec3(0.299, 0.587, 0.114));
    float lR = dot(sampleSheet(uv + vec2(texel.x, 0.0)), vec3(0.299, 0.587, 0.114));
    float lL = dot(sampleSheet(uv - vec2(texel.x, 0.0)), vec3(0.299, 0.587, 0.114));
    float lT = dot(sampleSheet(uv + vec2(0.0, texel.y)), vec3(0.299, 0.587, 0.114));
    float lB = dot(sampleSheet(uv - vec2(0.0, texel.y)), vec3(0.299, 0.587, 0.114));
    float sobel = clamp(abs(lR - lL) + abs(lT - lB), 0.0, 1.0);

    // Subtle Sobel ink-edge highlight around headings, tables & code frames
    vec3 inkHighlight = mix(uInkColor, uVermilion, 0.32);
    col = mix(col, inkHighlight, smoothstep(0.18, 0.55, sobel) * outerZone * 0.24);

    // Peripheral Risograph paper grain & gentle Ben-Day halftone modulation (strictly capped so text stays readable)
    float edgePeriph = smoothstep(0.22, 0.50, abs(vUv.x - 0.5)) * outerZone;
    float ht = halftone45(px, 6.5, 0.22);
    col = mix(col, mix(col, uInkColor, 0.16), ht * edgePeriph * 0.28);

    // Vertical manga speedlines bursting along side margins proportional to scroll velocity
    if (uScrollVel > 0.03) {
      float sideMask = smoothstep(0.30, 0.50, abs(vUv.x - 0.5));
      float streak = pow(0.5 + 0.5 * sin(px.x * 0.24 + hash21(vec2(floor(px.x * 0.12), 1.0)) * 6.28), 10.0);
      float dash = smoothstep(0.2, 0.85, sin(px.y * 0.025 + uTime * 18.0));
      vec3 lineCol = mix(uInkColor, uAmber, 0.45);
      col = mix(col, lineCol, streak * dash * sideMask * uScrollVel * 0.55);
    }
  }

  // Ultra-subtle Risograph archival paper grain
  float grain = (hash21(floor(px * 0.5) + fract(uTime * 0.03)) - 0.5) * 0.016;
  col += grain;

  fragColor = vec4(col, 1.0);
}
`;
