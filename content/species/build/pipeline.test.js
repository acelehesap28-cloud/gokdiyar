// Pure parts of the pipeline (no sharp, no network): runs in CI without npm install.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isQuotaError } from "./gen-plates.js";
import { insertAsset, provenanceEntry, setArtApproved } from "./import-approved.js";
import { CATALOG_PATH, loadCatalog } from "./prompt.js";

test("quota errors stop the run (exit 3), other errors do not", () => {
  assert.equal(isQuotaError(429, ""), true);
  assert.equal(isQuotaError(400, '[{"code":4006,"message":"you have used up your daily free allocation of 10,000 neurons"}]'), true);
  assert.equal(isQuotaError(500, "Capacity temporarily exceeded"), true);
  assert.equal(isQuotaError(400, '[{"code":5006,"message":"Input prompt contains NSFW content"}]'), false);
});

test("setArtApproved flips only the named species and keeps formatting", () => {
  const text = readFileSync(CATALOG_PATH, "utf8");
  const id = loadCatalog().species[1].id;
  const out = setArtApproved(text, id);
  const parsed = JSON.parse(out);
  for (const s of parsed.species) assert.equal(s.art, s.id === id ? "approved" : loadCatalog().species.find((x) => x.id === s.id).art);
  assert.equal(out.length, text.length + "approved".length - "draft".length);
});

test("provenance entries go before open_risks", () => {
  const s = loadCatalog().species[0];
  const entry = provenanceEntry(s, s.promptSeed, [`content/species/plates/${s.id}/plate.webp`], "2026-12-09");
  assert.match(entry, new RegExp(`^  - id: species-${s.id}\\n`));
  assert.ok(entry.includes("@cf/black-forest-labs/flux-2-klein-4b"), entry); // founder's pick, 8 Dec 2026
  assert.ok(!entry.includes("steps"), entry); // klein is distilled: no steps parameter
  assert.ok(entry.includes("FLUX.2 [klein] 4B"), entry); // the licence names the model actually used
  assert.ok(!/FLUX\.2 \[?dev\]?/.test(entry), entry);
  const yaml = "assets:\n  - id: a\n    kind: font\nopen_risks:\n  - id: r\n";
  const out = insertAsset(yaml, entry);
  assert.ok(out.indexOf(`species-${s.id}`) < out.indexOf("open_risks:"));
  assert.equal(insertAsset("assets:\n  - id: a\n", entry), "assets:\n  - id: a\n" + entry);
});
