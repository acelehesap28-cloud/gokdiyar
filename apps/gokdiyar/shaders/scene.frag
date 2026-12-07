#version 460 core
// Gökdiyar scene shader (Flutter runtime effect). Port of prototypes/style-v4/living2.frag.glsl.
// Gökdiyar style v5 — layered living painting.
// Layers (all 768x1344, FLIP_Y, aligned): clean plate (no medusae) and original
// (with medusae) for the two active times of day + the rainy pair, and one packed
// mask: R medusae, G sky, B lake, A depth (white = near).
// Motion: depth parallax camera, drifting/morphing clouds, aurora shimmer,
// free-swimming medusae with pulsing bells and waving tentacles, spores they shed,
// flowing lake with glints, dancing flames, rising smoke, swaying pine, birds,
// fireflies, sparks, live rain and fog. WebGL1 / GLSL ES 1.00.
#include <flutter/runtime_effect.glsl>
precision highp float;

// Uniform order is the Dart setFloat/setImageSampler order (see scene_painter.dart).
uniform vec2 uResolution;   // floats 0-1
uniform vec2 uCam;          // floats 2-3, parallax camera offset (-1..1)
uniform float uTime;        // 4
uniform float uMixAB;       // 5
uniform float uFog;         // 6
uniform float uRain;        // 7
uniform vec4 uTOD;          // 8-11: night, dawn, day, dusk weights
uniform sampler2D uCleanA;  // sampler 0
uniform sampler2D uOrigA;   // 1
uniform sampler2D uCleanB;  // 2
uniform sampler2D uOrigB;   // 3
uniform sampler2D uCleanW;  // 4
uniform sampler2D uOrigW;   // 5
uniform sampler2D uMask;    // 6 packed: R medusae, G sky, B lake, A depth

out vec4 fragColor;

const float IMG_ASPECT = 0.5714;   // 768 / 1344
const float CROP = 0.025;

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec2 P(float x, float y) { return vec2(x / 768.0, 1.0 - y / 1344.0); }
vec2 tc(vec2 uv) { return vec2(uv.x, 1.0 - (CROP + uv.y * (1.0 - CROP))); }
vec2 iso(vec2 d) { return vec2(d.x * IMG_ASPECT, d.y); }           // u distance → v units (768/1344)

vec3 plate(vec2 uv) {
  vec2 t = tc(uv);
  vec3 c = mix(texture(uCleanA, t).rgb, texture(uCleanB, t).rgb, uMixAB);
  if (uRain > 0.001) c = mix(c, texture(uCleanW, t).rgb * mix(vec3(1.0), vec3(0.30, 0.36, 0.52), uTOD.x), uRain * 0.92);
  return c;
}
vec3 orig(vec2 uv) {
  vec2 t = tc(uv);
  vec3 c = mix(texture(uOrigA, t).rgb, texture(uOrigB, t).rgb, uMixAB);
  if (uRain > 0.001) c = mix(c, texture(uOrigW, t).rgb * mix(vec3(1.0), vec3(0.30, 0.36, 0.52), uTOD.x), uRain * 0.92);
  return c;
}
vec4 msk(vec2 uv) { return texture(uMask, tc(uv)); }

