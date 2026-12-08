import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPrompt, loadCatalog, NEGATIVE_CLAUSE } from "./prompt.js";

const catalog = loadCatalog();

test("catalog has 36 species", () => {
  assert.equal(catalog.species.length, 36);
});

test("every prompt carries the negative clause", () => {
  for (const s of catalog.species) {
    const p = buildPrompt(s);
    assert.ok(p.includes("No people, no faces"), s.id);
    assert.ok(p.includes("no text"), s.id);
    assert.ok(p.endsWith(NEGATIVE_CLAUSE), s.id);
  }
});

test("no plate/specimen/illustration/chart/label words outside the negative clause", () => {
  for (const s of catalog.species) {
    const p = buildPrompt(s);
    const body = p.slice(0, p.length - NEGATIVE_CLAUSE.length);
    assert.doesNotMatch(body, /\b(plate|specimen|illustration|chart|label)\b/i, s.id);
  }
});

test("deterministic", () => {
  for (const s of catalog.species) assert.equal(buildPrompt(s), buildPrompt(structuredClone(s)), s.id);
});

test("shorter than 900 characters", () => {
  for (const s of catalog.species) assert.ok(buildPrompt(s).length < 900, `${s.id}: ${buildPrompt(s).length}`);
});

test("opens with the documentary template and names colours, not hex codes", () => {
  const s = catalog.species[0];
  const p = buildPrompt(s);
  assert.match(p, /^Close-up nature documentary photograph of a never-before-seen /);
  assert.doesNotMatch(p, /#[0-9a-f]{6}/i);
  assert.ok(p.includes(s.features[0]));
});
