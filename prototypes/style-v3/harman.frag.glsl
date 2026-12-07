// Gökdiyar style v3 — "Harman": Işıltı's light + Altın Saat's layered depth,
// rendered physically: single-scattering atmosphere (Rayleigh + Mie), lit 2.5D
// mountain layers with aerial perspective and snow, planar clouds lit by the sun,
// a rippled lake with Fresnel reflections and sun glitter, pines, camp, medusae.
// Units: kilometres. World: y up, z forward. WebGL1 / GLSL ES 1.00.
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uHour;   // local hour 0..24
uniform float uFog;    // 0..1
uniform float uRain;   // 0..1

const float PI = 3.14159265;
const float CAM_H = 0.020;          // camera 20 m above the lake
const float FOV_T = 0.5774;         // tan(30°): 60° vertical field of view
const float PITCH = 0.105;          // look 6° up
const float RE = 6360.0, RA = 6420.0;
const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3);
const float BM = 7e-3;
const float SUN_I = 22.0;

// ---------- noise ----------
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
  for (int i = 0; i < 6; i++) { float n = 1.0 - abs(2.0 * noise1(x) - 1.0); s += a * n * n; x = x * 2.13 + 1.3; a *= 0.47; }
  return s;
}

// ---------- sky geometry ----------
float sunElevN() { return sin((uHour - 6.5) / 11.0 * PI); }
vec3 azEl(float az, float el) { return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)); }
vec3 sunDir() { float t = clamp((uHour - 6.5) / 11.0, -0.3, 1.3); return azEl(mix(-0.62, 0.62, t), sunElevN() * 0.52); }
vec3 moonDir() { float t = mod(uHour - 17.5 + 24.0, 24.0) / 13.0; return azEl(mix(0.55, -0.55, t), sin(clamp(t, 0.0, 1.0) * PI) * 0.62 - 0.03); }
float nightAmt() { return 1.0 - smoothstep(-0.32, 0.0, sunElevN()); }

vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd), c = dot(ro, ro) - r * r, h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
// Optical depth (Rayleigh, Mie) from p toward the sun.
vec2 lightDepth(vec3 p, vec3 l) {
  if (raySphere(p, l, RE).x > 0.0) return vec2(1e4);
  float ds = raySphere(p, l, RA).y / 4.0;
  vec2 od = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float h = length(p + l * ds * (float(i) + 0.5)) - RE;
    od += exp(-max(h, 0.0) / vec2(8.0, 1.2)) * ds;
  }
  return od;
}
vec3 sunTrans(vec3 p, vec3 l) { vec2 d = lightDepth(p, l); return exp(-(BR * d.x + BM * 1.1 * d.y)); }

// Single scattering along a view ray from height oy, up to tMax km.
void scatter(float oy, vec3 rd, float tMax, vec3 l, out vec3 L, out vec3 T) {
  vec3 ro = vec3(0.0, RE + max(oy, 0.001), 0.0);
  float tEnd = min(raySphere(ro, rd, RA).y, tMax);
  float g0 = raySphere(ro, rd, RE).x; if (g0 > 0.0) tEnd = min(tEnd, g0);
  float ds = tEnd / 12.0;
  vec3 sR = vec3(0.0), sM = vec3(0.0); vec2 od = vec2(0.0);
  for (int i = 0; i < 12; i++) {
    vec3 p = ro + rd * ds * (float(i) + 0.5);
    float h = length(p) - RE;
    vec2 dd = exp(-max(h, 0.0) / vec2(8.0, 1.2)) * ds;
    od += dd;
    vec2 ld = lightDepth(p, l);
    vec3 att = exp(-(BR * (od.x + ld.x) + BM * 1.1 * (od.y + ld.y)));
    sR += dd.x * att; sM += dd.y * att;
  }
  float mu = dot(rd, l), g = 0.76;
  float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float pM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  L = SUN_I * (sR * BR * pR + sM * BM * pM);
  T = exp(-(BR * od.x + BM * 1.1 * od.y));
}

