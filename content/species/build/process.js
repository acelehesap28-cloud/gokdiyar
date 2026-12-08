// Turns one candidate JPEG into the app files. No AI involved.
// usage: node process.js <id> <seed>      (one candidate)
//        node process.js --all            (every candidate under art-out/candidates)
// Writes art-out/processed/<id>/<seed>/{plate.webp (768x1024 q80), thumb.webp (256x341 q75), mask.webp (384x512)}.
// Mask: R = normalized local Laplacian variance (3x3 kernel, blurred sigma 6) = in-focus subject;
//       G = luminance above the 80th percentile, blurred sigma 4 = glow; B = 0.
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ART_OUT } from "./prompt.js";

export const PLATE = { w: 768, h: 1024, q: 80 };
export const THUMB = { w: 256, h: 341, q: 75 };
export const MASK = { w: 384, h: 512, q: 90 };

function gaussKernel(sigma) {
  const r = Math.ceil(sigma * 3);
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  return { k, r };
}

export function blur(src, w, h, sigma) {
  const { k, r } = gaussKernel(sigma);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
      tmp[y * w + x] = s;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
      out[y * w + x] = s;
    }
  }
  return out;
}

function percentile(arr, p) {
  const a = Float32Array.from(arr).sort();
  return a[Math.min(a.length - 1, Math.floor(p * a.length))];
}

// lum: Float32Array of luminance 0..1 at w x h. Returns Uint8Array RGB.
export function computeMask(lum, w, h) {
  const lap2 = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (xx, yy) => lum[Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))];
      const l = at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) - 4 * at(x, y);
      lap2[y * w + x] = l * l;
    }
  }
  const sharp6 = blur(lap2, w, h, 6);
  const p99 = Math.sqrt(percentile(sharp6, 0.99)) || 1;

  const p80 = percentile(lum, 0.8);
  let maxL = 0;
  for (const v of lum) if (v > maxL) maxL = v;
  const span = Math.max(1e-6, maxL - p80);
  const glowRaw = new Float32Array(w * h);
  for (let i = 0; i < lum.length; i++) glowRaw[i] = Math.max(0, lum[i] - p80) / span;
  const glow = blur(glowRaw, w, h, 4);
  let gMax = 0;
  for (const v of glow) if (v > gMax) gMax = v;

  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    rgb[i * 3] = Math.round(255 * Math.min(1, Math.sqrt(sharp6[i]) / p99));
    rgb[i * 3 + 1] = Math.round(255 * (gMax > 0 ? glow[i] / gMax : 0));
    rgb[i * 3 + 2] = 0;
  }
  return rgb;
}

export async function processCandidate(id, seed) {
  const src = join(ART_OUT, "candidates", id, `${seed}.jpg`);
  if (!existsSync(src)) throw new Error(`missing candidate ${src}`);
  const dir = join(ART_OUT, "processed", id, String(seed));
  mkdirSync(dir, { recursive: true });
  await sharp(src).resize(PLATE.w, PLATE.h, { fit: "cover" }).webp({ quality: PLATE.q }).toFile(join(dir, "plate.webp"));
  await sharp(src).resize(THUMB.w, THUMB.h, { fit: "cover" }).webp({ quality: THUMB.q }).toFile(join(dir, "thumb.webp"));
  const { data } = await sharp(src).resize(MASK.w, MASK.h, { fit: "cover" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const lum = new Float32Array(MASK.w * MASK.h);
  for (let i = 0; i < lum.length; i++) lum[i] = data[i] / 255;
  const rgb = computeMask(lum, MASK.w, MASK.h);
  await sharp(Buffer.from(rgb), { raw: { width: MASK.w, height: MASK.h, channels: 3 } })
    .webp({ quality: MASK.q })
    .toFile(join(dir, "mask.webp"));
  return dir;
}

async function main() {
  const [a, b] = process.argv.slice(2);
  const todo = [];
  if (a === "--all") {
    const root = join(ART_OUT, "candidates");
    for (const id of existsSync(root) ? readdirSync(root) : []) {
      for (const f of readdirSync(join(root, id))) if (f.endsWith(".jpg")) todo.push([id, f.slice(0, -4)]);
    }
  } else if (a && b) todo.push([a, b]);
  else { console.error("usage: node process.js <id> <seed> | --all"); process.exit(2); }
  for (const [id, seed] of todo) console.log(await processCandidate(id, seed));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
}
