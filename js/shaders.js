// SCRYER shaders: GLSL ES 3.00, one fullscreen triangle per pass.

export const VS = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Shared by generators and the media pass.
const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform vec2 uRes;
uniform float uTime, uScale, uBass, uMid, uHigh, uLevel;
uniform sampler2D uAudio;   // row 0: spectrum, row 1: waveform
float fft(float x)  { return texture(uAudio, vec2(clamp(x, 0.0, 1.0), 0.25)).r; }
float wave(float x) { return texture(uAudio, vec2(x, 0.75)).r * 2.0 - 1.0; }
vec3 pal(float t)   { return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }
vec2 P()            { vec2 p = uv * 2.0 - 1.0; p.x *= uRes.x / uRes.y; return p; }
float hash(vec2 p)  { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return v;
}
`;

const GENS = {
  rings: `
void main() {
  vec2 p = P() / uScale;
  float r = length(p), a = atan(p.y, p.x);
  float f = fft(r * 0.12);
  float w = sin(r * 18.0 - uTime * 3.0 + sin(a * 3.0 + uTime) * uMid * 2.0);
  float m = smoothstep(0.0, 0.15, w - 0.6 + f * 1.2);
  o = vec4(pal(r * 0.4 - uTime * 0.1 + uBass * 0.3) * m * (0.4 + f * 1.4), 1.0);
}`,
  spectrum: `
void main() {
  vec2 p = P() / uScale;
  float r = length(p);
  float a = atan(p.y, p.x) / 6.28318 + 0.5;
  float m = abs(fract(a + uTime * 0.05) * 2.0 - 1.0);
  float bins = 64.0, id = floor(m * bins) / bins;
  float f = fft(pow(id, 1.6) * 0.55);
  float gap = step(0.18, fract(m * bins));
  float r0 = 0.25 + uBass * 0.1, r1 = r0 + f * 0.9;
  float bar = step(r0, r) * step(r, r1) * gap;
  float ring = smoothstep(0.012, 0.0, abs(r - r0 + 0.03));
  o = vec4(pal(id * 0.8 + uTime * 0.05) * bar + vec3(ring * (0.2 + uLevel)), 1.0);
}`,
  blob: `
void main() {
  vec2 p = P() / uScale * 1.5;
  float t = uTime * 0.3;
  vec2 q = vec2(fbm(p + t), fbm(p - t + 4.0));
  float n = fbm(p + q * (1.5 + uBass * 2.0) + t);
  float th = 0.48 - uBass * 0.15;
  float m = smoothstep(th, th + 0.04, n);
  o = vec4(mix(pal(n + t * 0.2) * 0.12, pal(n * 2.0 + 0.3 + uMid * 0.5), m), 1.0);
}`,
  grid: `
void main() {
  vec2 p = P() / uScale;
  float z = 1.0 / (abs(p.y) + 0.15);
  vec2 g = vec2(p.x * z, z + uTime * 2.0);
  g.x += sin(g.y * 0.5 + uTime) * uMid * 0.6;
  vec2 l = abs(fract(g) - 0.5);
  float line = smoothstep(0.06 + uHigh * 0.08, 0.0, min(l.x, l.y));
  float fade = smoothstep(0.0, 0.6, abs(p.y));
  o = vec4(pal(g.y * 0.05 + uBass * 0.3) * line * fade * (0.5 + uLevel), 1.0);
}`,
  goo: `
void main() {
  vec2 p = P() / uScale;
  float t = uTime * 0.25;
  vec2 q = vec2(fbm(p * 1.2 + t), fbm(p * 1.2 - t + 3.1));
  vec2 r = vec2(fbm(p + q * (2.0 + uBass * 3.0) + 1.7), fbm(p + q * 2.0 - 2.3 + t));
  float n = fbm(p + r * 1.6);
  float k = n * (5.0 + uMid * 4.0) + t * 2.0;
  vec3 c = pal(k);
  c = smoothstep(0.15, 0.85, c);              // push toward primaries
  o = vec4(c * (0.7 + uLevel * 0.6), 1.0);
}`,
  // Mirrored shapes that shrink toward the centre, leaving stepped rainbow outlines.
  diamonds: `
