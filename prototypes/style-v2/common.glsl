// Gökdiyar style v2 — shared helpers (prepended to every scene shader).
// Uniforms every scene gets:
//   uResolution vec2  canvas px      uTime float  seconds (animation)
//   uHour float  local hour 0..24    uFog, uRain float 0..1 (real weather)
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uHour;
uniform float uFog;
uniform float uRain;

const float PI = 3.14159265;

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise1(float x) { float i = floor(x), f = fract(x); return mix(hash11(i), hash11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm1(float x) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise1(x); x = x * 2.07 + 3.1; a *= 0.5; } return s; }
float fbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float ridge1(float x) {
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 5; i++) { float n = 1.0 - abs(2.0 * noise1(x) - 1.0); s += a * n * n; x = x * 2.1 + 1.3; a *= 0.48; }
  return s;
}

// --- Time of day (stylised for Türkiye in winter–spring) ---
float sunElev() { return sin((uHour - 6.5) / 11.0 * PI); }          // >0 day
float dayAmt() { return smoothstep(-0.10, 0.35, sunElev()); }
float goldAmt() { float e = sunElev(); return exp(-pow(e * 3.0, 2.0)) * smoothstep(-0.45, -0.05, e) * 0.9 + exp(-pow((e - 0.12) * 3.5, 2.0)) * 0.25; }
float nightAmt() { return 1.0 - smoothstep(-0.30, 0.02, sunElev()); }
// Sun and moon positions in [0,1]^2 screen space (x across, y up). Horizon at HORIZON.
const float HORIZON = 0.42;
vec2 sunPos() { float t = clamp((uHour - 6.5) / 11.0, -0.2, 1.2); return vec2(mix(0.16, 0.84, t), HORIZON + 0.36 * sunElev()); }
vec2 moonPos() { float t = mod(uHour - 17.5 + 24.0, 24.0) / 13.0; return vec2(mix(0.82, 0.18, t), HORIZON + 0.40 * sin(clamp(t, 0.0, 1.0) * PI) - 0.04); }

// --- Sky medusa (gök medüzü): signed distance in creature-local units ---
float medusaSD(vec2 q, float t) {
  float pulse = 1.0 + 0.07 * sin(t * 1.9);
  q.x /= pulse; q.y *= pulse;
  float bell = length(vec2(q.x, max(q.y, 0.0) * 1.12)) - 1.0;
  bell = max(bell, -q.y - 0.22 + 0.07 * sin(q.x * 13.0 + t * 3.0));
  float d = bell;
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    float yy = -q.y;
    float x0 = -0.66 + 0.33 * fk;
    float wave = sin(yy * 3.6 - t * 2.4 + fk * 1.7) * 0.13 * yy;
    float tent = abs(q.x - x0 - wave) - 0.055 * (1.0 - yy / 3.4);
    tent = max(tent, max(0.05 - yy, yy - (2.6 + 0.5 * sin(fk * 2.3))));
    d = min(d, tent);
  }
  return d;
}

// Rain streaks, slanted, aspect-corrected p.
float rainStreaks(vec2 p, float t) {
  vec2 q = vec2(p.x * 70.0 + p.y * 14.0, p.y * 9.0 + t * 14.0);
  vec2 id = floor(q);
  float h = hash12(id);
  float on = step(0.93, h);
  float f = fract(q.y + h * 3.0);
  return on * smoothstep(0.0, 0.25, f) * (1.0 - smoothstep(0.25, 0.9, f)) * (1.0 - smoothstep(0.08, 0.5, abs(fract(q.x) - 0.5)));
}

float film(vec2 px, float t) { return hash12(px + fract(t * 7.3) * 113.0) - 0.5; }
