// Gökdiyar style v4 — "Canlı Tablo": AI-painted key art for four times of day
// plus rain, brought to life in real time: hour crossfade, floating medusae,
// shimmering lake, drifting mist, flickering fire with sparks, twinkling stars,
// dusk light rays, live rain and fog. WebGL1 / GLSL ES 1.00.
// Image coordinates: u right, v up (textures uploaded with FLIP_Y), 768x1344 art.
precision highp float;

uniform sampler2D uDawn, uDay, uDusk, uNight, uWet;
uniform vec2 uResolution;
uniform float uTime, uHour, uFog, uRain;

const float IMG_ASPECT = 0.5714;   // 768 / 1344
const float CROP = 0.025;          // trim the bottom strip of the art

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec2 px2uv(vec2 p) { return vec2(p.x / 768.0, 1.0 - p.y / 1344.0); }   // art pixels → uv

// Medusa bobbing: displacement field around each creature (bell + tentacles below).
vec2 medusaWarp(vec2 uv, vec2 c, float r, float ph, float t, out float core) {
  vec2 d = uv - c;
  d.x /= IMG_ASPECT;                                   // isotropic in art space
  float below = clamp(-d.y / (r * 3.5), 0.0, 1.0);
  vec2 e = vec2(d.x / r, (d.y + r * 1.2) / (r * 2.6));
  float fall = exp(-dot(e, e) * 1.4);
  core = exp(-dot(d / r, d / r) * 1.6);
  float bob = sin(t * 0.55 + ph) * 0.006;
  float sway = sin(t * 1.3 + ph * 2.0 - d.y * 40.0) * 0.0035 * below;
  return vec2(sin(t * 0.37 + ph) * 0.002 + sway, bob) * fall;
}

