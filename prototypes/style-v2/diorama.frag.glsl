// Gökdiyar style v2 — "Altın Saat": layered flat diorama, crisp silhouettes,
// banded sun halo, pines, birds. Requires common.glsl prepended.

vec3 sunCol() { return mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.70, 0.42), goldAmt()); }

void palette(out vec3 top, out vec3 hor) {
  float d = dayAmt(), g = goldAmt();
  vec3 topN = vec3(0.05, 0.07, 0.19), horN = vec3(0.20, 0.21, 0.42);
  vec3 topD = vec3(0.42, 0.70, 0.92), horD = vec3(0.94, 0.95, 0.86);
  vec3 topG = vec3(0.96, 0.56, 0.48), horG = vec3(1.00, 0.84, 0.58);
  top = mix(mix(topN, topD, d), topG, g * 0.85);
  hor = mix(mix(horN, horD, d), horG, g * 0.9);
  top = mix(top, vec3(0.52, 0.56, 0.62) * (0.35 + 0.65 * d), uRain * 0.65);
  hor = mix(hor, vec3(0.74, 0.76, 0.79) * (0.35 + 0.65 * d), uRain * 0.65);
}

float aaStep(float edge, float x, float w) { return smoothstep(edge - w, edge + w, x); }

float hills(float x, float i) {
  float far = ridge1(x * (1.4 + i * 0.35) + i * 11.7);
  float near = fbm1(x * (1.2 + i * 0.5) + i * 5.3);
  return mix(far, near, smoothstep(1.0, 4.0, i));
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float w = 1.2 / uResolution.y;
  float t = uTime;
  float night = nightAmt(), gold = goldAmt(), day = dayAmt();
  vec3 top, hor; palette(top, hor);
  vec3 sc = sunCol();

  float k = pow(clamp((uv.y - 0.25) / 0.75, 0.0, 1.0), 0.8);
  vec3 col = mix(hor, top, k);

  // Stars
  vec2 sp = p * 80.0;
  float sh = hash12(floor(sp));
  col += vec3(1.0) * step(0.988, sh) * (1.0 - smoothstep(0.0, 0.25, length(fract(sp) - 0.5))) * night * (0.6 + 0.4 * sin(t * 2.0 + sh * 40.0)) * (1.0 - uRain);

  // Sun / moon: big disc and posterised halo rings
  vec2 sP = sunPos(); sP.x *= aspect;
  vec2 mP = moonPos(); mP.x *= aspect;
  float sunUp = smoothstep(-0.12, 0.02, sunElev()) * (1.0 - 0.75 * uRain);
  float ds = length(p - sP), dm = length(p - mP);
  float halo = floor(exp(-ds * 3.2) * 6.0) / 6.0;
  col = mix(col, sc, halo * 0.22 * sunUp);
  col = mix(col, mix(vec3(1.0, 0.98, 0.92), sc, 0.3), (1.0 - aaStep(0.075, ds, w)) * sunUp);
  float mh = floor(exp(-dm * 4.0) * 5.0) / 5.0;
  col = mix(col, vec3(0.75, 0.80, 1.0), mh * 0.12 * night);
  col = mix(col, vec3(0.96, 0.95, 0.88), (1.0 - aaStep(0.05, dm, w)) * night * (1.0 - uRain));

  // Flat clouds: unions of circles, two tones
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float cx = mod(hash11(fi * 2.3) * 1.6 + t * 0.006 * (0.6 + hash11(fi)), 1.6) - 0.3;
    float cy = 0.60 + 0.30 * hash11(fi * 5.1);
    float s = 0.05 + 0.05 * hash11(fi * 8.7);
    vec2 c = vec2(cx * aspect, cy);
    float d = min(min(length(p - c) - s, length(p - c - vec2(s * 1.1, -s * 0.25)) - s * 0.75), length(p - c + vec2(s * 1.1, s * 0.25)) - s * 0.7);
    d = max(d, c.y - s * 0.45 - p.y);
    float m = 1.0 - aaStep(0.0, d, w);
    vec3 cl = mix(mix(hor, vec3(1.0), 0.55), sc, gold * 0.5) * (0.45 + 0.55 * (1.0 - night));
    vec3 cs = mix(cl, top, 0.35);
    col = mix(col, mix(cs, cl, step(c.y, p.y)), m * (0.9 - 0.3 * uRain));
  }

  // Sky medusae: pale flat shapes with a soft inner light
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float s = 0.014 + 0.012 * hash11(fi * 3.3);
    vec2 c = vec2((mod(0.2 + fi * 0.29 + t * 0.005, 1.3) - 0.15) * aspect, 0.68 + 0.22 * hash11(fi * 7.7) + 0.012 * sin(t * 0.7 + fi));
    float d = medusaSD((p - c) / s, t + fi) * s;
    float m = 1.0 - aaStep(0.0, d, w);
    vec3 mc = mod(fi, 2.0) < 1.0 ? vec3(0.62, 0.92, 0.96) : vec3(0.98, 0.72, 0.84);
    col = mix(col, mix(mc, vec3(1.0), 0.35) * (0.55 + 0.45 * (1.0 - night)), m * 0.9);
    col += mc * exp(-max(d, 0.0) * 40.0) * 0.25 * (0.3 + night);
  }

  // Birds by day
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 c = vec2((mod(hash11(fi * 4.4) + t * 0.02, 1.2) - 0.1) * aspect, 0.60 + 0.12 * hash11(fi * 6.6));
    vec2 q = (p - c) * 160.0;
    float flap = sin(t * 6.0 + fi * 2.0) * 0.6;
    float b = abs(q.y - abs(q.x) * (0.5 + flap * 0.4)) - 0.35;
    b = max(b, abs(q.x) - 2.4);
    col = mix(col, vec3(0.18, 0.15, 0.20), (1.0 - aaStep(0.0, b, 0.6)) * day * (1.0 - uRain));
  }

  // Seven flat layers with aerial perspective and pines on 3 and 5
  vec3 deep = mix(vec3(0.06, 0.07, 0.16), vec3(0.20, 0.30, 0.34), day);
  deep = mix(deep, vec3(0.36, 0.17, 0.26), gold * 0.75);
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float depth = fi / 6.0;
    float base = mix(0.50, 0.20, depth);
    float amp = mix(0.16, 0.10, depth);
    float h = base + amp * hills(uv.x + t * 0.0015 * fi, fi);
    float m = 1.0 - aaStep(h, uv.y, w);
    if (i == 3 || i == 5) {
      float cells = 22.0 + fi * 6.0;
      float cell = floor(uv.x * cells), lx = fract(uv.x * cells) - 0.5;
      float th = (0.035 + 0.05 * hash11(cell + fi * 13.0)) * step(0.3, hash11(cell * 3.1 + fi));
      float tri = 0.45 * (1.0 - (uv.y - h) / max(th, 0.001));
      float tree = (1.0 - aaStep(tri, abs(lx), 0.04)) * step(h - 0.01, uv.y) * step(uv.y, h + th);
      m = max(m, tree);
    }
    vec3 lc = mix(hor, deep, mix(0.18, 1.0, pow(depth, 0.8)));
    lc = mix(lc, lc * 0.82, (1.0 - smoothstep(h - 0.15, h, uv.y)));                // vertical gradient inside the layer
    lc += sc * 0.12 * gold * (1.0 - depth) * exp(-abs(uv.x - sunPos().x) * 3.0);
    col = mix(col, lc, m);
    // fog sits between layers
    col = mix(col, hor, uFog * 0.35 * (1.0 - depth) * (1.0 - smoothstep(h - 0.02, h + 0.05, uv.y)));
  }

  // Camp on the nearest ledge
  float h6t = 0.20 + 0.10 * hills(0.66 + t * 0.009, 6.0) - 0.004;
  float h6f = 0.20 + 0.10 * hills(0.80 + t * 0.009, 6.0) - 0.002;
  vec2 tp = vec2(0.66 * aspect, h6t);
  vec2 q = p - tp;
  float tent = (1.0 - aaStep(0.07 - q.y, abs(q.x) * 1.2, w)) * step(0.0, q.y);
  vec3 tentC = mix(vec3(0.85, 0.42, 0.28), vec3(0.30, 0.14, 0.12), night);
  col = mix(col, tentC, tent);
  float door = (1.0 - aaStep(0.035 - q.y, abs(q.x) * 2.4, w)) * step(0.0, q.y);
  col = mix(col, mix(vec3(0.25, 0.10, 0.08), vec3(1.0, 0.75, 0.40), night), door);
  vec2 fp = vec2(0.80 * aspect, h6f);
  float fl = 0.9 + 0.1 * sin(t * 9.0);
  float df = length(p - fp);
  float fh = floor(exp(-df * 18.0) * 4.0) / 4.0;
  col = mix(col, vec3(1.0, 0.70, 0.35), fh * 0.28 * (0.3 + night) * fl);
  float flame = 1.0 - aaStep(0.0, length((p - fp - vec2(0.0, 0.012)) * vec2(1.8, 0.75)) - 0.012 * fl, w);
  col = mix(col, vec3(1.0, 0.82, 0.45), flame);

  // Rain + grain
  col = mix(col, vec3(0.88, 0.90, 0.95), rainStreaks(p, t) * uRain * 0.30);
  col = mix(col, hor, uFog * 0.25);
  col += film(px, t) * 0.018;
  gl_FragColor = vec4(col, 1.0);
}
