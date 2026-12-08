// Name normalization (plan 1D Task 3, D6). Pure: no I/O, no model calls.
import { GAME } from "../game/config";

const UTF8 = new TextEncoder();

/** FNV-1a 32-bit over the UTF-8 bytes of s. */
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (const b of UTF8.encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function trLower(s: string): string {
  return s.toLocaleLowerCase("tr");
}

export function trTitle(s: string): string {
  return s
    .split(" ")
    .map((w) => {
      const [first, ...rest] = [...w];
      return first === undefined ? "" : first.toLocaleUpperCase("tr") + trLower(rest.join(""));
    })
    .join(" ");
}

// Cyrillic and Greek lookalikes, lower and upper case, mapped straight to Latin lower case.
const CONFUSABLE: Record<string, string> = {
  а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i", ı: "i", ѕ: "s", ј: "j", һ: "h", ԁ: "d", ԛ: "q", ԝ: "w",
  А: "a", В: "b", Е: "e", К: "k", М: "m", Н: "h", О: "o", Р: "p", С: "c", Т: "t", У: "y", Х: "x", І: "i", Ѕ: "s", Ј: "j",
  α: "a", ε: "e", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x",
  Α: "a", Β: "b", Ε: "e", Ζ: "z", Η: "h", Ι: "i", Κ: "k", Μ: "m", Ν: "n", Ο: "o", Ρ: "p", Τ: "t", Υ: "y", Χ: "x",
};
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s" };
const TR_ASCII: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

const mapChars = (s: string, m: Record<string, string>) => [...s].map((ch) => m[ch] ?? ch).join("");

/** Steps 1–5 of foldForMatch: everything except separator removal. */
export function foldKeepSeparators(s: string): string {
  let t = s.normalize("NFKC");
  t = mapChars(t, CONFUSABLE);
  t = trLower(t);
  t = mapChars(t, LEET);
  return mapChars(t, TR_ASCII);
}

/** NFKC, confusable fold, Turkish lower case, leet map, Turkish→ASCII, then only [a-z] kept. */
export function foldForMatch(s: string): string {
  return foldKeepSeparators(s).replace(/[^a-z]+/g, "");
}

/** Folded words of s, before separator removal (used for short blocklist entries). */
export function foldWords(s: string): string[] {
  return foldKeepSeparators(s).split(/[^a-z]+/).filter(Boolean);
}

const ALLOWED = /^[A-Za-zÇĞİÖŞÜçğıöşü]+([ -][A-Za-zÇĞİÖŞÜçğıöşü]+)*$/;

export type FreeName = { ok: true; display: string; normalized: string } | { ok: false; code: "NAME_INVALID" };

export function validateFree(text: string): FreeName {
  const t = text.trim().replace(/\s+/g, " ");
  const len = [...t].length;
  if (len < GAME.naming.minLen || len > GAME.naming.maxLen || !ALLOWED.test(t)) return { ok: false, code: "NAME_INVALID" };
  return { ok: true, display: trTitle(t), normalized: foldForMatch(t) };
}
