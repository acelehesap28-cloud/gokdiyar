// Gökdiyar — painted globe (WebGL1 / GLSL ES 1.00)
// Interface (reused by Task 6 as packages/shaders/globe.frag):
//   uResolution vec2   canvas size in px
//   uTime       float  seconds; drives spin and clouds
//   uSunDir     vec3   unit vector to the sun in the planet frame (y = north,
//                      lon 0 = +z, lon +90°E = +x), computed from real UTC
//   uAlbedo     sampler2D  equirectangular painted map, row 0 = north,
//                      rgb = pigment colour, a = 1 land / 0.5 sea
// Paint model follows content/art/art-bible.md §3.
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uSunDir;
uniform sampler2D uAlbedo;

const float PI = 3.14159265;
const vec3 PAPER = vec3(0.945, 0.941, 0.918);   // #F1F0EA
const vec3 NIGHT = vec3(0.137, 0.165, 0.302);   // #232A4D
const vec3 INK = vec3(0.231, 0.165, 0.125);     // #3B2A20
const vec3 HALO = vec3(0.290, 0.561, 0.722);    // #4A8FB8
const float VIEW_LON = 0.52;                    // ~30°E (Türkiye) at t=0
const float SPIN = 0.035;                       // rad / s
const float TILT = 0.38;                        // camera elevation (rad)

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), u.x),
                mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x), u.y);
  float b = mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x),
                mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.07 + 3.7; a *= 0.5; }
  return s;
}

// Cold-press paper: fibres + tooth. Returns a multiplier around 1.
float paperGrain(vec2 px) {
  float tooth = noise2(px * 0.35) * 0.5 + noise2(px * 0.9) * 0.5;
  float fibre = noise2(vec2(px.x * 0.04 + px.y * 0.11, px.y * 0.02));
  return 0.955 + 0.03 * tooth + 0.015 * fibre;
}

vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }

// Subtractive pigment: absorbance of a colour seen at full strength over paper.
vec3 absorb(vec3 c) { return -log(clamp(c / PAPER, 0.02, 1.0)); }

void main() {
  vec2 px = gl_FragCoord.xy;
  float m = min(uResolution.x, uResolution.y);
  vec2 uv = (px - 0.5 * uResolution) / m;
  float grain = paperGrain(px);
  vec3 col = PAPER;

  // Hand-painted silhouette: radius wobbles with angle (bible §3.5).
  float R = 0.40;
  float ang = atan(uv.y, uv.x);
  float rr = R * (1.0 + 0.022 * (noise2(vec2(ang * 2.2 + 11.0, 3.1)) - 0.5)
                      + 0.010 * (noise2(vec2(ang * 9.0, 7.7)) - 0.5));
  float r = length(uv);
  float aa = 1.6 / m;

  // Atmosphere halo bleeding into the paper, stronger on the day side.
  vec3 viewSun = rotX(rotY(uSunDir, -(VIEW_LON - SPIN * uTime)), TILT);
  float daySide = 0.5 + 0.5 * dot(normalize(uv + 0.0001), normalize(viewSun.xy + 0.0001));
  float halo = exp(-max(r - rr, 0.0) * 38.0) * step(rr, r);
  halo *= (0.10 + 0.22 * daySide) * (0.7 + 0.6 * fbm2(uv * 9.0 + 2.0));
  col *= exp(-absorb(HALO) * halo);

  // Ray–sphere intersection. Camera at distance D looking at the origin;
  // uv is scaled so the wobbly silhouette maps onto the true limb.
  float D = 3.2;
  float f = R * sqrt(D * D - 1.0);
  vec2 suv = uv * (R / rr);
  vec3 ro = vec3(0.0, 0.0, D);
  vec3 rd = normalize(vec3(suv, -f));
  float b = dot(ro, rd);
  float h = b * b - (dot(ro, ro) - 1.0);
  float inside = 1.0 - smoothstep(rr - aa, rr + aa, r);

  if (h > 0.0) {
    float t = -b - sqrt(h);
    vec3 nv = normalize(ro + t * rd);                       // view frame
    vec3 ne = rotY(rotX(nv, -TILT), VIEW_LON - SPIN * uTime); // planet frame
    float lat = asin(clamp(ne.y, -1.0, 1.0));
    float lon = atan(ne.x, ne.z);
    vec2 tuv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
    vec4 alb = texture2D(uAlbedo, tuv);
    float sea = 1.0 - step(0.75, alb.a);

    // Wash density: uneven flow, granulation (strong on sea), limb pooling.
    float flow = 0.55 + 0.70 * fbm3(ne * 3.0 + 1.3);
    float gran = noise2(px * 0.75) - 0.5;
    float mu = clamp(dot(nv, -rd), 0.0, 1.0);
    float pool = smoothstep(0.55, 0.98, 1.0 - mu);
    float d = 0.62 * flow * (1.0 + gran * (0.20 + 0.25 * sea)) * (1.0 + 0.35 * pool);

    // Clouds: reserved paper (lower density), drifting.
    float c = fbm3(ne * 2.6 + vec3(uTime * 0.012, 0.0, uTime * 0.004));
    float cloud = smoothstep(0.47, 0.60, c);
    d *= 1.0 - 0.85 * cloud;

    vec3 A = absorb(alb.rgb) * d;

    // Real sun: soft, wobbly terminator; night is an indigo glaze.
    float ndl = dot(ne, uSunDir);
    float edge = 0.08 * (fbm3(ne * 7.0) - 0.5);
    float day = smoothstep(-0.10, 0.22, ndl + edge);
    float glaze = (1.0 - day) * (1.05 + 0.25 * fbm3(ne * 4.0 + 9.0));
    A += absorb(NIGHT) * glaze * 0.60;
    // Terminator bloom: a slightly darker damp band where two washes meet.
    A += absorb(NIGHT) * 0.25 * exp(-pow((ndl + edge - 0.05) * 9.0, 2.0));

    // Graphite graticule every 30°, very faint.
    float gl = max(abs(fract(lat / (PI / 6.0)) - 0.5), abs(fract(lon / (PI / 6.0)) - 0.5));
    float grat = (1.0 - smoothstep(0.0, 0.012 / max(mu, 0.25), 0.5 - gl)) * 0.10;
    A += vec3(0.55, 0.55, 0.50) * grat;

    vec3 globe = PAPER * exp(-A);
    col = mix(col, globe, inside);
  }

  // Dried-edge rim: pigment line just inside the silhouette.
  float rim = exp(-pow((r - rr + 0.004) / 0.0035, 2.0));
  col *= exp(-absorb(mix(INK, NIGHT, 0.5)) * rim * (0.16 + 0.14 * noise2(vec2(ang * 30.0, 1.0))));

  col *= grain;
  gl_FragColor = vec4(col, 1.0);
}
