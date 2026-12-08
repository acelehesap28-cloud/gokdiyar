// CI guard: every approved species has its plate files, and every committed plate file has provenance.
// Exits 1 with the offending ids/files. No dependencies (runs in CI without npm install).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { REPO_ROOT, loadCatalog } from "./prompt.js";

const PLATES = resolve(REPO_ROOT, "content/species/plates");
const PROVENANCE = resolve(REPO_ROOT, "content/art/provenance.yaml");
const REQUIRED = ["plate.webp", "thumb.webp", "mask.webp"];

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const problems = [];
const catalog = loadCatalog();
for (const s of catalog.species) {
  if (s.art !== "approved") continue;
  const missing = REQUIRED.filter((f) => !existsSync(join(PLATES, s.id, f)));
  if (missing.length) problems.push(`${s.id}: approved but missing plates/${s.id}/{${missing.join(",")}}`);
}

const provenance = readFileSync(PROVENANCE, "utf8");
for (const file of walk(PLATES)) {
  const rel = relative(REPO_ROOT, file).split("\\").join("/");
  if (rel.endsWith("/.gitkeep")) continue;
  if (!provenance.includes(rel)) problems.push(`${rel}: no provenance entry in content/art/provenance.yaml`);
}

if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(`check: ok (${catalog.species.filter((s) => s.art === "approved").length} approved species)`);