// One medusa: returns colour/alpha to lay over the plate, plus glow.
vec4 medusa(vec2 uv, vec2 c, float r, float ph, float t, out float glow) {
  vec2 o = vec2(sin(t * 0.071 + ph) * 0.030 + sin(t * 0.23 + ph * 2.0) * 0.006,
                sin(t * 0.053 + ph * 1.3) * 0.016 + sin(t * 0.61 + ph) * 0.006);
  float s = 1.0 + 0.055 * sin(t * 1.55 + ph);                       // bell contraction
  vec2 d = uv - (c + o);
  glow = exp(-length(iso(d) / r) * 1.4);
  // Outside the bell + tentacle box nothing is drawn: skip the texture reads.
  if (abs(d.x) * IMG_ASPECT > 1.7 * r || d.y > 1.6 * r || d.y < -4.2 * r) return vec4(0.0);
  float below = clamp(-d.y / (r * 3.2), 0.0, 1.0);
  vec2 q = d;
  q.x /= mix(s, 1.0, below);
  q.y *= mix(1.0 / s, 1.0, below);
  q.x += sin(t * 2.1 + d.y * 60.0 + ph) * 0.0045 * below * (0.5 + below);
  q.y += sin(t * 1.55 + ph - 0.8) * 0.006 * below;
  vec2 sp = c + q;
  vec2 dd = iso(sp - c);
  float region = (1.0 - smoothstep(1.15, 1.45, abs(dd.x) / r)) * (1.0 - smoothstep(0.0, 0.25 * r, sp.y - c.y - 1.1 * r)) * (1.0 - smoothstep(3.3 * r, 3.8 * r, c.y - sp.y));
  if (region <= 0.0) return vec4(0.0);
  float a = msk(sp).r * region;
  return vec4(orig(sp), a);
}

