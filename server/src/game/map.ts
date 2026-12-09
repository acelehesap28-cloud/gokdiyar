// Mistcoast camp map (plan 1E Task 2): the single source is content/map/mistcoast.v1.json.
// The server picks the tile of each discovery (R4) and the app re-derives the revealed set with the
// same pure rule; both are checked against content/map/fixtures/revealed.v1.json.
import { z } from "zod";
import raw from "../../../content/map/mistcoast.v1.json";
import { fnv1a32 } from "../names/normalize";
import type { LiveWeather } from "./species";

export const BIOMES = ["camp", "marsh", "forest", "ridge", "sea"] as const;
export type Biome = (typeof BIOMES)[number];

const TileSchema = z.strictObject({
  id: z.number().int().min(0),
  q: z.number().int(),
  r: z.number().int(),
  ring: z.number().int().min(0),
  biome: z.enum(BIOMES),
});
export type MapTile = z.infer<typeof TileSchema>;

const MapSchema = z
  .strictObject({
    version: z.literal(1),
    seed: z.number().int(),
    radius: z.number().int().positive(),
    layout: z.strictObject({
      size: z.number().int().positive(),
      hexPx: z.number().positive(),
      origin: z.tuple([z.number(), z.number()]),
      orientation: z.literal("pointy"),
    }),
    tiles: z.array(TileSchema).min(1),
  })
  .refine((m) => m.tiles.every((t, i) => t.id === i), { message: "tile ids must be 0..n-1 in order" })
  .refine((m) => m.tiles[0]!.biome === "camp" && m.tiles[0]!.q === 0 && m.tiles[0]!.r === 0, { message: "tile 0 is the camp" });

export const MAP = MapSchema.parse(raw);

const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
const BY_QR = new Map(MAP.tiles.map((t) => [`${t.q},${t.r}`, t.id]));
const NEIGHBOURS: readonly (readonly number[])[] = MAP.tiles.map((t) =>
  DIRS.map(([dq, dr]) => BY_QR.get(`${t.q + dq},${t.r + dr}`)).filter((n): n is number => n !== undefined).sort((a, b) => a - b),
);

/** The biome of the species' own live weather (R3). */
export function biomeOf(weather: LiveWeather): Biome {
  return weather === "fog" ? "marsh" : weather === "rain" ? "forest" : "ridge";
}

/** Adjacent tile ids, ascending; empty for an unknown id. */
export function neighbours(id: number): readonly number[] {
  return NEIGHBOURS[id] ?? [];
}

/** R4: {0} ∪ ring 1 ∪ for each find tile t: {t} ∪ neighbours(t). Sea tiles are included when adjacent. */
export function revealedSet(findTiles: readonly number[]): Set<number> {
  const out = new Set<number>([0, ...neighbours(0)]);
  for (const t of findTiles) {
    if (!NEIGHBOURS[t]) continue;
    out.add(t);
    for (const n of neighbours(t)) out.add(n);
  }
  return out;
}

/** Lowest ring first, then `fnv1a32(seed) % n` over the ids ascending. `pool` must be non-empty. */
function byRing(pool: readonly MapTile[], seed: string): number {
  const low = Math.min(...pool.map((t) => t.ring));
  const ids = pool.filter((t) => t.ring === low).map((t) => t.id).sort((a, b) => a - b);
  return ids[fnv1a32(seed) % ids.length]!;
}

/**
 * R4 pick rule. Unrevealed non-sea tiles of the biome (lowest ring that has any); else any unrevealed
 * non-sea tile by the same rule; else, with everything revealed, a repeat among the biome's tiles by id.
 */
export function pickTile(revealed: ReadonlySet<number>, biome: Biome, seed: string): number {
  const open = MAP.tiles.filter((t) => t.biome !== "sea" && !revealed.has(t.id));
  const match = open.filter((t) => t.biome === biome);
  if (match.length) return byRing(match, seed);
  if (open.length) return byRing(open, seed);
  const repeat = MAP.tiles.filter((t) => t.biome === biome).map((t) => t.id).sort((a, b) => a - b);
  if (repeat.length) return repeat[fnv1a32(seed) % repeat.length]!;
  const land = MAP.tiles.filter((t) => t.biome !== "sea").map((t) => t.id);
  return land[fnv1a32(seed) % land.length]!;
}
