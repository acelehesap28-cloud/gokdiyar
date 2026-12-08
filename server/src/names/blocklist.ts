// Name blocklist (plan 1D Task 3, D6). Lists live in content/moderation/ (see its README).
import blockTr from "../../../content/moderation/blocklist.tr.txt?raw";
import blockEn from "../../../content/moderation/blocklist.en.txt?raw";
import { foldForMatch, foldWords } from "./normalize";

/** Collapses runs of one repeated letter ("siiikk" → "sik"), so doubled letters cannot hide a word. */
export const squeeze = (s: string): string => s.replace(/(.)\1+/g, "$1");

const ALL = [...new Set([blockTr, blockEn].flatMap((txt) => txt.split(/\r?\n/)).map(foldForMatch).filter(Boolean))];
const LONG: readonly string[] = ALL.filter((e) => e.length >= 4);
// A squeezed entry is used only while it stays in its length class: "iddaa" → "ida" would match
// inside "rorida", "gook" → "gok" is Turkish "gök" (sky), "kkk" → "k" and "ass" → "as" match almost
// anything. Those entries still match in their written form.
const LONG_SQ: readonly string[] = [...new Set(LONG.map(squeeze).filter((e) => e.length >= 4))];
const SHORT: ReadonlySet<string> = new Set(ALL.filter((e) => e.length <= 3));
/** Short entries with no repeated letter: a squeezed word or run is compared with these. */
const SHORT_SQ: readonly string[] = [...SHORT].filter((e) => squeeze(e) === e);
const SHORT_SQ_SET: ReadonlySet<string> = new Set(SHORT_SQ);

const shortWord = (w: string) => SHORT.has(w) || SHORT_SQ_SET.has(squeeze(w));

/**
 * True when a 4+ letter entry is a substring of `normalized` (foldForMatch output), or a 3-or-fewer
 * letter entry equals a whole word; each check also runs on the squeezed forms (repeated letters
 * collapsed, entries too, see LONG_SQ / SHORT_SQ). Words come from `text` (the raw name) when given:
 * each folded word, plus each run of consecutive 1–2 letter fragments joined ("s i k", "si k", "s ik" → "sik"). The whole of
 * `normalized` also counts as one word, so a name that folds to exactly a short entry is always caught.
 */
export function isBlocked(normalized: string, text?: string): boolean {
  const sq = squeeze(normalized);
  if (LONG.some((e) => normalized.includes(e)) || LONG_SQ.some((e) => sq.includes(e))) return true;
  if (shortWord(normalized)) return true;
  if (text === undefined) return false;
  let run = "";
  let parts = 0;
  for (const w of [...foldWords(text), ""]) {
    if (shortWord(w)) return true;
    if (w.length >= 1 && w.length <= 2) {
      run += w;
      parts++;
    } else {
      // a split-up run hides the word anywhere inside it ("a s i k" → "asik", "si k" → "sik")
      if (parts > 1 && ([...SHORT].some((e) => run.includes(e)) || SHORT_SQ.some((e) => squeeze(run).includes(e)))) return true;
      run = "";
      parts = 0;
    }
  }
  return false;
}
