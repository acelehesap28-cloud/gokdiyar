// Turns a catalog species (genome) into a FLUX.2 [klein] 4B prompt. Deterministic; build time only.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const BUILD_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(BUILD_DIR, "../../..");
export const CATALOG_PATH = resolve(REPO_ROOT, "content/species/catalog.v1.json");
export const ART_OUT = resolve(REPO_ROOT, "art-out");

export function loadCatalog() {
  return JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
}

const BODY_PLAN_WORDS = {
  medusa: "bell-shaped drifting medusa-like",
  moth: "moth-like, seen from directly above with wings spread flat,",
  lichen: "fan-shaped lichen-like",
  seed: "drifting winged seed-like",
  reed: "glass-like reed",
  lantern: "glowing spore-lantern",
};

const KIND_WORD = { flora: "plant", fauna: "creature" };

const WEATHER_WORDS = {
  fog: "thick drifting fog",
  rain: "soft steady rain",
  clear_night: "a clear starry night",
};

// Small named-colour table; each hex in the palette maps to its nearest name (RGB distance).
const COLOUR_NAMES = [
  ["white", "#FFFFFF"], ["ivory", "#F4F1E8"], ["pearl white", "#EEF2F6"], ["cream", "#F5E6C0"],
  ["pale gold", "#F2DCA0"], ["honey gold", "#E2B13C"], ["amber", "#D9A441"], ["ochre brown", "#7A5A2B"],
  ["ember orange", "#FF8A4C"], ["coral", "#E8735A"], ["soft peach", "#E9B8A0"],
  ["lavender", "#C9B6E4"], ["pale lilac", "#E6DDF2"], ["dusky violet", "#6B5B95"], ["amethyst", "#8E6CCF"],
  ["mauve grey", "#8C7A9B"], ["deep indigo", "#2E2A4A"], ["midnight blue", "#141634"], ["night navy", "#1C2A55"],
  ["periwinkle", "#B9C4E8"], ["ice blue", "#DDE8FF"], ["sky blue", "#9CC9FF"], ["slate blue", "#5B6E9A"],
  ["steel blue", "#9FB6CC"], ["ocean blue", "#2C7DA0"], ["teal", "#2F8F9D"], ["aqua glow", "#7FE7F0"],
  ["pale aqua", "#BFE6E4"], ["sea green", "#7FC8C2"], ["mint", "#9ED9B0"], ["luminous green", "#56E39F"],
  ["sage", "#B8C2B0"], ["moss green", "#6E9A5B"], ["olive", "#A3A07A"], ["pine green", "#2F4A3A"],
  ["deep teal green", "#24453A"], ["silver grey", "#C8CCD4"], ["mist grey", "#DCE3E8"], ["stone grey", "#9BA8AE"],
  ["slate grey", "#5D6B73"], ["charcoal", "#2F3437"], ["near black", "#141A20"],
];

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colourName(hex) {
  const [r, g, b] = rgb(hex);
  let best = COLOUR_NAMES[0][0];
  let bestD = Infinity;
  for (const [name, h] of COLOUR_NAMES) {
    const [r2, g2, b2] = rgb(h);
    // weighted ("redmean") distance; good enough for picking a word
    const rm = (r + r2) / 2;
    const d = (2 + rm / 256) * (r - r2) ** 2 + 4 * (g - g2) ** 2 + (2 + (255 - rm) / 256) * (b - b2) ** 2;
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
}

function listWords(words) {
  const u = [...new Set(words)];
  if (u.length <= 1) return u.join("");
  return u.slice(0, -1).join(", ") + " and " + u[u.length - 1];
}

export const STYLE_SUFFIX =
  "Shallow depth of field, soft bokeh background, realistic natural light with a quiet magical dreamlike glow, rich colour, highly detailed. Single subject in the upper two thirds, darker lower edge.";
export const NEGATIVE_CLAUSE =
  "No people, no faces, no human-like eyes, no text, no letters, no labels, no frame, no border, no signature.";

export function buildPrompt(s) {
  const body = BODY_PLAN_WORDS[s.bodyPlan];
  const kind = KIND_WORD[s.kind];
  const weather = WEATHER_WORDS[s.weather];
  if (!body || !kind || !weather) throw new Error(`unknown genome field in ${s.id}`);
  const habitat = s.habitat.replace(/-/g, " ");
  const colours = listWords(s.palette.map(colourName));
  return (
    `Close-up nature documentary photograph of a never-before-seen ${body} ${kind}, ` +
    `${s.features.join(", ")}, living in ${habitat} during ${weather}, colours ${colours}. ` +
    `${STYLE_SUFFIX} ${NEGATIVE_CLAUSE}`
  );
}

// CLI: node prompt.js <id>  → prints the prompt (no secrets involved)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  for (const s of loadCatalog().species) if (!id || s.id === id) console.log(`${s.id}\n${buildPrompt(s)}\n`);
}