void main() {
  vec2 p = P() / uScale;
  p.x = abs(p.x);
  float rowq = floor(p.y * 14.0) / 14.0;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float k = float(i) / 7.0;
    float s = fract(k - uTime * 0.15);
    float size = s * 1.6;
    vec2 q = p;
    q.x += abs(rowq) * (1.0 - s) * (0.3 + uBass * 0.5);
    float d = q.x + abs(q.y - 0.1 * size) - size;
    float edge = smoothstep(0.05 + uLevel * 0.04, 0.0, abs(d));
    vec3 c = smoothstep(0.1, 0.9, pal(k + uTime * 0.05 + uMid * 0.3));
    col = max(col, c * edge * smoothstep(0.0, 0.15, s));
  }
  float core = smoothstep(0.02, 0.0, p.x + abs(p.y) - 0.25 - uBass * 0.15);
  col = mix(col, mix(vec3(1.0, 0.35, 0.85), vec3(1.0, 0.75, 0.95), p.y * 1.5 + 0.5), core);
  o = vec4(col, 1.0);
}`,
  // Thin chevron lines; red, green and blue each run a little late.
  neon: `
void main() {
  vec2 p = P() / uScale;
  vec2 q = vec2(abs(p.x), p.y);
  vec3 col = vec3(0.0);
  for (int ch = 0; ch < 3; ch++) {
    float t = uTime * 0.6 + float(ch) * (0.15 + uMid * 0.25);
    float v = q.x * (1.2 + 0.3 * sin(t * 0.3)) - q.y;
    float x = q.x * 1.2 + q.y;
    float a = abs(fract(v * 1.5 - t) - 0.5);
    float b = abs(fract(x * 1.2 + t * 0.7) - 0.5);
    float w = 0.012 + uBass * 0.025;
    float line = smoothstep(w, 0.0, a) + smoothstep(w, 0.0, b) * 0.6 + smoothstep(w * 3.0, 0.0, a) * 0.1;
    col += line * vec3(ch == 0, ch == 1, ch == 2);
  }
  o = vec4(col * (0.8 + uLevel), 1.0);
}`,
  // 1-bit noise: sparse specks when quiet, dense static when loud. Scale stretches it into dashes.
  static: `
void main() {
  vec2 px = uv * uRes;
  float stretch = 1.0 + uScale * 6.0;
  vec2 cell = floor(px / vec2(stretch, 2.0));
  float n = hash(cell + floor(uTime * 12.0) * 17.31);
  float flow = fbm(vec2(uv.x * 3.0, uv.y * 24.0) + vec2(uTime * 0.4, 0.0));
  float th = mix(0.9, 0.35, clamp(0.25 + uBass * 0.6 + uLevel * 0.3, 0.0, 1.0));
  o = vec4(vec3(step(th, n * 0.55 + flow * 0.6)), 1.0);
}`,
  scope: `
