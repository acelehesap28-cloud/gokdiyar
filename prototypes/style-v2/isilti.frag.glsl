// Gökdiyar style v2 — "Işıltı": luminous painted lakeside camp.
// Requires common.glsl prepended. Glow is analytic (single pass).

vec3 sunColor() { return mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.55, 0.28), goldAmt()); }

vec3 skyGrad(float y, out vec3 hor) {
  float d = dayAmt(), g = goldAmt();
  vec3 topN = vec3(0.020, 0.030, 0.095), horN = vec3(0.10, 0.09, 0.26);
  vec3 topD = vec3(0.10, 0.36, 0.86),    horD = vec3(0.60, 0.82, 0.97);
  vec3 topG = vec3(0.14, 0.13, 0.38),    horG = vec3(1.00, 0.52, 0.32);
  vec3 top = mix(mix(topN, topD, d), topG, g * 0.8);
  hor = mix(mix(horN, horD, d), horG, g * 0.9);
  hor = mix(hor, vec3(0.62, 0.64, 0.68) * (0.35 + 0.65 * d), uRain * 0.6);
  top = mix(top, vec3(0.30, 0.33, 0.38) * (0.30 + 0.70 * d), uRain * 0.6);
  float k = pow(clamp((y - HORIZON) / (1.0 - HORIZON), 0.0, 1.0), 0.55);
  return mix(hor, top, k);
}

