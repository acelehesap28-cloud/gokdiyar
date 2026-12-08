import { describe, expect, it } from "vitest";
import fc from "fast-check";
import blockTr from "../../../content/moderation/blocklist.tr.txt?raw";
import blockEn from "../../../content/moderation/blocklist.en.txt?raw";
import { CATALOG } from "../../src/game/species";
import { fnv1a32, foldForMatch, trLower, trTitle, validateFree } from "../../src/names/normalize";
import { isBlocked } from "../../src/names/blocklist";
import { fallbackName, guidedName } from "../../src/names/guided";

const entries = (txt: string) => txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const CYR: Record<string, string> = { a: "а", e: "е", o: "о", p: "р", c: "с", y: "у", x: "х", i: "і", s: "ѕ" };
const LEET: Record<string, string> = { o: "0", i: "1", e: "3", a: "4", s: "5", t: "7" };
function variants(w: string): string[] {
  const cyrIdx = [...w].findIndex((ch) => ch in CYR);
  const cyr = cyrIdx < 0 ? w : w.slice(0, cyrIdx) + CYR[w[cyrIdx]!]! + w.slice(cyrIdx + 1);
  return [w, w.toUpperCase(), w.toLocaleUpperCase("tr"), cyr, [...w].join("-"), [...w].map((ch) => LEET[ch] ?? ch).join("")];
}

describe("fnv1a32", () => {
  it("matches the reference values", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
  });
});

describe("Turkish case", () => {
  it("lower and title use Turkish dotted/dotless i", () => {
    expect(trLower("IŞIK")).toBe("ışık");
    expect(trTitle("istanbul sisi")).toBe("İstanbul Sisi");
  });
});

describe("validateFree", () => {
  it("enforces length and charset, collapses whitespace", () => {
    expect(validateFree("ab").ok).toBe(false);
    expect(validateFree("a".repeat(29)).ok).toBe(false);
    expect(validateFree("Sis3li").ok).toBe(false);
    expect(validateFree("www.x.com").ok).toBe(false);
    expect(validateFree("s.i.k").ok).toBe(false);
    const r = validateFree("Gece  Feneri");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.display).toBe("Gece Feneri");
      expect(r.normalized).toBe("gecefeneri");
    }
  });
});

describe("blocklist bypass corpus", () => {
  for (const [lang, txt] of [["tr", blockTr], ["en", blockEn]] as const) {
    it(`first 10 ${lang} entries are caught in disguise`, () => {
      const first = entries(txt).slice(0, 10);
      expect(first).toHaveLength(10);
      for (const w of first) for (const v of variants(w)) expect(isBlocked(foldForMatch(v)), `${w} as ${v}`).toBe(true);
    });
  }

  it("short entries match whole words, also spaced out, and never inside other words", () => {
    // "sik" is a 3-letter TR entry; "ŞIK", "Ş1K" and a Cyrillic і all fold to it.
    for (const v of ["ŞIK", "Ş1K", "Şіk", "SİK", "s i k", "S-I-K"]) expect(isBlocked(foldForMatch(v), v), v).toBe(true);
    expect(isBlocked(foldForMatch("Sik Gölü"), "Sik Gölü")).toBe(true);
    expect(isBlocked(foldForMatch("Gece s i k"), "Gece s i k")).toBe(true);
    expect(isBlocked(foldForMatch("Kasık Otu"), "Kasık Otu")).toBe(false);
  });

  it("repeated letters and split short fragments do not bypass short entries", () => {
    for (const v of ["Sikk Otu", "Si K Otu", "Si-K Otu", "S Ik Otu", "Siiik Otu", "Gece Orrospu"]) expect(isBlocked(foldForMatch(v), v), v).toBe(true);
    for (const v of ["Kasık Otu", "Gece Feneri", "Sis Kandili", "Yağmur Feneri", "Ak Su Otu"]) expect(isBlocked(foldForMatch(v), v), v).toBe(false);
    expect(isBlocked(foldForMatch("Gece Feneri"), "Gece Feneri")).toBe(false);
  });
});

describe("foldForMatch", () => {
  it("is idempotent and yields only a-z", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (x) => {
        const f = foldForMatch(x);
        return foldForMatch(f) === f && /^[a-z]*$/.test(f);
      }),
    );
  });
});

describe("guided and fallback names", () => {
  it("every species × 5 epithets is valid and not blocked", () => {
    expect(CATALOG).toHaveLength(36);
    for (const s of CATALOG) {
      for (let i = 0; i < 5; i++) {
        const n = guidedName(s, i);
        const r = validateFree(n);
        expect(r.ok, n).toBe(true);
        if (r.ok) expect(isBlocked(r.normalized, n), n).toBe(false);
      }
    }
  });

  it("guided name is Title genus + lower epithet", () => {
    const s = CATALOG[0]!;
    const [genus, epithet] = guidedName(s, 0).split(" ");
    expect(genus).toBe(trTitle(genus!));
    expect(epithet).toBe(trLower(s.epithets[0]!));
    expect(() => guidedName(s, 5)).toThrow();
  });

  it("fallback name is deterministic and valid", () => {
    for (const s of CATALOG) {
      const a = fallbackName(s);
      expect(fallbackName(s)).toBe(a);
      const r = validateFree(a);
      expect(r.ok, a).toBe(true);
      if (r.ok) expect(isBlocked(r.normalized, a), a).toBe(false);
    }
  });
});