void main() {
  vec2 px = vec2(FlutterFragCoord().x, uResolution.y - FlutterFragCoord().y);
  vec2 suv = px / uResolution;
  float t = uTime;
  float A = uResolution.x / uResolution.y;
  float IA = IMG_ASPECT / (1.0 - CROP);
  float night = uTOD.x, dawn = uTOD.y, day = uTOD.z, dusk = uTOD.w;

  vec2 uv = suv;
  if (A < IA) uv.x = 0.5 + (uv.x - 0.5) * A / IA; else uv.y = 0.5 + (uv.y - 0.5) * IA / A;
  uv = 0.5 + (uv - 0.5) / 1.06;                                    // margin for parallax

  // Depth parallax: near layers move against the camera, far ones barely.
  vec2 uvp = uv;
  for (int i = 0; i < 3; i++) { float dep = msk(uvp).a; uvp = uv + uCam * vec2(0.020, 0.010) * (dep - 0.25); }
  vec4 m = msk(uvp);
  float sky = smoothstep(0.4, 0.7, m.g), lake = smoothstep(0.4, 0.7, m.b), depth = m.a;

  // ---- displacement field on the plate ----
  vec2 disp = vec2(0.0);
  // clouds: slow drift (two-phase loop) + morphing warp; calmer at night
  float ph = fract(t * 0.012);
  float wph = abs(1.0 - 2.0 * ph);
  vec2 drift = vec2(0.035, 0.0) * (0.4 + 0.6 * smoothstep(0.42, 1.0, uv.y));
  vec2 warp = (vec2(fbm2(uv * 3.0 + t * 0.020), fbm2(uv * 3.0 + 9.0 - t * 0.017)) - 0.5) * 0.012;
  // aurora shimmer: vertical curtains ripple
  float aur = night * (1.0 - uRain);
  warp.y += sin(uv.x * 40.0 + t * 0.9 + sin(uv.x * 9.0 - t * 0.4) * 2.0) * 0.003 * aur * smoothstep(0.55, 0.8, uv.y);
  // lake: flowing ripples, stronger in rain
  float r1 = 0.0, r2 = 0.0;
  if (lake > 0.001) {
    r1 = noise2(vec2(uv.x * 40.0, uv.y * 340.0 - t * 1.1)) - 0.5;
    r2 = noise2(vec2(uv.x * 110.0 + t * 0.35, uv.y * 800.0 - t * 2.0)) - 0.5;
  }
  vec2 lakeD = vec2(r1 * 0.0035 + r2 * 0.0014, r2 * 0.0008) * (1.0 + 1.8 * uRain);
  // pine sway (right edge, near), stronger toward the top
  float pine = smoothstep(0.83, 0.88, uvp.x) * smoothstep(0.75, 0.9, depth);
  float sway = (sin(t * 0.8 + uvp.y * 2.5) * 0.0035 + sin(t * 2.3 + uvp.y * 9.0) * 0.0009) * smoothstep(0.1, 1.0, uvp.y);
  // flames: upward licking warp
  vec2 fire = P(527.0, 1102.0);
  vec2 fd = iso(uvp - fire);
  float flameBox = exp(-pow(fd.x / 0.05, 2.0)) * smoothstep(-0.02, 0.0, fd.y) * (1.0 - smoothstep(0.03, 0.09, fd.y));
  vec2 flameD = flameBox < 0.001 ? vec2(0.0) : vec2((noise2(vec2(fd.x * 60.0, fd.y * 25.0 - t * 7.0)) - 0.5) * 0.006, -abs(noise2(vec2(fd.x * 30.0 + 3.0, fd.y * 18.0 - t * 9.0)) - 0.3) * 0.010) * flameBox;

  vec2 suvA = uvp + warp * sky - drift * ph * sky;
  vec2 suvB = uvp + warp * sky - drift * fract(ph + 0.5) * sky;
  vec2 base = uvp + lakeD * lake + vec2(sway * pine, 0.0) + flameD;
  float flowK = sky * (1.0 - 0.85 * night);
  vec3 col;
  if (flowK > 0.01) {
    vec3 ca = plate(mix(base, suvA, flowK)), cb = plate(mix(base, suvB, flowK));
    col = mix(ca, cb, 1.0 - wph);
  } else {
    col = plate(base + warp * sky);
  }

  // Lake glints and a soft light that slides over the water.
  float gl = lake > 0.001 ? pow(noise2(vec2(uv.x * 230.0 + t * 0.5, uv.y * 950.0 - t * 2.4)), 24.0) : 0.0;
  col += col * gl * lake * 1.8 * smoothstep(0.3, 0.75, luma(col));
  col *= 1.0 + 0.05 * lake * sin(uv.x * 12.0 - t * 0.5 + uv.y * 80.0);

  // ---- medusae (free-swimming sprites over the clean sky) ----
  float tg = 0.0, gg;
  vec4 j;
  j = medusa(uvp, P(163.0, 150.0), 0.046, 0.0, t, gg); col = mix(col, j.rgb, j.a); tg += gg;
  j = medusa(uvp, P(427.0, 40.0), 0.039, 1.9, t, gg); col = mix(col, j.rgb, j.a); tg += gg;
  j = medusa(uvp, P(511.0, 205.0), 0.027, 3.3, t, gg); col = mix(col, j.rgb, j.a); tg += gg;
  j = medusa(uvp, P(100.0, 255.0), 0.030, 4.6, t, gg); col = mix(col, j.rgb, j.a); tg += gg;
  j = medusa(uvp, P(283.0, 333.0), 0.018, 5.8, t, gg); col = mix(col, j.rgb, j.a); tg += gg;
  float pulse = 0.5 + 0.5 * sin(t * 1.55);
  vec3 jellyTint = mix(vec3(0.75, 0.9, 1.0), vec3(0.45, 0.85, 1.0), night);
  col += jellyTint * clamp(tg, 0.0, 1.5) * (0.035 + 0.10 * night + 0.05 * dawn) * (0.6 + 0.4 * pulse) * (1.0 - 0.6 * uRain);
  // spores drifting down from the medusae (magic dust)
  if (uvp.y > 0.50 && uvp.x > 0.10 && uvp.x < 0.78 && uRain < 0.999) for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float life = fract(t * 0.045 + hash11(fi * 3.7));
    vec2 src = mix(P(163.0, 230.0), P(427.0, 120.0), hash11(fi * 1.3));
    src = mix(src, P(511.0, 260.0), step(0.66, hash11(fi * 2.1)));
    vec2 sp = src + vec2(sin(t * 0.5 + fi * 2.0) * 0.03, -life * 0.30);
    float sd = length(iso(uvp - sp));
    vec3 sc = mod(fi, 2.0) < 1.0 ? vec3(0.5, 0.95, 1.0) : vec3(0.85, 0.6, 1.0);
    col += sc * exp(-sd * 900.0) * sin(life * 3.14159) * (0.25 + 0.9 * night + 0.3 * dawn) * (1.0 - uRain);
  }

  // ---- fire, smoke, tent ----
  float fl = 0.75 + 0.25 * sin(t * 11.0) * sin(t * 7.3 + 1.3) + 0.08 * sin(t * 23.0);
  float fdist = length(fd);
  col *= 1.0 + 0.6 * (fl - 0.75) * exp(-fdist * 22.0) * 3.0;
  col += vec3(1.0, 0.45, 0.15) * exp(-fdist * 8.0) * (fl - 0.55) * (0.08 + 0.32 * night + 0.12 * dusk) * (1.0 - 0.5 * day);
  // rising smoke column (always faint, clearer by day and dawn)
  vec2 sm = fd - vec2(sin(fd.y * 9.0 - t * 0.7) * 0.015 * fd.y * 6.0, 0.03);
  float smoke = (abs(fd.x) > 0.12 || fd.y < -0.01 || fd.y > 0.42) ? 0.0 : fbm2(vec2(sm.x * 24.0, sm.y * 7.0 - t * 0.55)) * exp(-pow(sm.x / (0.012 + sm.y * 0.25), 2.0)) * smoothstep(0.0, 0.04, sm.y) * (1.0 - smoothstep(0.12, 0.38, sm.y));
  col = mix(col, vec3(0.82, 0.84, 0.88) * (0.35 + 0.65 * (1.0 - night)), smoke * (0.18 + 0.25 * day + 0.25 * dawn + 0.1 * uRain));
  if (abs(fd.x) < 0.06 && fd.y > -0.01 && fd.y < 0.28) for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float life = fract(t * 0.32 + hash11(fi * 5.3));
    vec2 sp = fire + vec2((hash11(fi) - 0.5) * 0.03 + sin(t * 1.7 + fi) * 0.014 * life, 0.012 + life * 0.24);
    float sd = length(iso(uvp - sp));
    col += vec3(1.0, 0.55, 0.2) * exp(-sd * 650.0) * (1.0 - life) * 1.8 * (0.3 + 0.7 * (1.0 - day));
  }
  vec2 door = P(360.0, 1060.0);
  col *= 1.0 + 0.12 * sin(t * 5.0 + sin(t * 3.1)) * exp(-length(iso(uvp - door)) * 12.0) * (1.0 - day);

  // ---- living particles ----
  // fireflies over the shore at dusk and night
  if (uvp.y < 0.37 && night + dusk > 0.001 && uRain < 0.999) for (int i = 0; i < 16; i++) {
    float fi = float(i);
    vec2 fp = vec2(0.05 + 0.75 * hash11(fi * 1.7) + 0.03 * sin(t * 0.23 + fi), 0.10 + 0.22 * hash11(fi * 4.1) + 0.02 * sin(t * 0.41 + fi * 3.0));
    float tw = pow(0.5 + 0.5 * sin(t * 1.7 + fi * 7.0), 3.0);
    col += vec3(0.75, 1.0, 0.45) * exp(-length(iso(uvp - fp)) * 700.0) * tw * (night + 0.6 * dusk) * (1.0 - uRain);
  }
  // birds crossing by day and at dawn
  if (day + dawn > 0.001 && uvp.y > 0.52 && uvp.y < 0.70) for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float x = fract(t * 0.018 + hash11(fi * 9.1)) * 1.3 - 0.15;
    vec2 bc = vec2(x, 0.55 + 0.12 * hash11(fi * 3.3) + 0.01 * sin(t * 0.6 + fi));
    vec2 q = iso(uvp - bc) * 260.0;
    float flap = sin(t * 7.0 + fi * 2.0);
    float bird = abs(q.y - abs(q.x) * (0.45 + 0.35 * flap)) - 0.45;
    bird = max(bird, abs(q.x) - 2.8);
    col = mix(col, vec3(0.12, 0.12, 0.15), (1.0 - smoothstep(0.0, 0.6, bird)) * (day + dawn * 0.7) * (1.0 - uRain) * 0.85);
  }

  // Twinkling stars in the dark sky (on top of the painted ones).
  vec2 sg = uvp * vec2(140.0, 245.0);
  float sh = hash12(floor(sg));
  float star = step(0.986, sh) * (1.0 - smoothstep(0.0, 0.3, length(fract(sg) - 0.5)));
  col += vec3(0.9, 0.95, 1.0) * star * (0.5 + 0.5 * sin(t * (1.5 + sh * 5.0) + sh * 60.0)) * 0.6 * night * sky * (1.0 - smoothstep(0.12, 0.3, luma(col))) * (1.0 - uRain);

  // Dusk light rays from behind the peaks.
  vec2 sd2 = uvp - P(480.0, 470.0);
  float ang = atan(sd2.x, -sd2.y);
  float rays = dusk < 0.001 ? 0.0 : smoothstep(0.55, 1.0, noise2(vec2(ang * 9.0, t * 0.08))) * smoothstep(0.0, 0.05, -sd2.y) * exp(-length(sd2) * 2.2);
  col += vec3(1.0, 0.75, 0.45) * rays * 0.22 * dusk * (1.0 - uRain);

  // Mist rolling along the far shore and over the water.
  float band = exp(-pow((uvp.y - 0.425) / 0.045, 2.0)) + 0.5 * exp(-pow((uvp.y - 0.33) / 0.06, 2.0)) * lake;
  float mn = band > 0.002 ? fbm2(vec2(uv.x * 3.0 + t * 0.018, uv.y * 18.0 - t * 0.005)) : 0.0;
  float mistAmt = band * smoothstep(0.35, 0.8, mn) * (0.08 + 0.30 * dawn + 0.12 * night + 0.55 * uFog + 0.2 * uRain);
  col = mix(col, mix(vec3(luma(col)) + 0.12, vec3(0.75, 0.80, 0.88) * (0.25 + 0.75 * (1.0 - night)), 0.6), clamp(mistAmt, 0.0, 0.85));

  // Live rain (two depths) and fog.
  if (uRain > 0.001) for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 rq = vec2(suv.x * A * (60.0 + fk * 50.0) + suv.y * 12.0, suv.y * (8.0 + fk * 6.0) + t * (13.0 + fk * 6.0));
    float rh = hash12(floor(rq) + fk * 17.0), rf = fract(rq.y + rh * 3.0);
    float streak = step(0.92, rh) * smoothstep(0.0, 0.2, rf) * (1.0 - smoothstep(0.2, 0.85, rf)) * (1.0 - smoothstep(0.06, 0.45, abs(fract(rq.x) - 0.5)));
    col = mix(col, vec3(0.78, 0.82, 0.88) * (0.35 + 0.65 * (1.0 - night)), streak * uRain * (0.30 - fk * 0.12));
  }
  // rain rings on the lake
  if (uRain > 0.001 && lake > 0.001) {
    vec2 rc = floor(uvp * vec2(60.0, 220.0));
    float rt = fract(t * 0.9 + hash12(rc));
    float ring = abs(length((fract(uvp * vec2(60.0, 220.0)) - 0.5) * vec2(1.0, 0.35)) - rt * 0.45);
    col += vec3(0.5) * (1.0 - smoothstep(0.0, 0.04, ring)) * (1.0 - rt) * step(0.7, hash12(rc + 3.0)) * lake * uRain * 0.35;
  }
  col = mix(col, vec3(0.72, 0.75, 0.80) * (0.18 + 0.82 * (1.0 - night)), uFog * 0.38 * (0.5 + 0.5 * smoothstep(0.15, 0.6, suv.y)));

  // Grade.
  col = mix(vec3(luma(col)), col, 1.0 - 0.10 * day);
  col *= 1.0 - 0.22 * pow(length(suv - 0.5) * 1.25, 2.4);
  col += (hash12(px + fract(t * 7.3) * 113.0) - 0.5) * 0.018;
  fragColor = vec4(col, 1.0);
}
