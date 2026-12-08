// Guided and fallback species names (plan 1D Task 3, D6). Morphemes are curated in the catalog.
import { MORPHEMES, type SpeciesDef } from "../game/species";
import { fnv1a32, trLower, trTitle } from "./normalize";

function pick(list: readonly string[], key: string): string {
  const v = list[fnv1a32(key) % list.length];
  if (v === undefined) throw new Error("empty morpheme list");
  return v;
}

const genusOf = (s: SpeciesDef) => pick(MORPHEMES.genus[s.bodyPlan], s.id);

/** Genus from the body-plan morphemes + one of the species' 5 build-time epithets. */
export function guidedName(s: SpeciesDef, epithetIndex: number): string {
  const epithet = Number.isInteger(epithetIndex) ? s.epithets[epithetIndex] : undefined;
  if (epithet === undefined) throw new RangeError(`epithet index ${epithetIndex}`);
  return trTitle(genusOf(s)) + " " + trLower(epithet);
}

/** Deterministic name shown while no approved name exists. */
export function fallbackName(s: SpeciesDef): string {
  return trTitle(genusOf(s)) + " " + trLower(pick(MORPHEMES.fallbackEpithet, s.id + "#fb"));
}