// ---------- terrain layers ----------
float layerD(float fi) { return pow(2.35, fi); }                       // 1, 2.35, 5.5, 13, 30 km
float layerH(float fi, float a) {
  float k = fi / 4.0;
  float base = mix(0.022, 0.9, k * k);
  float amp = mix(0.10, 3.6, pow(k, 1.25));
  float fr = mix(6.0, 2.4, k);
  float rid = ridge1(a * fr + fi * 13.7) * (0.75 + 0.25 * noise1(a * 1.3 + fi));
  float roll = fbm1(a * fr * 0.8 + fi * 5.1) * 0.9;
  return base + amp * mix(roll, rid, smoothstep(1.0, 3.0, fi));
}
// Tree spikes on the near layers (Altın Saat pines).
float treeAt(float a, float y, float h, float cells, float seed, float scale) {
  float c = floor(a * cells), lx = fract(a * cells) - 0.5;
  float th = (0.006 + 0.010 * hash11(c * 1.7 + seed)) * scale * step(0.35, hash11(c * 3.1 + seed));
  float rel = (y - h) / max(th, 1e-4);
  return step(0.0, rel) * step(rel, 1.0) * step(abs(lx), 0.40 * (1.0 - rel) + 0.04);
}

vec3 ambientSky(vec3 l) {
  float e = l.y;
  vec3 day = vec3(0.30, 0.45, 0.75) * smoothstep(-0.06, 0.4, e) * 1.3;
  vec3 dusk = vec3(0.55, 0.32, 0.30) * exp(-pow(e * 6.0, 2.0)) * 0.6;
  return (day + dusk) * (1.0 - 0.5 * uRain);
}

// Shade a hit on layer fi at azimuth a, ray height y, distance D (horizontal), ray t.
vec3 shadeLayer(float fi, float a, float y, float D, float h, float isTree, vec3 l, vec3 sunL, vec3 amb, vec3 rd) {
  float eps = 0.0025;
  float s = (layerH(fi, a + eps) - layerH(fi, a - eps)) / (2.0 * eps * D);
  vec3 r = vec3(cos(a), 0.0, -sin(a)), back = -vec3(sin(a), 0.0, cos(a));
  float k = fi / 4.0;
  float sc = 6.0 / mix(0.08, 1.2, k);
  float rock = fbm2(vec2(a * D, y) * sc);
  float strat = noise2(vec2(a * D * sc * 0.3, y * sc * 2.0));
  float amp = mix(0.10, 3.6, pow(k, 1.25));
  float nearRidge = exp(-max(h - y, 0.0) / (amp * 0.12 + 0.01));
  float fx = fbm2(vec2(a * D, y) * sc * 0.35 + 3.0) - fbm2(vec2(a * D + 0.05 / sc, y) * sc * 0.35 + 3.0);
  vec3 n = normalize(-clamp(s, -3.0, 3.0) * r * nearRidge + r * fx * 14.0 + vec3(0.0, 0.55 + 0.3 * (strat - 0.5), 0.0) + back * 0.9 + r * (rock - 0.5) * 0.5);
  // albedo: forest low, rock high, snow above the snowline
  float snowLine = 1.35 + 0.35 * noise1(a * 8.0 + fi) - 0.25 * uFog;
  float snow = smoothstep(snowLine - 0.08, snowLine + 0.08, y + (rock - 0.5) * 0.35) * smoothstep(0.2, 0.75, n.y + 0.25);
  float forest = (1.0 - smoothstep(0.25, 0.75, y)) * (0.6 + 0.4 * rock);
  vec3 alb = mix(vec3(0.20, 0.18, 0.17), vec3(0.28, 0.24, 0.20), strat);
  alb = mix(alb, vec3(0.045, 0.075, 0.05), forest);
  alb = mix(alb, vec3(0.88, 0.90, 0.95), snow);
  alb = mix(alb, vec3(0.025, 0.05, 0.035), isTree);
  if (isTree > 0.5) n = normalize(back + vec3(0.0, 0.3, 0.0) + r * (hash11(floor(a * 300.0)) - 0.5));
  float dif = max(dot(n, l), 0.0);
  vec3 col = alb * (sunL * dif + amb * (0.45 + 0.55 * n.y));
  // backlit ridge rim: the sky glows through the silhouette edge
  float rimW = D * 0.0012;
  float rim = exp(-max(h - y, 0.0) / rimW) * pow(max(dot(rd, l), 0.0), 6.0) * (1.0 - isTree * 0.85);
  col += sunL * rim * 0.06;
  return col;
}

