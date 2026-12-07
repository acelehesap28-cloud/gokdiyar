// Gökdiyar — watercolor post-process for species plates (WebGL1 / GLSL ES 1.00)
// Input: two rasterised SVG layers of the same size.
//   uFill  rgba: flat pigment fills (rgb = pigment colour, a = coverage)
//   uLine  rgba: sepia ink lines (a = coverage)
//   uResolution vec2, uSeed float (changes the hand: wobble, blooms, flow)
// Paint model follows content/art/art-bible.md §3 (hot-press paper).
precision highp float;

uniform sampler2D uFill;
uniform sampler2D uLine;
uniform vec2 uResolution;
uniform float uSeed;

const vec3 PAPER = vec3(0.953, 0.949, 0.929);
const vec3 INK = vec3(0.231, 0.165, 0.125);   // #3B2A20

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}
vec3 absorb(vec3 c) { return -log(clamp(c / PAPER, 0.02, 1.0)); }

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uResolution;
  vec2 tuv = vec2(uv.x, 1.0 - uv.y);           // canvas rows are top-down
  vec2 texel = 1.0 / uResolution;
  float scale = uResolution.x / 600.0;          // plate is authored at 600 px wide
  vec2 so = vec2(uSeed * 17.31, uSeed * 5.77);

  // Hand wobble: fills move more than ink (ink is laid over a dried wash).
  vec2 wob = (vec2(noise2(uv * 9.0 + so), noise2(uv * 9.0 + so + 13.0)) - 0.5) * 7.0 * texel * scale
           + (vec2(noise2(uv * 2.5 + so + 4.0), noise2(uv * 2.5 + so + 21.0)) - 0.5) * 10.0 * texel * scale;
  vec4 fill = texture2D(uFill, tuv + wob);
  // Wet-in-wet: blend with a soft neighbourhood so edges feather irregularly.
  vec4 soft = vec4(0.0);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982 + 0.3;
    vec4 q = texture2D(uFill, tuv + wob + vec2(cos(a), sin(a)) * 3.0 * scale * texel);
    soft += vec4(q.rgb * q.a, q.a);
  }
  soft /= 8.0;
  float wet = smoothstep(0.35, 0.75, noise2(uv * 6.0 + so + 2.0));
  if (soft.a > 0.001) fill.rgb = mix(fill.a > 0.001 ? fill.rgb : soft.rgb / soft.a, soft.rgb / soft.a, 0.5 * wet);
  fill.a = mix(fill.a, soft.a, 0.6 * wet);

  // Edge darkening: coverage minus a ring-blurred coverage (pigment pools at the dry edge).
  float ring = 0.0;
  float rad = 10.0 * scale;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5235988;
    ring += texture2D(uFill, tuv + wob + vec2(cos(a), sin(a)) * rad * texel).a;
  }
  ring /= 12.0;
  float edge = clamp(fill.a - ring, 0.0, 1.0);

  // Uneven flow, granulation and back-run blooms.
  float flow = 0.45 + 0.95 * fbm2(uv * 3.0 + so);
  float gran = noise2(px * 0.8) - 0.5;
  float bloomN = fbm2(uv * 7.0 + so * 1.7);
  float bloom = smoothstep(0.60, 0.66, bloomN) - smoothstep(0.66, 0.80, bloomN) * 0.9;
  float d = 0.70 * fill.a * flow * (1.0 + 0.30 * gran);
  d *= 1.0 + 3.4 * edge;
  d *= 1.0 + 0.35 * bloom;                      // cauliflower ring, lighter centre

  vec3 col = PAPER * exp(-absorb(fill.rgb) * d);

  // Ink: slight wobble, density varies along the stroke, small feathering halo.
  vec2 lwob = wob * 0.35;
  float ink = texture2D(uLine, tuv + lwob).a;
  float feather = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0471976;
    feather += texture2D(uLine, tuv + lwob + vec2(cos(a), sin(a)) * 1.6 * scale * texel).a;
  }
  feather /= 6.0;
  float inkD = ink * (0.85 + 0.30 * noise2(px * 0.06 + so)) * 1.7 + feather * 0.12;
  col *= exp(-absorb(INK) * inkD);

  // Paper tooth on everything (hot press: fine and soft).
  float grain = 0.965 + 0.025 * noise2(px * 0.6) + 0.01 * noise2(px * 0.05 + 3.0);
  col *= grain;
  gl_FragColor = vec4(col, 1.0);
}
