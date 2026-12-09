// PLACEHOLDER world art, until Task 3 paints the real (founder-approved) art.
// Deterministic: running it twice writes the same files. The app hides the map
// and globe buttons while kWorldArtApproved is false, so these never reach a
// player; they exist so the app builds and the screens can be tested.
//
// Writes, under apps/gokdiyar/assets/world/:
//   mistcoast.webp     2048x2048  the map guide, upscaled, washed and grained
//   globe_albedo.webp  2048x1024  equirectangular, seamless at lon +-180
//   globe_height.webp  1024x512   grey height, same continents
//   mist.webp          512x512    tileable soft mist (RGBA) for the map's Low tier
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { guidePng } from './gen-map.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '..', '..', '..', 'apps', 'gokdiyar', 'assets', 'world');
mkdirSync(out, { recursive: true });

// ---- deterministic noise ----
function hash3(x, y, z, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul(s | 0, 0x85ebca77);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const sm = (t) => t * t * (3 - 2 * t);
function noise3(x, y, z, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = sm(x - x0), fy = sm(y - y0), fz = sm(z - z0);
  const l = (a, b, t) => a + (b - a) * t;
  const v = (i, j, k) => hash3(x0 + i, y0 + j, z0 + k, s);
  return l(
    l(l(v(0, 0, 0), v(1, 0, 0), fx), l(v(0, 1, 0), v(1, 1, 0), fx), fy),
    l(l(v(0, 0, 1), v(1, 0, 1), fx), l(v(0, 1, 1), v(1, 1, 1), fx), fy),
    fz,
  );
}
function fbm3(x, y, z, s, oct) {
  let sum = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { sum += a * noise3(x * f, y * f, z * f, s + i); f *= 2.02; a *= 0.5; }
  return sum / (1 - Math.pow(0.5, oct));
}
// 2D noise periodic in both axes (period p lattice cells).
function noiseT(x, y, p, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = sm(x - x0), fy = sm(y - y0);
  const w = (n) => ((n % p) + p) % p;
  const v = (i, j) => hash3(w(x0 + i), w(y0 + j), 0, s);
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const bot = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return top + (bot - top) * fy;
}
function fbmT(x, y, p, s, oct) {
  let sum = 0, a = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) { sum += a * noiseT(x, y, p, s + i); norm += a; x *= 2; y *= 2; p *= 2; a *= 0.5; }
  return sum / norm;
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const sstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// ---- globe: one height field on the unit sphere (seamless, no pole pinch) ----
const MIST_LAT = 40.5, MIST_LON = 29.0;
function unit(latDeg, lonDeg) {
  const la = latDeg * Math.PI / 180, lo = lonDeg * Math.PI / 180;
  // y = north, lon 0 = +z, lon 90E = +x (lib/scene/sun.dart frame)
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}
const MIST = unit(MIST_LAT, MIST_LON);
function heightAt(latDeg, lonDeg) {
  const [x, y, z] = unit(latDeg, lonDeg);
  // domain warp for organic coasts
  const wx = fbm3(x * 1.7 + 11, y * 1.7, z * 1.7, 71, 3) - 0.5;
  const wy = fbm3(x * 1.7, y * 1.7 + 23, z * 1.7, 72, 3) - 0.5;
  let h = fbm3(x * 1.6 + wx * 1.2, y * 1.6 + wy * 1.2, z * 1.6, 41, 6);
  // a coast at Mistcoast: land rises to the east of it, sea to the west
  const d = Math.hypot(x - MIST[0], y - MIST[1], z - MIST[2]);
  h += 0.10 * Math.exp(-(d * d) / 0.02);
  return h;
}
const SEA = 0.535; // ~35 % land for this field

async function globe() {
  const W = 2048, H = 1024;
  const hgt = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const lat = 90 - (j + 0.5) * 180 / H;
    for (let i = 0; i < W; i++) {
      const lon = -180 + (i + 0.5) * 360 / W;
      hgt[j * W + i] = heightAt(lat, lon);
    }
  }
  const rgb = Buffer.alloc(W * H * 3);
  const deep = [14, 34, 66], shallow = [42, 92, 128], shore = [96, 150, 160];
  const marsh = [148, 132, 176], forest = [52, 98, 64], ridge = [112, 126, 146], high = [196, 200, 214];
  for (let j = 0; j < H; j++) {
    const lat = 90 - (j + 0.5) * 180 / H;
    for (let i = 0; i < W; i++) {
      const lon = -180 + (i + 0.5) * 360 / W;
      const h = hgt[j * W + i];
      let c;
      if (h < SEA) {
        const t = sstep(SEA - 0.16, SEA, h);
        c = t < 0.85 ? mix(deep, shallow, t / 0.85) : mix(shallow, shore, (t - 0.85) / 0.15);
      } else {
        const [x, y, z] = unit(lat, lon);
        const moist = fbm3(x * 3 + 5, y * 3, z * 3, 91, 4);
        const e = sstep(SEA, SEA + 0.22, h);
        c = mix(marsh, forest, sstep(0.38, 0.62, moist));
        c = mix(c, ridge, sstep(0.45, 0.8, e));
        c = mix(c, high, sstep(0.8, 1.0, e));
        const g = fbm3(x * 24, y * 24, z * 24, 13, 3) - 0.5; // brush grain
        c = c.map((v) => v * (1 + g * 0.18));
      }
      const k = (j * W + i) * 3;
      rgb[k] = Math.round(Math.min(255, Math.max(0, c[0])));
      rgb[k + 1] = Math.round(Math.min(255, Math.max(0, c[1])));
      rgb[k + 2] = Math.round(Math.min(255, Math.max(0, c[2])));
    }
  }
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 70, effort: 6 }).toFile(join(out, 'globe_albedo.webp'));
  const HW = 1024, HH = 512;
  const grey = Buffer.alloc(HW * HH);
  for (let j = 0; j < HH; j++) {
    for (let i = 0; i < HW; i++) {
      const h = hgt[(j * 2) * W + i * 2];
      grey[j * HW + i] = Math.round(255 * clamp01((h - SEA) / 0.3));
    }
  }
  await sharp(grey, { raw: { width: HW, height: HH, channels: 1 } }).webp({ quality: 70, effort: 6 }).toFile(join(out, 'globe_height.webp'));
}

