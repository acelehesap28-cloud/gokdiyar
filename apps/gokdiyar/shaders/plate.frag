#version 460 core
// Gökdiyar living species plate (plan 1D Task 11, art bible §7).
// Inputs: the approved painting and its mask (made without AI at build time:
// R = in-focus subject, G = glow). Every motion is slow and bounded; nothing is
// hand-placed. uTime frozen and uReveal = 1 give the still plate.
#include <flutter/runtime_effect.glsl>
precision highp float;

// Uniform order is the Dart setFloat / setImageSampler order (living_plate.dart).
uniform vec2 uSize;      // floats 0-1: target size in pixels
uniform float uTime;     // 2: seconds
uniform float uReveal;   // 3: 0 = all fog, 1 = developed
uniform float uPx;       // 4: target pixels per logical pixel
uniform sampler2D uPlate; // sampler 0
uniform sampler2D uMask;  // sampler 1

out vec4 fragColor;

const float TAU = 6.2831853;
const vec3 FOG = vec3(0.663, 0.655, 0.776); // Fog Silver #A9A7C6

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}

void main() {
  vec2 uv = FlutterFragCoord().xy / uSize;
  vec4 m = texture(uMask, uv);
  float bg = 1.0 - smoothstep(0.30, 0.50, m.r); // 1 where the background is (mask.R < 0.4)

  // Parallax: only the background drifts, at most 3 px, on a 9 s sine.
  // The plate is shown at 98.5 % so the drift never reveals an edge.
  float ph = uTime * TAU / 9.0;
  vec2 drift = vec2(sin(ph), 0.5 * sin(ph + 1.3)) * (3.0 * uPx) / uSize;
  vec2 st = 0.5 + (uv - 0.5) * 0.985;
  vec3 c = texture(uPlate, st + drift * bg).rgb;

  // Glow: the bright parts breathe on a 5 s cycle.
  c += 0.08 * m.g * (0.5 + 0.5 * sin(uTime * TAU / 5.0));

  // Light-dust: 12 soft points drifting slowly, in the out-of-focus background only.
  float aspect = uSize.x / uSize.y;
  float dust = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    vec2 seed = vec2(hash11(fi * 7.13 + 1.0), hash11(fi * 3.71 + 5.0));
    vec2 p = fract(seed + vec2(0.004, -0.007) * uTime * (0.5 + seed.y)
                   + 0.015 * vec2(sin(uTime * 0.21 + fi), cos(uTime * 0.17 + fi * 1.7)));
    vec2 d = (uv - p) * vec2(aspect, 1.0);
    float r = 0.008 + 0.010 * seed.x;
    float twinkle = 0.55 + 0.45 * sin(uTime * (0.4 + 0.5 * seed.x) + fi * 2.1);
    dust += exp(-dot(d, d) / (r * r)) * twinkle;
  }
  c += vec3(1.0, 0.95, 0.86) * dust * 0.20 * bg;

  // Breathing vignette (7 s).
  float centre = smoothstep(0.85, 0.25, length((uv - 0.5) * vec2(1.0, 0.9)));
  float breath = 0.16 + 0.04 * sin(uTime * TAU / 7.0);
  c *= mix(1.0 - breath, 1.0, centre);

  // Reveal: the plate develops out of Fog Silver through soft noise; no flash.
  float n = fbm2(uv * 3.5 + vec2(0.0, uTime * 0.03));
  float k = clamp(uReveal * 1.6 - 0.3 + (n - 0.5) * 0.6, 0.0, 1.0);
  c = mix(FOG, c, smoothstep(0.0, 1.0, k));

  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
