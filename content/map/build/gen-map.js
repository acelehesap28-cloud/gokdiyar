// Mistcoast map generator. Build-time only; the app and server read the committed JSON.
//
// Geometry: axial (q, r) hexes, POINTY-TOP, radius 6 (127 tiles), screen coordinates (y down).
// Pixel centre of a tile on the 1024 px art (copy this formula exactly in Dart/TS):
//   x = origin.x + hexPx * sqrt(3) * (q + r / 2)
//   y = origin.y + hexPx * 1.5 * r
// Tile ids: ring by ring (ring = max(|q|, |r|, |q + r|)); tile 0 is the centre. Inside a ring,
// ids are sorted by the angle of the pixel centre, atan2(y, x) with y pointing DOWN, mapped to
// [0, 2pi). Angle 0 is east and the angle grows clockwise on screen, so the first tile of each
// ring is the one due east of the centre.
// Reveal rule (R4): revealed = {0} + ring 1 + for each find tile t: {t} + neighbours(t).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const RADIUS = 6;
const SIZE = 1024;
const MARGIN = 24;
const START_SEED = 19721;
const SQRT3 = Math.sqrt(3);
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const LAND = ['marsh', 'forest', 'ridge'];
const COLORS = {
  marsh: '#B9A9D6', forest: '#3E7A4A', ridge: '#7C8FA8', sea: '#2F5F8A', camp: '#D9A441',
};

// ---- tiny deterministic noise ----
function hash32(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function valueNoise(x, y, seed, channel) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = smooth(x - x0), fy = smooth(y - y0);
  const s = seed * 31 + channel;
  const v = (i, j) => hash32(x0 + i, y0 + j, s);
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const bot = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return top + (bot - top) * fy;
}

// ---- geometry ----
function rawGrid() {
  const list = [];
  for (let q = -RADIUS; q <= RADIUS; q++) {
    for (let r = -RADIUS; r <= RADIUS; r++) {
      if (Math.abs(q + r) > RADIUS) continue;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      const ang = (Math.atan2(1.5 * r, SQRT3 * (q + r / 2)) + 2 * Math.PI) % (2 * Math.PI);
      list.push({ q, r, ring, ang });
    }
  }
  list.sort((a, b) => a.ring - b.ring || a.ang - b.ang);
  return list.map((t, id) => ({ id, q: t.q, r: t.r, ring: t.ring }));
}
const GRID = rawGrid();
const BY_QR = new Map(GRID.map((t) => [`${t.q},${t.r}`, t.id]));

