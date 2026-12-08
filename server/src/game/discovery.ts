// Daily discovery (plan 1D Task 4, D4/D7): one per camp-local day, chosen on the
// server from the weather the player witnessed, deterministic for (pid, day, city).
import { cityById } from "../feeds/cities";
import { fnv1a32 } from "../names/normalize";
import { GameError } from "./actions";
import { GAME } from "./config";
import type { Ctx } from "./game";
import { requirePlayer } from "./jars";
import { localDay } from "./localday";
import { APPROVED, LIVE_WEATHERS, surveyCategoryOf, type LiveWeather, type Rarity, type SpeciesDef } from "./species";
import { grantSurvey } from "./surveys";

export const DISCOVERY_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS species_claim (
     species_id TEXT PRIMARY KEY, first_pid TEXT, at INTEGER NOT NULL, name_id TEXT, proposals INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS field_find (
     uid TEXT NOT NULL, day TEXT NOT NULL, species_id TEXT NOT NULL, survey_id TEXT NOT NULL, rank INTEGER NOT NULL,
     is_new INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, day))`,
  `CREATE INDEX IF NOT EXISTS field_find_species ON field_find (species_id, uid)`,
  `CREATE INDEX IF NOT EXISTS field_find_uid ON field_find (uid, species_id)`,
];

export type Discovery = { speciesId: string; isNew: boolean; isFirst: boolean; rank: number; surveyId: string; premiumBp: number };

const HOUR = 3_600_000;
const LIVE: ReadonlySet<string> = new Set(LIVE_WEATHERS);

/**
 * Distinct live weather types the player witnessed during local `day` in `tz`.
 * Witness hours at or after `since` only (the camp's city_set_at).
 */
export function witnessedLive(sql: SqlStorage, uid: string, tz: string, day: string, since = 0): LiveWeather[] {
  // Every zone's local day lies within [UTC day − 14 h, UTC day + 38 h).
  const start = Date.parse(day);
  const rows = sql
    .exec<{ hour: number; type: string }>("SELECT hour, type FROM witness WHERE uid = ? AND hour >= ? AND hour < ?", uid, Math.max(start - 14 * HOUR, since), start + 38 * HOUR)
    .toArray();
  const seen = new Set<LiveWeather>();
  for (const r of rows) if (LIVE.has(r.type) && localDay(tz, Number(r.hour)) === day) seen.add(r.type as LiveWeather);
  return LIVE_WEATHERS.filter((w) => seen.has(w));
}

/** Unowned candidates first (the whole pool only if all are owned); rarity-weighted, deterministic in `seed`. */
export function pickSpecies(pool: readonly SpeciesDef[], owned: ReadonlySet<string>, seed: string, weights: Record<Rarity, number>): SpeciesDef {
  const fresh = pool.filter((s) => !owned.has(s.id));
  const cands = (fresh.length ? fresh : [...pool]).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const total = cands.reduce((n, s) => n + weights[s.rarity], 0);
  let t = fnv1a32(seed) % total;
  for (const s of cands) {
    t -= weights[s.rarity];
    if (t < 0) return s;
  }
  return cands[cands.length - 1]!;
}

export function premiumFor(rank: number): number {
  const d = GAME.discovery;
  return rank >= 1 && rank <= d.premiumRanks ? Math.floor(d.firstPremiumBp / rank) : 0;
}

/** The day's pool: approved species of the witnessed weathers, else the calm-day pool (approved commons). */
export function poolFor(approved: readonly SpeciesDef[], witnessed: readonly LiveWeather[]): SpeciesDef[] {
  const w = approved.filter((s) => witnessed.includes(s.weather));
  return w.length ? w : approved.filter((s) => s.rarity === "common");
}

export function discover(ctx: Ctx, approved: readonly SpeciesDef[] = APPROVED): Discovery {
  const p = requirePlayer(ctx.player);
  const city = cityById(p.city);
  const day = localDay(city.tz, ctx.now);
  if (ctx.sql.exec("SELECT 1 FROM field_find WHERE uid = ? AND day = ?", ctx.uid, day).toArray().length) {
    throw new GameError("DISCOVERY_DONE_TODAY", 409);
  }
  const pool = poolFor(approved, witnessedLive(ctx.sql, ctx.uid, city.tz, day, Math.floor(p.city_set_at / HOUR) * HOUR));
  // No approved species yet (plates pending): nothing can be found, nothing is recorded.
  if (!pool.length) throw new GameError("DISCOVERY_UNAVAILABLE", 409);
  const owned = new Set(ctx.sql.exec<{ species_id: string }>("SELECT DISTINCT species_id FROM field_find WHERE uid = ?", ctx.uid).toArray().map((r) => r.species_id));
  const s = pickSpecies(pool, owned, `${ctx.pid}|${day}|${city.id}`, GAME.discovery.rarityWeights);

  const isNew = !owned.has(s.id);
  const isFirst = isNew && ctx.sql.exec("INSERT INTO species_claim (species_id, first_pid, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING species_id", s.id, ctx.pid, ctx.now).toArray().length === 1;
  const rank = isNew ? Number(ctx.sql.exec<{ n: number }>("SELECT COUNT(DISTINCT uid) AS n FROM field_find WHERE species_id = ?", s.id).one().n) + 1 : 0;
  const premiumBp = premiumFor(rank);
  const surveyId = grantSurvey(ctx.sql, ctx.uid, surveyCategoryOf(s), ctx.now, s.id, premiumBp);
  ctx.sql.exec(
    "INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ctx.uid, day, s.id, surveyId, rank, isNew ? 1 : 0, ctx.now,
  );
  return { speciesId: s.id, isNew, isFirst, rank, surveyId, premiumBp };
}
