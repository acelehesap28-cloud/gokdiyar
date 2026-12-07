// Gökdiyar — ink-reveal letter page (WebGL1 / GLSL ES 1.00)
//   uText rgba: handwriting raster. a = ink coverage,
//               g = progress along the line (0..1), b = line index * 8 / 255
//   uLines float: number of lines; uProgress float: 0..1 (writing), >1 done
//   uRule vec2: first baseline from top and line height, both in px
//   uResolution vec2
// Fresh ink is darker and spreads a little; it dries lighter (bible §3, §4).
precision highp float;

uniform sampler2D uText;
uniform vec2 uResolution;
uniform float uLines;
uniform float uProgress;
uniform vec2 uRule;     // (y of first baseline from top, line height) in px

const vec3 PAPER = vec3(0.949, 0.941, 0.910);
const vec3 INK = vec3(0.231, 0.165, 0.125);
const vec3 RULE = vec3(0.290, 0.561, 0.722);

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
vec3 absorb(vec3 c) { return -log(clamp(c / PAPER, 0.02, 1.0)); }

float stamp(vec4 t) {
  float line = floor(t.b * 255.0 / 8.0 + 0.5);
  return (line + t.g) / uLines;               // when this pixel gets written
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uResolution;
  vec2 tuv = vec2(uv.x, 1.0 - uv.y);
  vec2 texel = 1.0 / uResolution;

  vec4 t = texture2D(uText, tuv);
  float jitter = (noise2(px * 0.5) - 0.5) * 0.003;
  float when = stamp(t);
  float written = smoothstep(when - 0.0015, when + 0.0015, uProgress + jitter);
  float age = clamp((uProgress - when) * uLines * 1.5, 0.0, 1.0);   // 0 wet → 1 dry

  // Bleed: wet ink spreads into the fibres for a moment.
  float spread = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    vec4 s = texture2D(uText, tuv + vec2(cos(a), sin(a)) * 1.8 * texel);
    float sw = smoothstep(stamp(s) - 0.0015, stamp(s) + 0.0015, uProgress);
    spread += s.a * sw;
  }
  spread /= 8.0;

  float density = t.a * written * mix(1.55, 1.05, age) * (0.88 + 0.24 * noise2(px * 0.08));
  density += spread * mix(0.35, 0.10, age);

  // Notebook paper: faint blue rules, a damp stain near one corner.
  float yTop = uResolution.y - px.y - uRule.x - 0.18 * uRule.y;
  float ruleY = mod(yTop + 0.5 * uRule.y, uRule.y) - 0.5 * uRule.y;
  float rule = (1.0 - smoothstep(0.0, 1.4, abs(ruleY))) * 0.10 * step(-0.6 * uRule.y, yTop);
  float stain = (1.0 - smoothstep(0.0, 0.55, length((uv - vec2(0.92, 0.08)) * vec2(1.0, 1.4)))) *
                (0.06 + 0.05 * noise2(uv * 12.0));

  vec3 col = PAPER * exp(-absorb(RULE) * rule - vec3(0.10, 0.13, 0.20) * stain);
  col *= exp(-absorb(INK) * density);
  col *= 0.96 + 0.03 * noise2(px * 0.5) + 0.01 * noise2(vec2(px.x * 0.03, px.y * 0.2));
  gl_FragColor = vec4(col, 1.0);
}