export function neighbours(id) {
  const t = GRID[id];
  const out = [];
  for (const [dq, dr] of DIRS) {
    const n = BY_QR.get(`${t.q + dq},${t.r + dr}`);
    if (n !== undefined) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

export function layout() {
  // Largest pointy size so every full hex polygon fits: half-width (6.5 * sqrt3 * s) and
  // half-height (6 * 1.5 * s + s = 10 * s) must be <= 512 - 24.
  const room = SIZE / 2 - MARGIN;
  const s = Math.min(room / ((RADIUS + 0.5) * SQRT3), room / (1.5 * RADIUS + 1));
  return { size: SIZE, hexPx: Math.floor(s * 1e4) / 1e4, origin: [SIZE / 2, SIZE / 2], orientation: 'pointy' };
}

export function revealedSet(findTiles) {
  const out = new Set([0, ...neighbours(0)]);
  for (const t of findTiles) {
    out.add(t);
    for (const n of neighbours(t)) out.add(n);
  }
  return out;
}

// ---- biomes ----
function attempt(seed) {
  const t = GRID.map((g) => ({ ...g, biome: g.id === 0 ? 'camp' : null }));
  const cand = t.filter((g) => g.ring >= 5 && g.q < 0);
  const nSea = 8 + Math.floor(hash32(seed, 7, 7) * 7); // 8..14
  const seaScore = (g) => -g.q + 3 * valueNoise(g.q * 0.5, g.r * 0.5, seed, 9) + hash32(g.q, g.r, seed) * 0.01;
  cand.sort((a, b) => seaScore(b) - seaScore(a));
  for (const g of cand.slice(0, nSea)) g.biome = 'sea';
  for (const g of t) {
    if (g.biome) continue;
    const x = g.q + g.r / 2, y = g.r * (SQRT3 / 2);
    let best = -1, pick = 'marsh';
    LAND.forEach((b, i) => {
      const v = valueNoise(x * 0.32 + i * 17.3, y * 0.32 + i * 5.1, seed, i);
      if (v > best) { best = v; pick = b; }
    });
    g.biome = pick;
  }
  return t;
}

function valid(t) {
  const sea = t.filter((g) => g.biome === 'sea');
  if (sea.length < 8 || sea.length > 14) return false;
  const ring1 = new Set(t.filter((g) => g.ring === 1).map((g) => g.biome));
  if (!LAND.every((b) => ring1.has(b))) return false;
  if (!LAND.every((b) => t.filter((g) => g.biome === b).length >= 28)) return false;
  const reach = (start, ok) => {
    const seen = new Set([start]);
    const st = [start];
    while (st.length) for (const n of neighbours(st.pop())) if (ok(t[n]) && !seen.has(n)) { seen.add(n); st.push(n); }
    return seen.size;
  };
  if (reach(0, (g) => g.biome !== 'sea') !== t.length - sea.length) return false;
  return reach(sea[0].id, (g) => g.biome === 'sea') === sea.length; // one contiguous coast
}

let cache;
function build() {
  if (cache) return cache;
  for (let seed = START_SEED; ; seed++) {
    const t = attempt(seed);
    if (valid(t)) { cache = { seed, tiles: t }; return cache; }
  }
}

export function tiles() {
  return build().tiles.map(({ id, q, r, ring, biome }) => ({ id, q, r, ring, biome }));
}

// ---- outputs ----
export function mapJson() {
  const { seed } = build();
  const L = layout();
  const lines = [
    '{',
    '  "version": 1,',
    `  "seed": ${seed},`,
    `  "radius": ${RADIUS},`,
    `  "layout": { "size": ${L.size}, "hexPx": ${L.hexPx}, "origin": [${L.origin[0]}, ${L.origin[1]}], "orientation": "${L.orientation}" },`,
    '  "tiles": [',
    tiles().map((t) => `    { "id": ${t.id}, "q": ${t.q}, "r": ${t.r}, "ring": ${t.ring}, "biome": "${t.biome}" }`).join(',\n'),
    '  ]',
    '}',
  ];
  return lines.join('\n') + '\n';
}

export function fixtureJson() {
  const T = tiles();
  const sea = new Set(T.filter((t) => t.biome === 'sea').map((t) => t.id));
  const land = T.filter((t) => t.biome !== 'sea');
  const ring1 = T.find((t) => t.ring === 1 && t.biome !== 'sea').id;
  const nearSea = T.find((t) => t.ring === 6 && t.biome !== 'sea' && neighbours(t.id).some((n) => sea.has(n))).id;
  const r2 = T.filter((t) => t.ring === 2);
  const a = r2[0].id;
  const b = neighbours(a).find((n) => T[n].ring === 2);
  const many = land.filter((t) => t.id % 7 === 3).map((t) => t.id);
  const cases = [[], [ring1], [nearSea], [a, b], [0], many];
  const body = cases.map((finds) => {
    const rev = [...revealedSet(finds)].sort((x, y) => x - y);
    return `  { "finds": [${finds.join(', ')}], "revealed": [${rev.join(', ')}] }`;
  });
  return '[\n' + body.join(',\n') + '\n]\n';
}

export async function guidePng(path) {
  const { default: sharp } = await import('sharp');
  const L = layout();
  const corner = (i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return [L.hexPx * Math.cos(a), L.hexPx * Math.sin(a)];
  };
  const polys = tiles().map((t) => {
    const cx = L.origin[0] + L.hexPx * SQRT3 * (t.q + t.r / 2);
    const cy = L.origin[1] + L.hexPx * 1.5 * t.r;
    const pts = [0, 1, 2, 3, 4, 5].map((i) => { const [dx, dy] = corner(i); return `${(cx + dx).toFixed(2)},${(cy + dy).toFixed(2)}`; }).join(' ');
    return `<polygon points="${pts}" fill="${COLORS[t.biome]}" stroke="#1b1b1b" stroke-width="2" stroke-linejoin="round"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L.size}" height="${L.size}" viewBox="0 0 ${L.size} ${L.size}"><rect width="${L.size}" height="${L.size}" fill="${COLORS.sea}"/>${polys.join('')}</svg>`;
  mkdirSync(dirname(path), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(path);
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(here, '..', '..', '..');
  mkdirSync(join(here, '..', 'fixtures'), { recursive: true });
  writeFileSync(join(here, '..', 'mistcoast.v1.json'), mapJson());
  writeFileSync(join(here, '..', 'fixtures', 'revealed.v1.json'), fixtureJson());
  await guidePng(join(root, 'art-out', 'map', 'guide.png'));
  const T = tiles();
  const count = (b) => T.filter((t) => t.biome === b).length;
  console.log(`seed ${build().seed}`, Object.fromEntries(['camp', ...LAND, 'sea'].map((b) => [b, count(b)])));
}