async function mapArt() {
  const tmp = join(tmpdir(), `gokdiyar-guide-${process.pid}.png`);
  await guidePng(tmp);
  const N = 2048;
  const washed = await sharp(tmp).removeAlpha().resize(N, N, { kernel: 'lanczos3' }).blur(9).raw().toBuffer();
  rmSync(tmp, { force: true });
  const rgb = Buffer.alloc(N * N * 3);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 3;
      const g = fbmT(i / 128, j / 128, 16, 7, 5) - 0.5; // paper and brush grain
      const v = 1 + g * 0.22;
      for (let c = 0; c < 3; c++) rgb[k + c] = Math.round(Math.min(255, Math.max(0, washed[k + c] * v)));
    }
  }
  await sharp(rgb, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 70, effort: 6 }).toFile(join(out, 'mistcoast.webp'));
}

async function mist() {
  const N = 512;
  const px = Buffer.alloc(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const n = fbmT(i / 128, j / 128, 4, 29, 5);
      const k = (j * N + i) * 4;
      px[k] = 222; px[k + 1] = 220; px[k + 2] = 236;
      px[k + 3] = Math.round(255 * (0.55 + 0.45 * sstep(0.25, 0.75, n)));
    }
  }
  await sharp(px, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 70, effort: 6 }).toFile(join(out, 'mist.webp'));
}

await mapArt();
await globe();
await mist();
console.log('placeholder world art written to', out);
