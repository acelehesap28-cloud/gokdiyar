// Imports founder-approved plates (content/species/approvals.json) into content/species/plates/<id>/,
// sets catalog art "approved" and appends a provenance entry. Idempotent: an id that already has a
// provenance entry is skipped. Refuses a seed that art-out/precheck.json marked as reject (art bible §8).
// usage: node import-approved.js
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ART_OUT, CATALOG_PATH, REPO_ROOT, buildPrompt, loadCatalog } from "./prompt.js";
import { HEIGHT, MODEL, STEPS, WIDTH } from "./gen-plates.js";

const APPROVALS = resolve(REPO_ROOT, "content/species/approvals.json");
const PROVENANCE = resolve(REPO_ROOT, "content/art/provenance.yaml");
const PLATES_REL = "content/species/plates";
const LICENCE =
  "Generated output; FLUX.2 [klein] 4B model terms via Cloudflare partner model (https://bfl.ai/legal/terms-of-service) — commercial-use terms to be re-checked before launch";

// Sets "art": "approved" on one species in the catalog text, keeping the file's own formatting.
export function setArtApproved(text, id) {
  const at = text.indexOf(`"id": "${id}"`);
  if (at < 0) throw new Error(`catalog has no ${id}`);
  const next = text.indexOf(`"id": "`, at + 1);
  const end = next < 0 ? text.length : next;
  const seg = text.slice(at, end);
  const re = /"art":\s*"(draft|approved|rejected)"/;
  if (!re.test(seg)) throw new Error(`catalog entry ${id} has no art field`);
  return text.slice(0, at) + seg.replace(re, '"art": "approved"') + text.slice(end);
}

const yq = (s) => JSON.stringify(s); // JSON strings are valid YAML double-quoted scalars

export function provenanceEntry(s, seed, files, approvedOn) {
  return [
    `  - id: species-${s.id}`,
    `    kind: image`,
    `    files: [${files.join(", ")}]`,
    `    generator: ${yq(`${MODEL} on Cloudflare Workers AI (free tier), seed ${seed}, ${WIDTH}x${HEIGHT}${STEPS ? `, steps ${STEPS}` : ""}`)}`,
    `    prompt: ${yq(buildPrompt(s))}`,
    `    prompt_script: content/species/build/prompt.js`,
    `    mask_method: "sharpness+luminance (no AI)"`,
    `    approved_by: founder`,
    `    approved_on: ${approvedOn}`,
    `    licence: ${yq(LICENCE)}`,
    `    checks: [no faces, no text, no signature]`,
    "",
  ].join("\n");
}

// New asset entries go at the end of the `assets:` list, i.e. before the top-level `open_risks:` key.
export function insertAsset(yaml, entry) {
  const at = yaml.search(/^open_risks:/m);
  if (at < 0) return (yaml.endsWith("\n") ? yaml : yaml + "\n") + entry;
  return yaml.slice(0, at) + entry + "\n" + yaml.slice(at);
}

function main() {
  const approvals = JSON.parse(readFileSync(APPROVALS, "utf8"));
  let precheck = {};
  try { precheck = JSON.parse(readFileSync(join(ART_OUT, "precheck.json"), "utf8")); } catch { /* none */ }
  const catalog = loadCatalog();
  let catalogText = readFileSync(CATALOG_PATH, "utf8");
  let provenance = readFileSync(PROVENANCE, "utf8");
  const imported = [];
  for (const [id, a] of Object.entries(approvals)) {
    if (a.decision !== "approved") continue;
    const s = catalog.species.find((x) => x.id === id);
    if (!s) throw new Error(`approvals.json names unknown species ${id}`);
    if (provenance.includes(`id: species-${id}\n`)) continue;
    const pc = precheck[id]?.[String(a.seed)];
    if (pc && pc !== "ok") throw new Error(`${id} seed ${a.seed} failed the on-sight check (${pc}); art bible §8 forbids approving it`);
    const src = join(ART_OUT, "processed", id, String(a.seed));
    const master = join(ART_OUT, "candidates", id, `${a.seed}.jpg`);
    for (const f of ["plate.webp", "thumb.webp", "mask.webp"]) if (!existsSync(join(src, f))) throw new Error(`missing ${join(src, f)}; run process.js ${id} ${a.seed}`);
    if (!existsSync(master)) throw new Error(`missing master ${master}`);
    const dest = resolve(REPO_ROOT, PLATES_REL, id);
    mkdirSync(dest, { recursive: true });
    for (const f of ["plate.webp", "thumb.webp", "mask.webp"]) copyFileSync(join(src, f), join(dest, f));
    copyFileSync(master, join(dest, "master.jpg"));
    const files = ["plate.webp", "thumb.webp", "mask.webp", "master.jpg"].map((f) => `${PLATES_REL}/${id}/${f}`);
    catalogText = setArtApproved(catalogText, id);
    const entry = provenanceEntry(s, a.seed, files, a.date);
    provenance = insertAsset(provenance, entry);
    imported.push(id);
  }
  if (imported.length) {
    writeFileSync(CATALOG_PATH, catalogText);
    writeFileSync(PROVENANCE, provenance);
  }
  console.log(imported.length ? `imported: ${imported.join(" ")}` : "nothing new to import");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { console.error(String(e?.message ?? e)); process.exit(1); }
}