void main() {
  vec2 p = P();
  float acc = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float w = wave(fract(uv.x + k * 0.013)) * (0.6 + k * 0.1) * uScale;
    float y = w * 0.8 + (k - 1.0) * 0.15 * uHigh;
    acc += smoothstep(0.02 + uLevel * 0.02, 0.0, abs(p.y - y)) * (1.0 - k * 0.25);
  }
  o = vec4(pal(uv.x * 0.5 + uTime * 0.1) * acc, 1.0);
}`,
};

export const GEN_NAMES = Object.keys(GENS);
export const genFS = (name) => HEAD + GENS[name];

// A video, camera or image, fitted to cover the frame.
export const MEDIA_FS = HEAD + `
uniform sampler2D uTex;
uniform float uAspect;
void main() {
  vec2 q = uv;
  float ta = uRes.x / uRes.y;
  if (uAspect > ta) q.x = (q.x - 0.5) * ta / uAspect + 0.5;
  else              q.y = (q.y - 0.5) * uAspect / ta + 0.5;
  q = (q - 0.5) / uScale + 0.5;
  vec4 s = texture(uTex, q);
  o = vec4(s.rgb * s.a, 1.0);
}`;

// The loop: last frame, transformed and faded, plus the A/B mix injected on top.
export const FEEDBACK_FS = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uPrev, uA, uB;
uniform vec2 uRes;
uniform float uTime, uXfade, uFeedback, uZoom, uRot, uDrift, uHue, uWarp, uInject, uKey, uSmear, uBands, uTear, uSplit, uSteps;
uniform int uBlend;
vec3 hue(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
void main() {
  float asp = uRes.x / uRes.y;
  vec2 c = uv - 0.5;
  c.x *= asp;
  // steps: rows further from the middle zoom harder, so trails come out as stairs
  c *= 1.0 - uZoom * 0.04 * (1.0 + floor(abs(c.y) * 10.0) * uSteps * 0.5);
  float a = uRot * 0.04;
  c = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
  c += uDrift * 0.006 * vec2(cos(uTime * 0.31), sin(uTime * 0.43));
  c += uWarp * 0.012 * vec2(sin(c.y * 9.0 + uTime * 1.1), cos(c.x * 9.0 - uTime * 0.9));
  c.x /= asp;
  vec2 q = c + 0.5;
  // tear: horizontal slices slide sideways
  float row = floor(q.y * 24.0);
  float th = fract(sin(row * 91.7 + floor(uTime * 6.0) * 13.3) * 4375.85);
  q.x += uTear * 0.03 * step(0.8, th) * (th - 0.9) * 10.0;
  // smear: flow along the brightness slope of the last frame
  vec2 px = 3.0 / uRes;
  float lx = dot(texture(uPrev, q + vec2(px.x, 0)).rgb - texture(uPrev, q - vec2(px.x, 0)).rgb, vec3(0.333));
  float ly = dot(texture(uPrev, q + vec2(0, px.y)).rgb - texture(uPrev, q - vec2(0, px.y)).rgb, vec3(0.333));
  q += vec2(-ly, lx) * uSmear * 0.02;
  // split: red runs ahead, blue lags behind
  vec2 so = (q - 0.5) * uSplit * 0.012;
  vec3 fb = vec3(texture(uPrev, q + so).r, texture(uPrev, q).g, texture(uPrev, q - so).b);
  fb = hue(fb, uHue * 0.15);
  // bands: brightness re-drawn as palette contours
  float lum = dot(fb, vec3(0.299, 0.587, 0.114));
  vec3 band = smoothstep(0.15, 0.85, 0.5 + 0.5 * cos(6.28318 * (lum * 3.0 + uTime * 0.05 + vec3(0.0, 0.33, 0.67))));
  fb = mix(fb, band * max(lum * 1.4, 0.0), uBands * 0.25);
  fb *= 1.0 - pow(10.0, -2.3 * uFeedback);

  vec3 src = mix(texture(uA, uv).rgb, texture(uB, uv).rgb, uXfade);
  float l = max(src.r, max(src.g, src.b));   // brightest channel, so pure red/blue lines key in too
  float m = uInject * (uKey < 0.001 ? 1.0 : smoothstep(uKey, uKey + 0.08, l));
  vec3 r;
  if (uBlend == 0)      r = mix(fb, src, m);
  else if (uBlend == 1) r = fb + src * m;
  else if (uBlend == 2) r = max(fb, src * m);
  else                  r = abs(fb - src * m);
  o = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

// To the screen: lost-sync damage, then optional mirror / kaleidoscope fold.
export const PRESENT_FS = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform int uMirror;
uniform float uTime, uDesync;
float h1(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float d = uDesync;
  float line = floor(uv.y * 240.0);
  float fr = floor(uTime * 30.0);
  vec2 p = uv;
  if (d > 0.001) {
    p.x += (h1(line * 1.7 + fr * 13.1) - 0.5) * d * d * 0.05 + sin(uv.y * 40.0 + uTime * 7.0) * d * 0.006;
    p.x += step(1.0 - d * 0.08, h1(floor(uv.y * 20.0) + fr * 3.3)) * (h1(fr) - 0.5) * 0.3;
    if (d > 0.5) p.y = fract(p.y + uTime * (d - 0.5) * 0.8);
  }
  if (uMirror == 1) p.x = p.x > 0.5 ? 1.0 - p.x : p.x;
  else if (uMirror == 2) p = vec2(p.x > 0.5 ? 1.0 - p.x : p.x, p.y > 0.5 ? 1.0 - p.y : p.y);
  else if (uMirror >= 3) {
    float asp = uRes.x / uRes.y;
    float n = uMirror == 3 ? 6.0 : 8.0, seg = 6.28318 / n;
    vec2 c = (p - 0.5) * vec2(asp, 1.0);
    float r = length(c), a = mod(atan(c.y, c.x), seg);
    a = abs(a - seg * 0.5);
    p = r * vec2(cos(a), sin(a)) / vec2(asp, 1.0) + 0.5;
  }
  vec3 col = texture(uTex, p).rgb;
  if (d > 0.001) {
    col.r = mix(col.r, texture(uTex, p + vec2(d * 0.006, 0.0)).r, 0.7);    // chroma bleed
    col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), d * 0.75);  // colour drains out
    col += (h2(uv * uRes + fr) - 0.5) * d * 0.3;                          // snow
    col = mix(col, vec3(0.9), step(1.0 - d * 0.04, h1(line * 3.1 + fr * 7.7)) * 0.8); // dropouts
    if (d > 0.5) col *= smoothstep(0.0, 0.03, p.y);                       // rolling bar
  }
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
