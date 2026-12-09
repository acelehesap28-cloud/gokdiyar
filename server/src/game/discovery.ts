// Daily discovery (plan 1D Task 4, D4/D7): one per camp-local day, chosen on the
// server from the weather the player witnessed, deterministic for (pid, day, city).
import { cityById } from "../feeds/cities";
import { fnv1a32 } from "../names/normalize";
import { GameError } from "./actions";
import { GAME, type GameConfig } from "./config";
import type { Ctx } from "./game";
import { requirePlayer } from "./jars";
import { localDay } from "./localday";
import { APPROVED, LIVE_WEATHERS, surveyCategoryOf, type LiveWeather, type Rarity, type SpeciesDef } from "./species";
import { grantSurvey } from "./surveys";
import { canName, displayName, type DisplayState } from "./naming";
import type { PlayerRow } from "./player";
import { addColumnIfMissing } from "./schema";
import { biomeOf, pickTile, revealedSet } from "./map";

export const DISCOVERY_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS species_claim (
     species_id TEXT PRIMARY KEY, first_pid TEXT, at INTEGER NOT NULL, name_id TEXT, proposals INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS field_find (
     uid TEXT NOT NULL, day TEXT NOT NULL, species_id TEXT NOT NULL, survey_id TEXT NOT NULL, rank INTEGER NOT NULL,
     is_new INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, day))`,
  `CREATE INDEX IF NOT EXISTS field_find_species ON field_find (species_id, uid)`,
  `CREATE INDEX IF NOT EXISTS field_find_uid ON field_find (uid, species_id)`,
];

/**
 * Guarded 1D migration: species_claim.finders, the monotonic count of everyone who ever found
 * the species. Backfilled once from field_find; a claim row exists only after a find, so at least 1.
 */
export function migrateDiscovery(sql: SqlStorage): void {
  if (addColumnIfMissing(sql, "species_claim", "finders", "finders INTEGER NOT NULL DEFAULT 0")) {
    sql.exec("UPDATE species_claim SET finders = MAX(1, (SELECT COUNT(DISTINCT uid) FROM field_find f WHERE f.species_id = species_claim.species_id))");
  }
  // 1E: the camp-map tile of each find. Nullable: finds made before 1E have none and stay off the map.
  addColumnIfMissing(sql, "field_find", "tile", "tile INTEGER");
}

export type Discovery = { speciesId: string; isNew: boolean; isFirst: boolean; rank: number; surveyId: string; premiumBp: number; tile: number };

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
  // The finders counter only ever grows (account deletion never re-issues a rank or its premium).
  const rank = isNew
    ? Number(
        ctx.sql
          .exec<{ finders: number }>(
            "INSERT INTO species_claim (species_id, first_pid, at, finders) VALUES (?, ?, ?, 1) ON CONFLICT (species_id) DO UPDATE SET finders = finders + 1 RETURNING finders",
            s.id, ctx.pid, ctx.now,
          )
          .one().finders,
      )
    : 0;
  const isFirst = rank === 1;
  const premiumBp = premiumFor(rank);
  const surveyId = grantSurvey(ctx.sql, ctx.uid, surveyCategoryOf(s), ctx.now, s.id, premiumBp);
  // The tile is part of the find row (no extra rows): reveal rule and pick rule in map.ts (R4).
  const finds = ctx.sql.exec<{ tile: number }>("SELECT tile FROM field_find WHERE uid = ? AND tile IS NOT NULL", ctx.uid).toArray().map((r) => Number(r.tile));
  const tile = pickTile(revealedSet(finds), biomeOf(s.weather), `${ctx.pid}|${day}|tile`);
  ctx.sql.exec(
    "INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at, tile) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ctx.uid, day, s.id, surveyId, rank, isNew ? 1 : 0, ctx.now, tile,
  );
  return { speciesId: s.id, isNew, isFirst, rank, surveyId, premiumBp, tile };
}

export type DiscoveryView = { availableToday: boolean; today: { speciesId: string; isNew: boolean; isFirst: boolean; surveyId: string } | null };

/** Sync: today's discovery (if made) and whether one can be made now. No city: nothing offered. */
export function discoveryView(sql: SqlStorage, uid: string, pid: string | null, p: PlayerRow | null, now: number, approved: readonly SpeciesDef[]): DiscoveryView {
  if (!p) return { availableToday: false, today: null };
  const city = cityById(p.city);
  const day = localDay(city.tz, now);
  const f = sql
    .exec<{ species_id: string; survey_id: string; is_new: number }>("SELECT species_id, survey_id, is_new FROM field_find WHERE uid = ? AND day = ?", uid, day)
    .toArray()[0];
  if (f) {
    const first = pid !== null && Number(f.is_new) === 1 && sql.exec("SELECT 1 FROM species_claim WHERE species_id = ? AND first_pid = ?", f.species_id, pid).toArray().length === 1;
    return { availableToday: false, today: { speciesId: f.species_id, isNew: Number(f.is_new) === 1, isFirst: first, surveyId: f.survey_id } };
  }
  const pool = poolFor(approved, witnessedLive(sql, uid, city.tz, day, Math.floor(p.city_set_at / HOUR) * HOUR));
  return { availableToday: pool.length > 0, today: null };
}

export type MapView = { version: 1; finds: { tile: number; speciesId: string; day: string }[] };

/** Sync: the latest find per tile (by day, then time). Legacy finds without a tile are skipped. No uid or pid. */
export function mapView(sql: SqlStorage, uid: string): MapView {
  const latest = new Map<number, { tile: number; speciesId: string; day: string }>();
  for (const r of sql
    .exec<{ tile: number; species_id: string; day: string }>("SELECT tile, species_id, day FROM field_find WHERE uid = ? AND tile IS NOT NULL ORDER BY day, at", uid)
    .toArray()) {
    latest.set(Number(r.tile), { tile: Number(r.tile), speciesId: r.species_id, day: r.day });
  }
  return { version: 1, finds: [...latest.values()].sort((a, b) => a.tile - b.tile) };
}

export type AtlasEntry =
  | { id: string; found: false; finders: number }
  | {
      id: string; found: true; finders: number; name: string; nameState: DisplayState; credit: "me" | "handle" | "former" | "none";
      handle: string | null; firstDay: string | null; myDay: string; canName: boolean;
    };

/**
 * Sync: one entry per approved species, by id. Read synchronously; the finder
 * handles are hashed afterwards (fillHandles), so no pid ever leaves here except
 * in the returned `firstPids` map, which callers must not serialize.
 */
export function atlasView(sql: SqlStorage, uid: string, pid: string | null, approved: readonly SpeciesDef[], naming: GameConfig["naming"] = GAME.naming): { entries: AtlasEntry[]; firstPids: Map<string, string> } {
  const finders = new Map(
    sql.exec<{ species_id: string; n: number }>("SELECT species_id, finders AS n FROM species_claim").toArray().map((r) => [r.species_id, Number(r.n)] as const),
  );
  const mine = new Map(
    sql.exec<{ species_id: string; d: string }>("SELECT species_id, MIN(day) AS d FROM field_find WHERE uid = ? GROUP BY species_id", uid).toArray().map((r) => [r.species_id, r.d] as const),
  );
  const firstPids = new Map<string, string>();
  const entries = [...approved]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((s): AtlasEntry => {
      const n = finders.get(s.id) ?? 0;
      const myDay = mine.get(s.id);
      if (myDay === undefined) return { id: s.id, found: false, finders: n };
      const claim = sql.exec<{ first_pid: string | null }>("SELECT first_pid FROM species_claim WHERE species_id = ?", s.id).toArray()[0];
      const credit = !claim ? "none" : claim.first_pid === null ? "former" : claim.first_pid === pid ? "me" : "handle";
      if (credit === "handle") firstPids.set(s.id, claim!.first_pid!);
      const firstDay = sql.exec<{ day: string }>("SELECT day FROM field_find WHERE species_id = ? AND rank = 1 LIMIT 1", s.id).toArray()[0]?.day ?? null;
      const dn = displayName(sql, s, pid);
      return { id: s.id, found: true, finders: n, name: dn.name, nameState: dn.state, credit, handle: null, firstDay, myDay, canName: canName(sql, s.id, pid, naming) };
    });
  return { entries, firstPids };
}

/** "Kâşif " + the first 4 hex digits (upper case) of HMAC-SHA256(salt, pid). Never the pid itself. */
export async function publicHandle(salt: string, pid: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(pid)));
  return "Kâşif " + [...mac.slice(0, 2)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Fills `handle` on "handle" credits. Without a salt the handle stays null (never the raw pid). */
export async function fillHandles(a: { entries: AtlasEntry[]; firstPids: Map<string, string> }, salt: string | undefined): Promise<AtlasEntry[]> {
  if (!salt) return a.entries;
  return Promise.all(a.entries.map(async (e) => (e.found && a.firstPids.has(e.id) ? { ...e, handle: await publicHandle(salt, a.firstPids.get(e.id)!) } : e)));
}
