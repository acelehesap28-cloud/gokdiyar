#version 460 core
// Gökdiyar planet globe (plan 1E Task 5). A perspective ray–sphere over the
// painted equirectangular albedo (longitude sampled with wrap, poles above
// |lat| 78° fading into painted ice), height-map relief, the real UTC sun with a
// soft ~6° terminator, a violet night with a faint bioluminescent coast glow at
// Mistcoast, a thin magical atmosphere, a slow star field and the camp cities'
// sky echoes (the Mirror). uLow = 1: one noise octave, no relief, still echoes.
#include <flutter/runtime_effect.glsl>
precision highp float;

// Uniform order is the Dart setFloat order (globe_view.dart, globeUniforms).
uniform vec2 uSize;     // 0-1 target pixels
uniform float uTime;    // 2 seconds
uniform float uYaw;     // 3 longitude facing the camera, radians
uniform float uPitch;   // 4 latitude facing the camera, radians
uniform float uRadius;  // 5 disk radius, target pixels
uniform vec2 uCenter;   // 6-7 disk centre, target pixels
uniform vec3 uSun;      // 8-10 unit vector to the sun, planet frame
uniform float uLow;     // 11
uniform float uHasMine; // 12
uniform vec3 uMine;     // 13-15 the player's camp city, planet frame
uniform vec4 uE0;       // 16.. echoes: xyz unit vector, w look (0 none, 1 fog, 2 rain, 3 clear night)
uniform vec4 uE1;
uniform vec4 uE2;
uniform vec4 uE3;
uniform vec4 uE4;
uniform vec4 uE5;
uniform vec4 uE6;
uniform vec4 uE7;
uniform vec4 uE8;
uniform vec4 uE9;
uniform vec4 uE10;
uniform vec4 uE11;
uniform vec4 uE12;
uniform vec4 uE13;
uniform vec4 uE14;
uniform vec4 uE15;
uniform sampler2D uAlbedo; // sampler 0, 2:1 equirectangular
uniform sampler2D uHeight; // sampler 1, grey, 0 = sea

out vec4 fragColor;

const float PI = 3.14159265;
const float TAU = 6.2831853;
const float CAM = 3.2;                               // camera distance, planet radii
const vec3 MIST = vec3(0.36865, 0.64945, 0.66506);   // 40.5N 29.0E

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), u.x);
  float b = mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x);
  float c = mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x);
  float d = mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
// Three octaves, or one on Low.
float fbm3(vec3 p) {
  float s = 0.5 * noise3(p);
  if (uLow < 0.5) {
    s += 0.25 * noise3(p * 2.03 + 7.1);
    s += 0.125 * noise3(p * 4.11 + 3.7);
    s /= 0.875;
  } else {
    s /= 0.5;
  }
  return s;
}

vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
// view frame (x right, y up, z to the viewer) -> planet frame (y north, lon 0 = +z, lon 90E = +x)
vec3 toPlanet(vec3 v) { return rotY(rotX(v, -uPitch), uYaw); }
vec3 toView(vec3 p) { return rotX(rotY(p, -uYaw), uPitch); }

vec2 equirect(vec3 n) {
  float lon = atan(n.x, n.z);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  // fract wraps the longitude: the art is seamless at +-180
  return vec2(fract(lon / TAU + 0.5), clamp(0.5 - lat / PI, 0.0005, 0.9995));
}

// One sky echo on the surface. e.xyz: city direction; e.w: look.
vec4 echo(vec3 n, vec4 e, float t) {
  vec4 o = vec4(0.0);
  if (e.w > 0.5) {
    float cosd = dot(n, e.xyz);
    float x = (1.0 - cosd) / (1.0 - cos(0.075)); // 0 at the city, 1 at ~4.3 degrees
    if (x < 1.6) {
      float fall = 1.0 - smoothstep(0.25, 1.5, x);
      vec3 q = n * 38.0;
      if (e.w < 1.5) {
        // fog: a drifting pale veil
        float v = fbm3(q + vec3(t * 0.05, 0.0, t * 0.03));
        o = vec4(vec3(0.88, 0.87, 0.95), fall * smoothstep(0.35, 0.75, v) * 0.55);
      } else if (e.w < 2.5) {
        // rain: a slow grey swirl around the city
        vec3 r = n - e.xyz * cosd;
        float ang = atan(dot(r, cross(e.xyz, vec3(0.0, 1.0, 0.0))), dot(r, vec3(0.0, 1.0, 0.0)) + 1e-4);
        float sw = 0.5 + 0.5 * sin(ang * 3.0 + x * 9.0 - t * 0.6);
        o = vec4(vec3(0.55, 0.58, 0.64), fall * sw * 0.45);
      } else {
        // clear night: a few twinkles
        vec3 cell = floor(n * 260.0);
        float h = hash13(cell);
        float tw = step(0.93, h) * (0.5 + 0.5 * sin(t * (1.0 + 2.0 * h) + h * 60.0));
        o = vec4(vec3(1.0, 0.97, 0.86), fall * tw * 0.85);
      }
    }
  }
  return o;
}