// ---------- celestial details ----------
vec3 nightSky(vec3 rd, float a) {
  float el = asin(clamp(rd.y, -1.0, 1.0));
  vec2 sp = vec2(a, el) * 260.0;
  vec2 id = floor(sp);
  float h = hash12(id);
  float star = step(0.975, h) * (1.0 - smoothstep(0.0, 0.32, length(fract(sp) - 0.5 - (hash12(id + 3.0) - 0.5) * 0.4)));
  star *= (0.4 + 2.2 * pow(hash12(id + 7.0), 6.0)) * (0.7 + 0.3 * sin(uTime * (1.0 + h * 3.0) + h * 40.0));
  vec3 sc = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.70), hash12(id + 11.0));
  float band = exp(-pow((el - 0.55 - a * 0.45) * 3.2, 2.0));
  float mw = band * (0.5 + fbm2(vec2(a, el) * 9.0)) * (0.6 + 0.4 * fbm2(vec2(a, el) * 30.0));
  return sc * star * 0.09 + vec3(0.016, 0.017, 0.028) * mw + vec3(0.0012, 0.0017, 0.0038);
}
vec3 aurora(vec3 rd, float a) {
  float el = asin(clamp(rd.y, -1.0, 1.0));
  float y0 = 0.30 + 0.10 * fbm1(a * 3.0 + uTime * 0.02);
  float cur = smoothstep(y0 - 0.02, y0, el) * exp(-max(el - y0, 0.0) * 6.0);
  float streak = 0.3 + 0.7 * noise1(a * 140.0 + uTime * 0.4) * noise1(a * 31.0 - uTime * 0.15);
  vec3 c = mix(vec3(0.10, 0.95, 0.55), vec3(0.55, 0.25, 0.90), smoothstep(0.0, 0.25, el - y0));
  return c * cur * streak * 0.018;
}
float medusaSD(vec2 q, float t) {
  float pulse = 1.0 + 0.07 * sin(t * 1.9);
  q.x /= pulse; q.y *= pulse;
  float bell = length(vec2(q.x, max(q.y, 0.0) * 1.12)) - 1.0;
  bell = max(bell, -q.y - 0.22 + 0.07 * sin(q.x * 13.0 + t * 3.0));
  float d = bell;
  for (int k = 0; k < 5; k++) {
    float fk = float(k), yy = -q.y;
    float wave = sin(yy * 3.6 - t * 2.4 + fk * 1.7) * 0.13 * yy;
    float tent = abs(q.x - (-0.66 + 0.33 * fk) - wave) - 0.05 * (1.0 - yy / 3.4);
    d = min(d, max(tent, max(0.05 - yy, yy - (2.6 + 0.5 * sin(fk * 2.3)))));
  }
  return d;
}