vec3 sampleAll(vec2 uv, float a, float b, float c, float d, float wetW, float n) {
  vec2 tuv = vec2(uv.x, CROP + uv.y * (1.0 - CROP));
  vec3 col = texture2D(uNight, tuv).rgb;
  col = mix(col, texture2D(uDawn, tuv).rgb, a);
  col = mix(col, texture2D(uDay, tuv).rgb, b);
  col = mix(col, texture2D(uDusk, tuv).rgb, c);
  col = mix(col, texture2D(uNight, tuv).rgb, d);
  if (wetW > 0.001) col = mix(col, texture2D(uWet, tuv).rgb * mix(vec3(1.0), vec3(0.30, 0.36, 0.52), n), wetW);
  return col;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 suv = px / uResolution;
  float t = uTime;
  float A = uResolution.x / uResolution.y;
  float IA = IMG_ASPECT / (1.0 - CROP);

  // Cover-fit + slow Ken Burns drift.
  vec2 uv = suv;
  if (A < IA) uv.x = 0.5 + (uv.x - 0.5) * A / IA; else uv.y = 0.5 + (uv.y - 0.5) * IA / A;
  float z = 1.035 + 0.012 * sin(t * 0.045);
  uv = 0.5 + (uv - 0.5) / z + vec2(sin(t * 0.031), cos(t * 0.023)) * 0.005;

  // Time-of-day weights (night → dawn → day → dusk → night).
  float h = uHour;
  float a = smoothstep(5.0, 6.75, h);
  float b = smoothstep(6.75, 9.5, h);
  float c = smoothstep(15.0, 17.0, h);
  float d = smoothstep(17.6, 19.4, h);
  float nightW = clamp((1.0 - a) + d, 0.0, 1.0);
  float dawnW = a * (1.0 - b);
  float duskW = c * (1.0 - d);
  float dayW = b * (1.0 - c);
  float wetW = uRain * 0.92;

  // --- displacement field ---
  vec2 disp = vec2(0.0);
  float glowCore = 0.0;
  float cr;
  disp += medusaWarp(uv, px2uv(vec2(165.0, 150.0)), 0.085, 0.0, t, cr); glowCore += cr;
  disp += medusaWarp(uv, px2uv(vec2(427.0, 42.0)), 0.068, 1.7, t, cr); glowCore += cr;
  disp += medusaWarp(uv, px2uv(vec2(512.0, 205.0)), 0.055, 3.1, t, cr); glowCore += cr;
  disp += medusaWarp(uv, px2uv(vec2(100.0, 258.0)), 0.055, 4.4, t, cr); glowCore += cr;
  disp += medusaWarp(uv, px2uv(vec2(285.0, 333.0)), 0.040, 5.6, t, cr); glowCore += cr;

  // Lake region (art y 775..1065), minus the tent and the big pine on the right.
  float lake = smoothstep(0.205, 0.235, uv.y) * (1.0 - smoothstep(0.405, 0.425, uv.y)) * (1.0 - smoothstep(0.84, 0.87, uv.x));
  float tw0 = 0.25 * clamp((0.345 - uv.y) / 0.185, 0.0, 1.0);
  float tent = (1.0 - smoothstep(tw0, tw0 + 0.025, abs(uv.x - 0.338))) * (1.0 - smoothstep(0.34, 0.355, uv.y));
  lake *= 1.0 - tent;
  float rip = noise2(vec2(uv.x * 38.0, uv.y * 320.0 - t * 0.9)) - 0.5;
  float rip2 = noise2(vec2(uv.x * 90.0 + t * 0.3, uv.y * 700.0 - t * 1.6)) - 0.5;
  disp += vec2(rip * 0.0030 + rip2 * 0.0012, rip2 * 0.0006) * lake * (1.0 + 1.5 * uRain);

  vec3 col = sampleAll(uv + disp, a, b, c, d, wetW, nightW);

  // Water glints follow the light in the reflection.
  float gl = pow(noise2(vec2(uv.x * 220.0 + t * 0.4, uv.y * 900.0 - t * 2.2)), 26.0);
  col += col * gl * lake * 1.6 * smoothstep(0.3, 0.75, luma(col));

  // Medusae breathe light at night and dawn.
  float pulse = 0.5 + 0.5 * sin(t * 1.9);
  col *= 1.0 + clamp(glowCore, 0.0, 1.0) * pulse * (0.30 * nightW + 0.12 * dawnW);

  // Mist drifting along the far shore and over the lake.
  float mn = fbm2(vec2(uv.x * 3.0 + t * 0.012, uv.y * 18.0 - t * 0.004));
  float band = exp(-pow((uv.y - 0.425) / 0.045, 2.0)) + 0.5 * exp(-pow((uv.y - 0.33) / 0.06, 2.0)) * lake;
  float mistAmt = band * smoothstep(0.35, 0.8, mn) * (0.10 + 0.30 * dawnW + 0.12 * nightW + 0.55 * uFog + 0.2 * uRain);
  vec3 mistCol = mix(vec3(luma(col)) + 0.12, vec3(0.75, 0.80, 0.88) * (0.25 + 0.75 * (1.0 - nightW)), 0.6);
  col = mix(col, mistCol, clamp(mistAmt, 0.0, 0.85));

  // Campfire flicker, tent breathing light, sparks.
  vec2 fire = px2uv(vec2(530.0, 1100.0));
  vec2 fd = (uv - fire) * vec2(1.0 / IMG_ASPECT, 1.0);
  float fl = 0.75 + 0.25 * sin(t * 11.0) * sin(t * 7.3 + 1.3) + 0.08 * sin(t * 23.0);
  float fdist = length(fd);
  col *= 1.0 + 0.35 * (fl - 0.75) * exp(-fdist * 22.0) * 4.0;
  col += vec3(1.0, 0.45, 0.15) * exp(-fdist * 9.0) * (fl - 0.6) * (0.10 + 0.35 * nightW) * (1.0 - 0.3 * dayW);
  vec2 door = px2uv(vec2(360.0, 1060.0));
  float dd = length((uv - door) * vec2(1.0 / IMG_ASPECT, 1.0));
  col *= 1.0 + 0.10 * sin(t * 5.0 + sin(t * 3.1)) * exp(-dd * 12.0) * (1.0 - dayW);
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float life = fract(t * 0.30 + hash12(vec2(fi, 3.1)));
    vec2 sp = fire + vec2((hash12(vec2(fi, 1.0)) - 0.5) * 0.03 + sin(t * 1.7 + fi) * 0.012 * life, 0.010 + life * 0.22);
    float sd = length((uv - sp) * vec2(1.0 / IMG_ASPECT, 1.0));
    col += vec3(1.0, 0.55, 0.2) * exp(-sd * 520.0) * (1.0 - life) * 1.6 * (0.3 + 0.7 * (1.0 - dayW));
  }

  // Twinkling stars in the dark sky.
  vec2 sg = uv * vec2(140.0, 245.0);
  float sh = hash12(floor(sg));
  float star = step(0.985, sh) * (1.0 - smoothstep(0.0, 0.3, length(fract(sg) - 0.5)));
  float tw = 0.5 + 0.5 * sin(t * (1.5 + sh * 5.0) + sh * 60.0);
  col += vec3(0.9, 0.95, 1.0) * star * tw * 0.7 * nightW * smoothstep(0.55, 0.7, uv.y) * (1.0 - smoothstep(0.12, 0.3, luma(col))) * (1.0 - uRain);

  // Dusk light rays from behind the peaks.
  vec2 sun = px2uv(vec2(480.0, 470.0));
  vec2 sd2 = uv - sun;
  float ang = atan(sd2.x, -sd2.y);
  float rays = smoothstep(0.55, 1.0, noise2(vec2(ang * 9.0, t * 0.08))) * smoothstep(0.0, 0.05, -sd2.y) * exp(-length(sd2) * 2.2);
  col += vec3(1.0, 0.75, 0.45) * rays * 0.22 * duskW * (1.0 - uRain);

  // Live rain and fog on top of the painted weather.
  vec2 rq = vec2(suv.x * A * 70.0 + suv.y * 12.0, suv.y * 9.0 + t * 15.0);
  float rh = hash12(floor(rq)), rf = fract(rq.y + rh * 3.0);
  float streak = step(0.92, rh) * smoothstep(0.0, 0.2, rf) * (1.0 - smoothstep(0.2, 0.85, rf)) * (1.0 - smoothstep(0.06, 0.45, abs(fract(rq.x) - 0.5)));
  col = mix(col, vec3(0.78, 0.82, 0.88) * (0.35 + 0.65 * (1.0 - nightW)), streak * uRain * 0.28);
  col = mix(col, vec3(0.72, 0.75, 0.80) * (0.18 + 0.82 * (1.0 - nightW)), uFog * 0.38 * (0.5 + 0.5 * smoothstep(0.15, 0.6, suv.y)));

  // Grade: tame the midday saturation, vignette, fine grain.
  col = mix(vec3(luma(col)), col, 1.0 - 0.10 * dayW);
  col *= 1.0 - 0.22 * pow(length(suv - 0.5) * 1.25, 2.4);
  col += (hash12(px + fract(t * 7.3) * 113.0) - 0.5) * 0.018;
  gl_FragColor = vec4(col, 1.0);
}
