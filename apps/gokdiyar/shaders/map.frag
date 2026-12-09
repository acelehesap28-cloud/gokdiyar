#version 460 core
// Gökdiyar camp map mist (plan 1E Task 4, art bible §3). Drawn over the painted
// map: soft billowing mist over every tile the player has not reached, thinning
// into wisps at the edge of the revealed ground, slow light-motes inside it, and
// the camp city's live weather over the whole map. Output is premultiplied.
// Every motion is slow (one billow width in ~10-20 s); nothing jumps.
#include <flutter/runtime_effect.glsl>
precision highp float;

// Uniform order is the Dart setFloat / setImageSampler order (map_screen.dart).
uniform vec2 uSize;      // 0-1 target pixels (square, the whole map)
uniform float uTime;     // 2 seconds
uniform float uFog;      // 3 weather weights 0..1
uniform float uRain;     // 4
uniform float uNight;    // 5 clear night
uniform sampler2D uMask; // sampler 0: revealed tiles white, softened

out vec4 fragColor;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s / 0.9375;
}

void main() {
  vec2 uv = FlutterFragCoord().xy / uSize;
  float t = uTime;
  float rev = texture(uMask, uv).r;
  float cover = 1.0 - smoothstep(0.06, 0.94, rev);

  // Two layers of billows, warped by a slower field so they roll, not slide.
  vec2 p = uv * 5.5;
  vec2 w = vec2(fbm2(p * 0.55 + vec2(t * 0.021, -t * 0.013)), fbm2(p * 0.55 + vec2(-t * 0.017, t * 0.019) + 5.2));
  float a1 = fbm2(p + w * 1.7 + vec2(t * 0.060, t * 0.018));
  float a2 = fbm2(p * 1.9 - w * 1.2 + vec2(-t * 0.041, t * 0.047) + 9.7);
  float dens = 0.58 * a1 + 0.42 * a2;

  // Near the revealed ground the mist frays into strands; deep inside it is thick.
  float alpha = cover * smoothstep(0.30, 0.70, dens + cover * 0.42);
  alpha = clamp(alpha * (0.82 + 0.22 * dens), 0.0, 0.95);

  // Light from the upper left on the billows.
  float a1l = fbm2(p + w * 1.7 + vec2(t * 0.060, t * 0.018) + vec2(-0.06, -0.06));
  float shade = clamp((a1 - a1l) * 5.0 + 0.55, 0.0, 1.0);
  vec3 mist = mix(vec3(0.58, 0.57, 0.71), vec3(0.95, 0.94, 0.99), clamp(shade * 0.6 + dens * 0.45, 0.0, 1.0));

  // Light-motes drifting slowly inside the mist.
  vec2 mp = uv * 26.0 + vec2(t * 0.035, -t * 0.022);
  vec2 cell = floor(mp);
  float mh = hash12(cell);
  vec2 jit = vec2(hash12(cell + 1.7), hash12(cell + 4.3)) - 0.5;
  float md = length(fract(mp) - 0.5 - jit * 0.6);
  float mote = step(0.90, mh) * smoothstep(0.12, 0.0, md) * (0.5 + 0.5 * sin(t * (0.5 + mh) + mh * 50.0));
  float moteA = mote * cover * 0.55 * (1.0 - alpha * 0.5);
  vec3 col = mist * alpha + vec3(1.0, 0.93, 0.78) * moteA;
  float a = clamp(alpha + moteA * 0.6, 0.0, 1.0);

  // Fog: a thin veil over the revealed land as well.
  float veil = uFog * 0.20 * (0.55 + 0.45 * a2) * (1.0 - a);
  col += vec3(0.86, 0.85, 0.93) * veil;
  a += veil;

  // Rain: fine slanting streaks falling slowly across the whole map.
  vec2 rp = vec2((uv.x + uv.y * 0.22) * 140.0, uv.y * 7.0 - t * 1.1);
  vec2 rc = floor(rp);
  float rh = hash12(rc);
  float streak = step(0.86, rh) * smoothstep(0.5, 0.0, abs(fract(rp.x) - 0.5) * 3.0) * smoothstep(0.0, 0.35, fract(rp.y)) * (1.0 - fract(rp.y));
  float rainA = uRain * streak * 0.20 * (1.0 - a);
  col += vec3(0.80, 0.84, 0.92) * rainA;
  a += rainA;
  float rainDim = uRain * 0.12 * (1.0 - a);
  col += vec3(0.20, 0.23, 0.30) * rainDim;
  a += rainDim;

  // Clear night: a blue dusk wash and a few twinkles over the open land.
  float nightA = uNight * 0.30 * (1.0 - a);
  col += vec3(0.04, 0.06, 0.16) * nightA;
  a += nightA;
  vec2 sp = uv * 70.0;
  float sh = hash12(floor(sp));
  float tw = step(0.985, sh) * smoothstep(0.25, 0.0, length(fract(sp) - 0.5)) * (0.5 + 0.5 * sin(t * (0.8 + sh * 2.0) + sh * 90.0));
  float twA = tw * uNight * (1.0 - cover) * 0.5 * (1.0 - a);
  col += vec3(0.95, 0.95, 1.0) * twA;
  a += twA;

  a = clamp(a, 0.0, 1.0);
  fragColor = vec4(min(col, vec3(a)), a);
}
