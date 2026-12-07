// Gökdiyar style v2 — "Yağlı Boya": second pass over the Işıltı scene.
// Kuwahara filter (4 quadrants) turns the render into flat brush dabs,
// then canvas weave and a light saturation lift. Standalone (no common.glsl).
precision highp float;

uniform sampler2D uScene;
uniform vec2 uResolution;   // output size in px
uniform vec2 uSceneSize;    // scene texture size in px
uniform float uTime;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}

const int R = 4;

void quad(vec2 uv, vec2 texel, vec2 dir, inout vec3 bestMean, inout float bestVar) {
  vec3 m = vec3(0.0), m2 = vec3(0.0);
  for (int j = 0; j <= R; j++) {
    for (int i = 0; i <= R; i++) {
      vec3 c = texture2D(uScene, uv + vec2(float(i), float(j)) * dir * texel).rgb;
      m += c; m2 += c * c;
    }
  }
  float n = float((R + 1) * (R + 1));
  m /= n;
  vec3 v = abs(m2 / n - m * m);
  float s = v.r + v.g + v.b;
  if (s < bestVar) { bestVar = s; bestMean = m; }
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 texel = 1.0 / uSceneSize;
  // brush direction wobble: dabs lean with a slow flow field
  float a = noise2(uv * 6.0) * 6.2832;
  vec2 j = vec2(cos(a), sin(a)) * 0.6 * texel;
  vec3 best = vec3(0.0); float bv = 1e9;
  quad(uv + j, texel, vec2(-1.0, -1.0), best, bv);
  quad(uv + j, texel, vec2( 1.0, -1.0), best, bv);
  quad(uv + j, texel, vec2(-1.0,  1.0), best, bv);
  quad(uv + j, texel, vec2( 1.0,  1.0), best, bv);
  vec3 col = best;
  // saturation lift
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, 1.18);
  // canvas weave + impasto light from the upper left
  vec2 px = gl_FragCoord.xy;
  float weave = sin(px.x * 1.9) * sin(px.y * 1.9) * 0.5 + 0.5;
  float imp = noise2(px * 0.35) - noise2(px * 0.35 + vec2(0.6, -0.6));
  col *= 0.94 + 0.05 * weave + 0.06 * imp;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
