// Name blocklist (plan 1D Task 3, D6). Lists live in content/moderation/ (see its README).
import blockTr from "../../../content/moderation/blocklist.tr.txt?raw";
import blockEn from "../../../content/moderation/blocklist.en.txt?raw";
import { foldForMatch, foldWords } from "./normalize";

const ALL = [...new Set([blockTr, blockEn].flatMap((txt) => txt.split(/\r?\n/)).map(foldForMatch).filter(Boolean))];
const LONG: readonly string[] = ALL.filter((e) => e.length >= 4);
const SHORT: ReadonlySet<string> = new Set(ALL.filter((e) => e.length <= 3));

/**
 * True when a 4+ letter entry is a substring of `normalized` (foldForMatch output), or a 3-or-fewer
 * letter entry equals a whole word. Words come from `text` (the raw name) when given: each folded
 * word, plus each run of single-letter words joined ("s i k" → "sik"). The whole of `normalized`
 * also counts as one word, so a name that folds to exactly a short entry is always caught.
 */
export function isBlocked(normalized: string, text?: string): boolean {
  if (LONG.some((e) => normalized.includes(e))) return true;
  if (SHORT.has(normalized)) return true;
  if (text === undefined) return false;
  let run = "";
  for (const w of [...foldWords(text), ""]) {
    if (SHORT.has(w)) return true;
    if (w.length === 1) run += w;
    else {
      // a spaced-out run hides the word anywhere inside it ("a s i k" → "asik")
      if (run.length > 1 && [...SHORT].some((e) => run.includes(e))) return true;
      run = "";
    }
  }
  return false;
}
