import { describe, expect, it } from "vitest";
import raw from "../../../content/species/catalog.v1.json";
import blockTr from "../../../content/moderation/blocklist.tr.txt?raw";
import blockEn from "../../../content/moderation/blocklist.en.txt?raw";
import { GAME } from "../../src/game/config";
import { APPROVED, CATALOG, CatalogSchema, speciesById, surveyCategoryOf } from "../../src/game/species";

const WEATHERS = ["fog", "rain", "clear_night"] as const;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
// Mirrors apps/gokdiyar/lib/story/banned.dart (pressure + face wording) for catalog prose.
const BANNED = [
  /(?<!\p{L})(?:kaybet|kaybed|acele|kaçır|streak|hurry|gözleri)/iu,
  /(?<!\p{L})(?:seri|seriyi|serisi|son şans|lose|losing|last chance|miss out|expire|expires|yüzü|yüzünü|yüzünde|yüzüne)(?!\p{L})/iu,
  // no gambling wording either (04 §481); "zar" alone is also "membrane", so only the phrase
  /(?<!\p{L})(?:kumar|zar at|piyango|ikramiye|jackpot|gambl|dice|lottery|casino|slot|bahis)/iu,
];
const entries = (txt: string) => txt.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

describe("species catalog v1", () => {
  it("36 species with unique ids", () => {
    expect(CATALOG).toHaveLength(36);
    expect(new Set(CATALOG.map((s) => s.id)).size).toBe(36);
  });

  it("each live weather: 12 species, 6/4/2 by rarity, 6 flora and 6 fauna", () => {
    for (const w of WEATHERS) {
      const ws = CATALOG.filter((s) => s.weather === w);
      expect(ws, w).toHaveLength(12);
      expect(ws.filter((s) => s.rarity === "common"), w).toHaveLength(6);
      expect(ws.filter((s) => s.rarity === "uncommon"), w).toHaveLength(4);
      expect(ws.filter((s) => s.rarity === "rare"), w).toHaveLength(2);
      expect(ws.filter((s) => s.kind === "flora"), w).toHaveLength(6);
      expect(ws.filter((s) => s.kind === "fauna"), w).toHaveLength(6);
    }
  });

  it("five epithets each; morphemes are [a-z] only", () => {
    const m = CatalogSchema.parse(raw).morphemes;
    for (const s of CATALOG) {
      expect(s.epithets, s.id).toHaveLength(5);
      for (const e of s.epithets) expect(e, s.id).toMatch(/^[a-z]+$/);
    }
    for (const list of [...Object.values(m.genus), m.epithet, m.fallbackEpithet]) {
      expect(list.length).toBeGreaterThan(0);
      for (const e of list) expect(e).toMatch(/^[a-z]+$/);
    }
  });

  it("notes are ≤ 40 words, prose has no pressure, face or gambling wording", () => {
    for (const s of CATALOG) {
      for (const lang of ["tr", "en"] as const) {
        const t = s.text[lang];
        expect(words(t.note), `${s.id} ${lang}`).toBeLessThanOrEqual(40);
        for (const txt of [t.note, t.habitat]) for (const r of BANNED) expect(txt, `${s.id} ${lang}`).not.toMatch(r);
      }
      expect(s.text.tr.note).not.toBe(s.text.en.note);
    }
  });

  it("everything starts as draft art", () => {
    for (const s of CATALOG) expect(s.art, s.id).toBe("draft");
  });

  it("surveyCategoryOf: flora → botanical, fauna → species", () => {
    for (const s of CATALOG) expect(surveyCategoryOf(s)).toBe(s.kind === "flora" ? "botanical" : "species");
  });

  it("APPROVED holds only approved entries, sorted by id; speciesById finds them", () => {
    for (const s of APPROVED) expect(s.art).toBe("approved");
    expect(APPROVED.map((s) => s.id)).toEqual(APPROVED.map((s) => s.id).sort());
    expect(speciesById(CATALOG[0]!.id)).toBe(CATALOG[0]);
    expect(speciesById("nope")).toBeUndefined();
  });

  it("config pins discovery and naming", () => {
    expect(GAME.discovery).toEqual({ firstPremiumBp: 5000, premiumRanks: 4, rarityWeights: { common: 6, uncommon: 3, rare: 1 } });
    expect(GAME.naming).toEqual({ enabled: true, minLen: 3, maxLen: 28, reportWindowH: 48, hideAtReports: 3 });
  });

  it("strict: an extra key anywhere throws", () => {
    const top = structuredClone(raw) as Record<string, unknown>;
    top.extra = 1;
    expect(() => CatalogSchema.parse(top)).toThrow();
    const inner = structuredClone(raw) as { species: Record<string, unknown>[] };
    inner.species[0]!.extra = 1;
    expect(() => CatalogSchema.parse(inner)).toThrow();
  });

  it("blocklists: ≥ 50 unique lowercase entries each", () => {
    for (const txt of [blockTr, blockEn]) {
      const e = entries(txt);
      expect(e.length).toBeGreaterThanOrEqual(50);
      expect(new Set(e).size).toBe(e.length);
      for (const w of e) expect(w).toMatch(/^[a-z]+$/);
    }
  });
});