vec3 over(vec3 c, vec4 e) { return mix(c, e.rgb, clamp(e.a, 0.0, 1.0)); }

vec3 stars(vec2 frag, float t) {
  vec2 p = frag / max(uSize.y, 1.0) * 160.0 + vec2(uYaw * 18.0 + t * 0.05, -uPitch * 18.0);
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  float h = hash12(cell);
  vec2 jit = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5;
  float d = length(f - jit * 0.6);
  float on = step(0.965, h);
  float tw = 0.65 + 0.35 * sin(t * (0.6 + h * 1.4) + h * 40.0);
  float b = on * smoothstep(0.16, 0.0, d) * tw * (0.35 + 0.65 * fract(h * 17.0));
  vec3 tint = mix(vec3(0.80, 0.84, 1.0), vec3(1.0, 0.90, 0.80), fract(h * 31.0));
  // a faint violet nebula wash
  float neb = noise3(vec3(p * 0.035, 1.7)) * noise3(vec3(p * 0.07, 4.2));
  return tint * b + vec3(0.10, 0.06, 0.18) * neb * 0.6;
}

void main() {
  vec2 frag = FlutterFragCoord().xy;
  vec2 uv = (frag - uCenter) / uRadius;
  uv.y = -uv.y;
  float k = 1.0 / sqrt(CAM * CAM - 1.0);
  vec3 o = vec3(0.0, 0.0, CAM);
  vec3 d = normalize(vec3(uv * k, -1.0));
  float b = dot(o, d);
  float c = CAM * CAM - 1.0;
  float h = b * b - c;
  float tEcho = uLow > 0.5 ? 0.0 : uTime;
  vec3 sunV = toView(uSun);

  vec3 col = vec3(0.012, 0.014, 0.035) + stars(frag, uTime);

  // Atmosphere halo just outside the limb, brighter on the sunlit side.
  float rho = sqrt(max(CAM * CAM - b * b, 0.0));
  if (rho > 1.0) {
    vec3 closest = normalize(o + d * (-b));
    float lit = smoothstep(-0.35, 0.6, dot(closest, sunV));
    float halo = exp(-(rho - 1.0) / 0.022) * (0.25 + 0.75 * lit);
    col = mix(col, vec3(0.45, 0.62, 1.0), clamp(halo * 0.85, 0.0, 1.0));
    col += vec3(0.55, 0.35, 0.85) * exp(-(rho - 1.0) / 0.06) * 0.10;
  }

  if (h > 0.0) {
    float tt = -b - sqrt(h);
    vec3 nv = normalize(o + d * tt);
    vec3 n = toPlanet(nv);
    vec3 viewP = toPlanet(-d);
    vec2 st = equirect(n);
    vec3 alb = texture(uAlbedo, st).rgb;
    float hg = texture(uHeight, st).r;
    float lat = asin(clamp(n.y, -1.0, 1.0));

    // Relief: the height gradient tilts the shading normal (land only).
    vec3 ns = n;
    if (uLow < 0.5) {
      vec2 px = vec2(1.0 / 1024.0, 1.0 / 512.0);
      float hE = texture(uHeight, vec2(fract(st.x + px.x), st.y)).r;
      float hW = texture(uHeight, vec2(fract(st.x - px.x), st.y)).r;
      float hN = texture(uHeight, vec2(st.x, st.y - px.y)).r;
      float hS = texture(uHeight, vec2(st.x, st.y + px.y)).r;
      float lon = atan(n.x, n.z);
      vec3 east = vec3(cos(lon), 0.0, -sin(lon));
      vec3 north = vec3(-sin(lat) * sin(lon), cos(lat), -sin(lat) * cos(lon));
      ns = normalize(n - 1.6 * ((hE - hW) * east + (hN - hS) * north));
    }

    // Poles: above |lat| 78 deg the painted albedo gives way to ice (no pinch). The relief fades
    // with it: equirect height taps converge at the poles and would draw radial streaks.
    float ice = smoothstep(radians(76.0), radians(80.0), abs(lat));
    ns = normalize(mix(ns, n, ice));
    if (ice > 0.0) {
      vec3 iceC = mix(vec3(0.80, 0.84, 0.92), vec3(0.96, 0.97, 1.0), fbm3(n * 9.0));
      alb = mix(alb, iceC, ice);
    }

    // Thin clouds drifting very slowly with the weather of the world.
    float cl = fbm3(rotY(n, uTime * 0.004) * 3.2 + vec3(0.0, 0.0, uTime * 0.002));
    float cloud = smoothstep(0.58, 0.82, cl) * 0.55;

    float mu = dot(n, uSun);
    float day = smoothstep(-0.105, 0.105, mu); // ~6 deg twilight band
    float lam = clamp(dot(ns, uSun), 0.0, 1.0);
    vec3 dayC = alb * (0.30 + 0.90 * lam);
    // sea glint
    float sea = 1.0 - smoothstep(0.0, 0.02, hg);
    float spec = pow(max(dot(reflect(-uSun, n), viewP), 0.0), 48.0) * sea * (1.0 - ice);
    dayC += vec3(1.0, 0.92, 0.78) * spec * 0.45;
    dayC = mix(dayC, vec3(0.97, 0.97, 1.0) * (0.35 + 0.75 * lam), cloud);
    // night: a deep violet, a little of the painting still readable
    vec3 nightC = alb * vec3(0.09, 0.08, 0.19) + vec3(0.010, 0.008, 0.030);
    nightC = mix(nightC, vec3(0.10, 0.10, 0.17), cloud * 0.5);
    // the warm-to-violet band at the terminator
    float band = exp(-pow(mu / 0.075, 2.0));
    vec3 sp = mix(nightC, dayC, day);
    sp += alb * vec3(0.55, 0.22, 0.10) * band * 0.55 + vec3(0.06, 0.02, 0.07) * band;

    // Bioluminescent coast glow at Mistcoast, only in the dark.
    float dm = 1.0 - dot(n, MIST);
    float nearM = exp(-dm / 0.006);
    float coast = smoothstep(0.0, 0.03, hg) * (1.0 - smoothstep(0.03, 0.16, hg));
    float pulse = 0.75 + 0.25 * sin(tEcho * 0.5 + hash13(floor(n * 400.0)) * 6.0);
    sp += vec3(0.30, 0.85, 0.95) * nearM * coast * (1.0 - day) * pulse * 0.55;
    sp += vec3(0.45, 0.30, 0.90) * nearM * (1.0 - day) * 0.05;

    // Sky echoes.
    sp = over(sp, echo(n, uE0, tEcho));
    sp = over(sp, echo(n, uE1, tEcho));
    sp = over(sp, echo(n, uE2, tEcho));
    sp = over(sp, echo(n, uE3, tEcho));
    sp = over(sp, echo(n, uE4, tEcho));
    sp = over(sp, echo(n, uE5, tEcho));
    sp = over(sp, echo(n, uE6, tEcho));
    sp = over(sp, echo(n, uE7, tEcho));
    sp = over(sp, echo(n, uE8, tEcho));
    sp = over(sp, echo(n, uE9, tEcho));
    sp = over(sp, echo(n, uE10, tEcho));
    sp = over(sp, echo(n, uE11, tEcho));
    sp = over(sp, echo(n, uE12, tEcho));
    sp = over(sp, echo(n, uE13, tEcho));
    sp = over(sp, echo(n, uE14, tEcho));
    sp = over(sp, echo(n, uE15, tEcho));

    // The player's echo: a faint golden thread along the great circle to Mistcoast.
    if (uHasMine > 0.5) {
      vec3 ax = cross(uMine, MIST);
      float axl = length(ax);
      if (axl > 1e-4) {
        ax /= axl;
        float off = abs(dot(n, ax));
        float inside = step(0.0, dot(cross(uMine, n), ax)) * step(0.0, dot(cross(n, MIST), ax));
        float along = acos(clamp(dot(n, uMine), -1.0, 1.0)) / max(acos(clamp(dot(uMine, MIST), -1.0, 1.0)), 1e-3);
        float flow = 0.6 + 0.4 * sin(along * 12.0 - tEcho * 0.8);
        float thread = exp(-pow(off / 0.0035, 2.0)) * inside * flow;
        sp += vec3(1.0, 0.82, 0.48) * thread * 0.45;
      }
    }

    // Atmosphere on the disk: a thin rim of magical blue, sunlit side brighter.
    float fres = pow(1.0 - max(dot(nv, -d), 0.0), 3.0);
    sp += vec3(0.38, 0.55, 1.0) * fres * (0.18 + 0.62 * day);
    sp += vec3(0.50, 0.30, 0.85) * fres * (1.0 - day) * 0.12;

    // soft antialiased limb
    float edge = smoothstep(0.0, 0.004, h);
    col = mix(col, sp, edge);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