// Everything above the water line, also used for the reflection.
vec3 above(vec2 uv, float aspect, out float shoreMask) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;
  float night = nightAmt(), gold = goldAmt(), day = dayAmt();
  vec3 hor;
  vec3 col = skyGrad(uv.y, hor);
  vec3 sc = sunColor();

  // Stars + milky band
  vec2 sp = p * 110.0;
  float sh = hash12(floor(sp));
  float star = step(0.982, sh) * (1.0 - smoothstep(0.0, 0.32, length(fract(sp) - 0.5)));
  star *= 0.6 + 0.4 * sin(t * (1.0 + sh * 4.0) + sh * 50.0);
  float band = exp(-pow((uv.y - 0.55 - uv.x * 0.35) * 5.0, 2.0)) * fbm2(p * 6.0);
  col += (vec3(1.0, 0.97, 0.92) * star + vec3(0.45, 0.42, 0.65) * band * 0.25) * night * smoothstep(HORIZON, HORIZON + 0.2, uv.y) * (1.0 - uRain);

  // Aurora (night only)
  float y0 = 0.64 + 0.07 * fbm1(uv.x * 2.2 + t * 0.025) - 0.04 * uv.x;
  float cur = smoothstep(y0 - 0.025, y0, uv.y) * exp(-max(uv.y - y0, 0.0) * 5.5);
  float streak = 0.35 + 0.65 * noise1(uv.x * 90.0 + t * 0.6) * noise1(uv.x * 23.0 - t * 0.2);
  vec3 aur = mix(vec3(0.10, 0.95, 0.62), vec3(0.62, 0.30, 0.95), smoothstep(0.0, 0.18, uv.y - y0));
  col += aur * cur * streak * night * 0.75 * (1.0 - uRain);

  // Sun / moon with halos
  vec2 sP = sunPos(); sP.x *= aspect;
  float ds = length(p - sP);
  float sunVis = smoothstep(-0.12, 0.02, sunElev()) * (1.0 - 0.7 * uRain);
  col += sc * (exp(-ds * 7.0) * 0.55 + exp(-ds * 2.2) * 0.22 * (0.4 + gold)) * sunVis;
  col = mix(col, vec3(1.0, 0.97, 0.9), (1.0 - smoothstep(0.034, 0.040, ds)) * sunVis);
  vec2 mP = moonPos(); mP.x *= aspect;
  float dm = length(p - mP);
  float moonDisc = 1.0 - smoothstep(0.026, 0.030, dm);
  float crater = 0.85 + 0.15 * fbm2((p - mP) * 90.0);
  col += vec3(0.55, 0.65, 0.95) * exp(-dm * 9.0) * 0.30 * night;
  col = mix(col, vec3(0.93, 0.94, 1.0) * crater, moonDisc * night * (1.0 - uRain));

  // Clouds: soft, lit from the sun side, glowing edges at golden hour
  float cn = fbm2(vec2(p.x * 2.2 + t * 0.008, uv.y * 5.5 - t * 0.002));
  float cmask = smoothstep(0.50 - 0.12 * uRain, 0.74, cn) * smoothstep(HORIZON + 0.05, 0.55, uv.y) * (1.0 - smoothstep(0.85, 1.0, uv.y));
  float lit = smoothstep(0.55, 0.85, fbm2(vec2(p.x * 2.2 + t * 0.008 - (sP.x - p.x) * 0.02, uv.y * 5.5 + 0.06)));
  vec3 cShadow = mix(hor * 0.55, vec3(0.06, 0.06, 0.14), night * 0.7);
  vec3 cLit = mix(mix(hor, vec3(1.0), 0.5 * day), sc, gold * 0.7) * (0.35 + 0.65 * (1.0 - night));
  col = mix(col, mix(cShadow, cLit, lit), cmask * 0.85);

  // Sky medusae (bioluminescent; translucent by day)
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float s = mix(0.010, 0.026, hash11(fi * 3.7));
    vec2 c = vec2(mod(0.1 + fi * 0.21 + t * 0.006 * (1.0 + hash11(fi)), 1.3) - 0.15, 0.66 + 0.24 * hash11(fi * 9.1) + 0.015 * sin(t * 0.6 + fi));
    c.x *= aspect;
    float d = medusaSD((p - c) / s, t + fi * 2.0) * s;
    vec3 mc = mod(fi, 2.0) < 1.0 ? vec3(0.35, 0.95, 1.0) : vec3(1.0, 0.48, 0.80);
    float body = 1.0 - smoothstep(0.0, 0.0025, d);
    float glow = exp(-max(d, 0.0) * 140.0) * 0.45 + exp(-max(d, 0.0) * 35.0) * 0.12;
    float inner = smoothstep(-0.9, 0.6, (p.y - c.y) / s);
    col = mix(col, mix(mc * 0.55, vec3(1.0), inner * 0.55), body * (0.22 + 0.45 * night));
    col += mc * glow * (0.06 + 0.80 * night);
  }

  // Mountain layers: far → near, aerial perspective toward the horizon colour
  vec3 dark = mix(vec3(0.05, 0.07, 0.17), vec3(0.14, 0.24, 0.34), day);
  dark = mix(dark, vec3(0.20, 0.10, 0.16), gold * 0.5);
  shoreMask = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float fogK = mix(0.78, 0.12, fi / 3.0);
    float h = HORIZON + 0.012 + mix(0.17, 0.045, fi / 3.0) * ridge1(uv.x * mix(1.6, 3.4, fi / 3.0) + fi * 17.3 + t * 0.002 * fi);
    float m = 1.0 - smoothstep(h - 0.0015, h + 0.0015, uv.y);
    vec3 lc = mix(dark, hor, fogK);
    lc *= 0.85 + 0.25 * smoothstep(h - 0.12, h, uv.y);                        // lighter near the ridge
    float rim = exp(-(h - uv.y) * 160.0) * exp(-abs(uv.x - sunPos().x) * 2.5) * (gold + 0.3 * day) * step(uv.y, h);
    lc += sc * rim * 0.55 * sunVis;
    float mrim = exp(-(h - uv.y) * 220.0) * exp(-abs(uv.x - moonPos().x) * 2.0) * night * step(uv.y, h);
    lc += vec3(0.55, 0.65, 1.0) * mrim * 0.35 * (1.0 - uRain);
    col = mix(col, lc, m);
    // mist ribbon at the foot of each layer
    float mb = exp(-abs(uv.y - (HORIZON + 0.010 + 0.025 * (3.0 - fi))) * 34.0);
    float mn = fbm2(vec2(p.x * 3.0 + t * 0.015 * (fi + 1.0), uv.y * 14.0));
    col = mix(col, mix(hor, vec3(0.9, 0.92, 1.0), 0.3) * (0.4 + 0.6 * (1.0 - night)) + sc * gold * 0.15, mb * mn * (0.12 + 0.12 * night + 0.65 * uFog));
  }
  return col;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;
  float night = nightAmt(), gold = goldAmt(), day = dayAmt();
  float sm;
  vec3 col;

  float water = HORIZON;
  if (uv.y >= water) {
    col = above(uv, aspect, sm);
  } else {
    // Lake: rippled mirror of the scene above
    float depth = (water - uv.y) / water;
    float rip = (noise2(vec2(uv.x * 30.0, uv.y * 260.0 - t * 1.4)) - 0.5) * 0.010 * (0.3 + depth);
    vec2 ruv = vec2(uv.x + rip, 2.0 * water - uv.y + rip * 0.4);
    col = above(ruv, aspect, sm);
    vec3 deep = mix(vec3(0.02, 0.03, 0.08), vec3(0.06, 0.16, 0.24), day);
    col = mix(col * 0.78, deep, smoothstep(0.0, 1.0, depth) * 0.55);
    // sun / moon glitter column
    float sx = mix(moonPos().x, sunPos().x, step(0.0, sunElev()));
    float glit = pow(noise2(vec2(uv.x * 260.0, uv.y * 900.0 + t * 3.0)), 16.0) * 7.0;
    col += mix(vec3(0.7, 0.8, 1.0), sunColor(), step(0.0, sunElev())) * glit * exp(-abs(uv.x - sx) * 16.0) * (0.3 + gold + 0.4 * night) * (1.0 - uRain * 0.7);
    // rain rings
    col += vec3(0.6) * uRain * pow(noise2(vec2(uv.x * 120.0, uv.y * 400.0 + floor(t * 6.0))), 22.0) * 1.2;
  }

  // Foreground shore with camp
  float shore = 0.255 + 0.04 * fbm1(uv.x * 2.4 + 4.0) - 0.045 * smoothstep(0.45, 1.0, uv.x);
  // pines on the shore
  float cell = floor(uv.x * 18.0), lx = fract(uv.x * 18.0) - 0.5;
  float th = 0.03 + 0.07 * hash11(cell * 7.1) * step(0.35, hash11(cell));
  float tree = step(abs(lx), 0.42 * (1.0 - (uv.y - shore) / max(th, 0.001))) * step(shore - 0.01, uv.y) * step(uv.y, shore + th) * step(0.62, uv.x);
  float land = max(1.0 - smoothstep(shore - 0.002, shore + 0.002, uv.y), tree);
  // tent (triangle) at x≈0.30
  vec2 tp = vec2(0.30 * aspect, shore + 0.002);
  vec2 q = p - tp;
  float tent = step(abs(q.x) * 1.15, 0.075 - q.y) * step(0.0, q.y);
  vec3 ground = mix(vec3(0.015, 0.015, 0.035), vec3(0.07, 0.09, 0.10), day);
  col = mix(col, ground, max(land, tent));
  // tent glows warm from inside after dusk
  float door = step(abs(q.x) * 2.2, 0.040 - q.y) * step(0.0, q.y);
  col = mix(col, vec3(1.0, 0.62, 0.30) * (0.6 + 0.2 * sin(t * 7.0)), door * (0.15 + 0.85 * night));
  // campfire + sparks + glow (additive, lights sky and water)
  vec2 fp = vec2(0.46 * aspect, shore + 0.004);
  float fl = 0.85 + 0.15 * sin(t * 11.0) * sin(t * 7.3 + 1.0);
  float df = length((p - fp) * vec2(1.0, 0.8));
  vec3 fireC = vec3(1.0, 0.55, 0.22);
  col += fireC * (exp(-df * 55.0) * 1.2 + exp(-df * 9.0) * 0.30) * fl * (0.35 + 0.65 * night);
  float flame = (1.0 - smoothstep(0.0, 0.012, length((p - fp - vec2(0.0, 0.012)) * vec2(1.6, 0.7)))) * fl;
  col = mix(col, vec3(1.0, 0.85, 0.5), flame);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float life = fract(t * 0.35 + hash11(fi * 5.3));
    vec2 spk = fp + vec2(sin(t * 1.3 + fi * 2.0) * 0.02 * life + (hash11(fi) - 0.5) * 0.02, life * 0.22);
    col += fireC * exp(-length(p - spk) * 700.0) * (1.0 - life) * 1.5;
  }
  // floating spores / fireflies over the shore
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    vec2 fpos = vec2(mod(hash11(fi * 1.7) + t * 0.01 * (hash11(fi) - 0.5), 1.0) * aspect, 0.27 + 0.14 * hash11(fi * 4.1) + 0.02 * sin(t * 0.7 + fi * 3.0));
    float tw = 0.5 + 0.5 * sin(t * 2.0 + fi * 7.0);
    col += vec3(0.75, 1.0, 0.65) * exp(-length(p - fpos) * 420.0) * tw * (0.2 + 0.9 * night);
  }

  // Weather: fog veil, rain streaks and darker light
  vec3 hor; skyGrad(HORIZON, hor);
  col = mix(col, mix(hor, vec3(0.8, 0.82, 0.86), 0.4) * (0.35 + 0.65 * (1.0 - night)), uFog * 0.55 * (1.0 - smoothstep(0.25, 0.85, uv.y) * 0.6));
  col = mix(col, vec3(0.75, 0.80, 0.90) * (0.4 + 0.6 * day), rainStreaks(p, t) * uRain * 0.35);

  // Grade: gentle filmic curve, vignette, grain
  col = col / (1.0 + col * 0.35);
  col *= 1.0 - 0.32 * pow(length(uv - 0.5) * 1.25, 2.2);
  col += film(px, t) * 0.025;
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(0.95)), 1.0);
}