// ---------- the world along one ray ----------
// oy: origin height (CAM_H, or a reflected origin), dOff: horizontal offset already travelled.
vec3 world(float oy, vec3 rd, float dOff, vec3 l, vec3 sunL0, vec3 amb, float night, bool allowWater, out float hitT) {
  float a = atan(rd.x, rd.z);
  float hl = max(length(rd.xz), 1e-4);
  float slope = rd.y / hl;
  hitT = 1e5;
  // water first (only for the primary ray)
  if (allowWater && rd.y < 0.0) {
    float Dw = oy / -slope;
    if (Dw < layerD(0.0) - 0.05 && Dw > 0.13) { hitT = -1.0; return vec3(0.0); }
  }
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float D = max(layerD(fi) - dOff, 0.05);
    float y = oy + D * slope - D * D / (2.0 * RE);
    float h = layerH(fi, a);
    float tr = 0.0;
    if (i < 2) tr = treeAt(a, y, h, i == 0 ? 120.0 : 240.0, fi * 7.0, i == 0 ? 1.0 : 1.5);
    if (y < h || tr > 0.5) {
      float t = D / hl;
      vec3 p = vec3(0.0, RE + max(y, 0.0), 0.0);
      vec3 sunL = SUN_I * sunTrans(p, l) * (1.0 - 0.75 * uRain);
      vec3 moonL = vec3(0.012, 0.016, 0.03) * night;
      vec3 surf = shadeLayer(fi, a, y, D, h, tr, l, sunL, amb + moonL, rd);
      vec3 L, T; scatter(oy, rd, t * 0.35, l, L, T);
      hitT = t;
      vec3 c = surf * T + L;
      return mix(c, mix(amb, vec3(0.6), 0.3) * 0.9 + L, uFog * (1.0 - exp(-t * 0.25)));
    }
  }
  // sky
  vec3 L, T; scatter(oy, rd, 1e5, l, L, T);
  vec3 col = L;
  float mu = dot(rd, l);
  col += SUN_I * T * smoothstep(0.99996, 0.99999, mu) * 2.0 * (1.0 - uRain);   // sun disc
  float sky = smoothstep(-0.02, 0.05, rd.y);
  vec3 ns = nightSky(rd, a) * sky;
  ns += aurora(rd, a) * sky;
  // moon
  vec3 md = moonDir();
  float mm = dot(rd, md);
  float disc = smoothstep(0.99985, 0.99990, mm);
  float mt = 0.85 + 0.15 * fbm2(vec2(atan(rd.x - md.x, rd.y - md.y), mm) * 400.0);
  ns += vec3(0.62, 0.66, 0.72) * disc * mt * 0.5 + vec3(0.03, 0.04, 0.07) * pow(max(mm, 0.0), 300.0);
  col += ns * night * (1.0 - uRain * 0.85);
  // clouds on a plane 2.6 km up
  if (rd.y > 0.012) {
    float tc = (2.6 - oy) / rd.y;
    vec2 xz = rd.xz * tc;
    vec2 w = vec2(uTime * 0.015, uTime * 0.005);
    float cover = mix(0.58, 0.30, uRain) - 0.06 * uFog;
    float n = fbm2(xz * 0.11 + w) + 0.25 * (fbm2(xz * 0.6 + w * 3.0) - 0.5);
    float d = smoothstep(cover, cover + 0.22, n);
    if (d > 0.0) {
      vec2 off = l.xz / max(l.y, 0.12) * 0.7;
      float d2 = smoothstep(cover, cover + 0.22, fbm2((xz + off) * 0.11 + w) + 0.25 * (fbm2((xz + off) * 0.6 + w * 3.0) - 0.5));
      vec3 cp = vec3(0.0, RE + 2.6, 0.0);
      vec3 sl = SUN_I * sunTrans(cp, l) * (1.0 - 0.7 * uRain);
      float silver = 0.55 + 1.6 * pow(max(mu, 0.0), 10.0);
      vec3 cc = sl * (exp(-d2 * 1.2) * 0.8 + 0.25) * silver * 0.22 + (amb * 1.2 + L * 0.9 + vec3(0.015, 0.017, 0.026) * night) * (0.6 + 0.4 * (1.0 - d));
      cc = mix(cc, vec3(0.05, 0.055, 0.06) * (0.2 + 0.8 * smoothstep(-0.1, 0.3, l.y)), uRain * 0.6);
      float fade = 1.0 - smoothstep(25.0, 90.0, tc);
      float alpha = (1.0 - exp(-d * 3.2)) * fade;
      col = mix(col, mix(cc, L, 1.0 - exp(-tc / 60.0)), alpha);
    }
  }
  return mix(col, mix(amb, vec3(0.6), 0.3) * 0.9, uFog * 0.35 * (1.0 - smoothstep(0.0, 0.25, rd.y)));
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 rd = normalize(vec3(ndc.x * FOV_T * aspect, ndc.y * FOV_T, 1.0));
  float cp = cos(PITCH), sp = sin(PITCH);
  rd = vec3(rd.x, rd.y * cp + rd.z * sp, -rd.y * sp + rd.z * cp);
  float t = uTime;

  vec3 l = sunDir();
  float night = nightAmt();
  vec3 amb = ambientSky(l);
  float a = atan(rd.x, rd.z);
  float el = asin(clamp(rd.y, -1.0, 1.0));

  // Foreground shore (a close bank at ~120 m), drawn in angular space.
  float shoreY = -0.0015 + 0.010 * fbm1(a * 5.0 + 4.0) + 0.006 * smoothstep(0.15, 0.6, a);
  float shoreEl = atan(shoreY - CAM_H, 0.12);
  float shoreTree = 0.0;
  {
    float c = floor(a * 38.0), lx = fract(a * 38.0) - 0.5;
    float present = step(0.45, hash11(c * 2.9)) * (smoothstep(0.08, 0.30, a) + (1.0 - smoothstep(-0.55, -0.30, a)));
    float th = (0.006 + 0.010 * hash11(c * 5.3)) * present;
    float elTop = atan(shoreY + th - CAM_H, 0.12);
    float rel = (el - shoreEl) / max(elTop - shoreEl, 1e-4);
    shoreTree = step(0.0, rel) * step(rel, 1.0) * step(abs(lx), 0.42 * (1.0 - rel) + 0.03) * step(1e-4, th);
  }
  float onShore = max(step(el, shoreEl), shoreTree);

  vec3 col;
  float hitT;
  vec3 sunL0 = SUN_I * sunTrans(vec3(0.0, RE + CAM_H, 0.0), l) * (1.0 - 0.75 * uRain);
  col = world(CAM_H, rd, 0.0, l, sunL0, amb, night, true, hitT);
  if (hitT < 0.0) {
    // Lake: rippled mirror with Fresnel, body colour and sun glitter.
    float tw = CAM_H / -rd.y;
    vec2 wp = rd.xz * tw;
    float fade = 1.0 / (1.0 + tw * 6.0);
    vec2 g = vec2(noise2(wp * 90.0 + vec2(t * 0.6, 0.0)) - noise2(wp * 90.0 + vec2(0.03, 0.0) + vec2(t * 0.6, 0.0)),
                  noise2(wp * 70.0 + vec2(0.0, t * 0.5)) - noise2(wp * 70.0 + vec2(0.0, 0.03) + vec2(0.0, t * 0.5)));
    g += (vec2(noise2(wp * 400.0 + t), noise2(wp * 380.0 - t)) - 0.5) * 0.35;
    float rough = (0.35 + 1.2 * uRain) * fade;
    vec3 n = normalize(vec3(g.x * rough, 1.0, g.y * rough));
    vec3 rr = reflect(rd, n);
    rr.y = max(rr.y, 0.004);
    float hT;
    vec3 refl = world(0.002, normalize(rr), tw * length(rd.xz), l, sunL0, amb, night, false, hT);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
    vec3 body = vec3(0.004, 0.018, 0.022) * (amb * 3.0 + 0.02);
    vec3 wc = mix(body, refl, F);
    float spec = pow(max(dot(rr, l), 0.0), 900.0) * 60.0 + pow(max(dot(rr, l), 0.0), 90.0) * 0.8;
    wc += sunL0 * spec * (1.0 - uRain);
    vec3 md = moonDir();
    wc += vec3(0.5, 0.55, 0.65) * pow(max(dot(rr, md), 0.0), 400.0) * 6.0 * night;
    vec3 L, T; scatter(CAM_H, rd, tw, l, L, T);
    col = wc * T + L;
    col = mix(col, mix(amb, vec3(0.6), 0.3) * 0.9, uFog * 0.5 * (1.0 - exp(-tw * 2.0)));
  }

  // Sky medusae (bioluminescent, translucent by day), angular placement.
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float s = mix(0.012, 0.022, hash11(fi * 3.7));
    vec2 c = vec2(mod(-0.35 + fi * 0.27 + t * 0.003 * (1.0 + hash11(fi)), 1.2) - 0.6, 0.20 + 0.20 * hash11(fi * 9.1) + 0.006 * sin(t * 0.6 + fi));
    float d = medusaSD((vec2(a, el) - c) / s, t + fi * 2.0) * s;
    vec3 mc = mod(fi, 2.0) < 1.0 ? vec3(0.30, 0.90, 1.0) : vec3(1.0, 0.45, 0.75);
    float body = 1.0 - smoothstep(0.0, 0.0015, d);
    float glow = exp(-max(d, 0.0) * 260.0) * 0.6 + exp(-max(d, 0.0) * 70.0) * 0.15;
    float inner = smoothstep(-0.9, 0.6, (el - c.y) / s);
    float vis = 1.0 - onShore;
    col = mix(col, (mix(mc * 0.4, vec3(0.9), inner * 0.5)) * (0.06 + 0.5 * (1.0 - night)) + mc * 0.04 * night, body * 0.45 * vis);
    col += mc * glow * (0.004 + 0.05 * night) * vis;
  }

  // Shore, tent, campfire
  if (onShore > 0.5) {
    vec3 sunLs = sunL0;
    vec3 alb = mix(vec3(0.035, 0.032, 0.028), vec3(0.02, 0.04, 0.028), shoreTree);
    vec3 n = shoreTree > 0.5 ? normalize(vec3(0.0, 0.3, -1.0)) : vec3(0.0, 1.0, 0.0);
    col = alb * (sunLs * max(dot(n, l), 0.0) * 0.6 + amb * 0.8 + vec3(0.01, 0.013, 0.025) * night);
  }
  // tent at a = -0.22
  vec2 tc = vec2(-0.22, atan(-0.0005 - CAM_H, 0.115));
  vec2 q = vec2(a, el) - tc;
  float tentM = step(abs(q.x) * 1.25, 0.040 - q.y) * step(0.0, q.y);
  float door = step(abs(q.x) * 2.6, 0.020 - q.y) * step(0.0, q.y);
  vec3 tentC = vec3(0.55, 0.28, 0.18) * (sunL0 * max(dot(normalize(vec3(0.3, 0.6, -1.0)), l), 0.0) * 0.5 + amb * 0.9 + vec3(0.02, 0.015, 0.012) * night);
  col = mix(col, tentC, tentM);
  col = mix(col, vec3(1.0, 0.55, 0.22) * (0.03 + 0.05 * sin(t * 6.0) * sin(t * 4.1) + 0.06) * (0.2 + night * 1.6), door);
  // fire at a = -0.10
  vec2 fcen = vec2(-0.10, atan(0.0 - CAM_H, 0.11) + 0.004);
  float fl = 0.85 + 0.15 * sin(t * 11.0) * sin(t * 7.3 + 1.0);
  float df = length((vec2(a, el) - fcen) * vec2(1.0, 0.85));
  vec3 fireC = vec3(1.0, 0.45, 0.15);
  col += fireC * (exp(-df * 220.0) * 0.6 + exp(-df * 40.0) * 0.06) * fl * (0.25 + 0.75 * night);
  float flame = (1.0 - smoothstep(0.0, 0.004, length((vec2(a, el) - fcen - vec2(0.0, 0.004)) * vec2(1.7, 0.7)))) * fl;
  col = mix(col, vec3(1.6, 1.0, 0.45), flame);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float life = fract(t * 0.35 + hash11(fi * 5.3));
    vec2 spk = fcen + vec2(sin(t * 1.3 + fi * 2.0) * 0.006 * life + (hash11(fi) - 0.5) * 0.006, life * 0.06);
    col += fireC * exp(-length(vec2(a, el) - spk) * 2400.0) * (1.0 - life) * 1.2;
  }
  // fireflies / spores over the shore at night
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    vec2 fp = vec2((hash11(fi * 1.7) - 0.5) * 0.9 + 0.02 * sin(t * 0.3 + fi), shoreEl * 0.0 + atan(-0.012 + 0.03 * hash11(fi * 4.1), 0.13) + 0.004 * sin(t * 0.7 + fi * 3.0));
    float tw = 0.5 + 0.5 * sin(t * 2.0 + fi * 7.0);
    col += vec3(0.6, 1.0, 0.5) * exp(-length(vec2(a, el) - fp) * 1500.0) * tw * 0.35 * night;
  }

  // Rain streaks
  vec2 rp = vec2(uv.x * aspect, uv.y);
  vec2 rq = vec2(rp.x * 70.0 + rp.y * 14.0, rp.y * 9.0 + t * 14.0);
  float rh = hash12(floor(rq)), rf = fract(rq.y + rh * 3.0);
  float streak = step(0.93, rh) * smoothstep(0.0, 0.25, rf) * (1.0 - smoothstep(0.25, 0.9, rf)) * (1.0 - smoothstep(0.08, 0.5, abs(fract(rq.x) - 0.5)));
  col += vec3(0.5, 0.55, 0.6) * streak * uRain * (0.02 + 0.2 * (1.0 - night)) * 0.4;

  // Exposure: brighter at dusk and night so the scene stays readable.
  float e = l.y;
  float expo = 12.0;
  expo = mix(expo, 6.0, smoothstep(-0.20, -0.08, e));
  expo = mix(expo, 2.4, smoothstep(-0.08, 0.0, e));
  expo = mix(expo, 1.3, smoothstep(0.0, 0.06, e));
  expo = mix(expo, 0.36, smoothstep(0.06, 0.30, e));
  expo *= mix(1.0, 1.5, uRain);
  vec3 c = aces(col * expo);
  c = pow(c, vec3(1.0 / 2.2));
  // grade: lift shadows toward blue, warm highlights a touch
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.18);
  c = mix(c, c * vec3(1.03, 1.0, 0.96) + vec3(0.0, 0.004, 0.012), 0.6);
  c *= 1.0 - 0.28 * pow(length(uv - 0.5) * 1.2, 2.4);
  c += (hash12(px + fract(t * 7.3) * 113.0) - 0.5) * 0.02;
  gl_FragColor = vec4(c, 1.0);
}
