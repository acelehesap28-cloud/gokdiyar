// Species catalog: single source is content/species/catalog.v1.json (plan 1D Task 1).
import { z } from "zod";
import raw from "../../../content/species/catalog.v1.json";

export const BODY_PLANS = ["medusa", "moth", "lichen", "seed", "reed", "lantern"] as const;
export type BodyPlan = (typeof BODY_PLANS)[number];
export const RARITIES = ["common", "uncommon", "rare"] as const;
export type Rarity = (typeof RARITIES)[number];
export const LIVE_WEATHERS = ["fog", "rain", "clear_night"] as const;
export type LiveWeather = (typeof LIVE_WEATHERS)[number];

const Morpheme = z.string().regex(/^[a-z]+$/);
const Morphemes = z.array(Morpheme).min(1);
const Text = z.strictObject({ habitat: z.string().min(1), note: z.string().min(1) });

export const SpeciesSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{2,31}$/),
  kind: z.enum(["flora", "fauna"]),
  bodyPlan: z.enum(BODY_PLANS),
  weather: z.enum(LIVE_WEATHERS),
  rarity: z.enum(RARITIES),
  habitat: z.string().regex(/^[a-z][a-z0-9-]*$/),
  palette: z.array(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).min(2),
  features: z.array(z.string().min(1)).min(3),
  promptSeed: z.number().int().min(0).max(0xffffffff),
  art: z.enum(["draft", "approved", "rejected"]),
  text: z.strictObject({ tr: Text, en: Text }),
  epithets: z.array(Morpheme).length(5),
});
export type SpeciesDef = z.infer<typeof SpeciesSchema>;

export const CatalogSchema = z
  .strictObject({
    version: z.literal(1),
    morphemes: z.strictObject({
      genus: z.strictObject({ medusa: Morphemes, moth: Morphemes, lichen: Morphemes, seed: Morphemes, reed: Morphemes, lantern: Morphemes }),
      epithet: Morphemes,
      fallbackEpithet: Morphemes,
    }),
    species: z.array(SpeciesSchema).min(1),
  })
  .refine((c) => new Set(c.species.map((s) => s.id)).size === c.species.length, { message: "duplicate species id" });
export type Catalog = z.infer<typeof CatalogSchema>;

const CAT: Catalog = CatalogSchema.parse(raw);

export const MORPHEMES: Catalog["morphemes"] = CAT.morphemes;
export const CATALOG: readonly SpeciesDef[] = CAT.species;
export const APPROVED: readonly SpeciesDef[] = CATALOG.filter((s) => s.art === "approved").sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const BY_ID = new Map(CATALOG.map((s) => [s.id, s]));
export function speciesById(id: string): SpeciesDef | undefined {
  return BY_ID.get(id);
}

/** Flora surveys are botanical (Academy specialty); fauna surveys are species. */
export function surveyCategoryOf(s: SpeciesDef): "botanical" | "species" {
  return s.kind === "flora" ? "botanical" : "species";
}
