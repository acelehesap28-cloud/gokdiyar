// Sky Jars (spec 04 §1.2): fill from recorded window-hours, hold 24 h, claimed lazily.
import { cityById } from "../feeds/cities";
import type { WeatherType } from "../feeds/weather-type";
import { GameError } from "./actions";
import type { Grant } from "./book";
import { GAME, MATERIAL_OF } from "./config";
import type { Ctx } from "./game";
import type { PlayerRow } from "./player";
import { detectWindows, HOUR_MS, type WeatherHour } from "./windows";
import { localDay } from "./localday";
import { hourYieldMilli } from "./yield";

export const JAR_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS witness (uid TEXT NOT NULL, hour INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY (uid, hour))`,
  `CREATE TABLE IF NOT EXISTS fog_lot (
     id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, acquired_at INTEGER NOT NULL, amount INTEGER NOT NULL CHECK (amount >= 0),
     protected_until INTEGER NOT NULL DEFAULT 0, decayed_through INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS fog_lot_uid ON fog_lot (uid, acquired_at)`,
  `CREATE TABLE IF NOT EXISTS harvest_log (uid TEXT NOT NULL, day TEXT NOT NULL, asset TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY (uid, day, asset))`,
];

export type Witness = { hour: number; type: WeatherType };
export type Pending = { from: number; to: number; grants: Grant[] };

const ceilHour = (t: number) => Math.ceil(t / HOUR_MS) * HOUR_MS;

/**
 * What the player's jars hold now. Counts completed recorded hours in
 * [from, to): from = max(last claim, end of packing, to − 24 h); to = the end
 * of the latest recorded completed hour (never past the current hour), so a
 * row written late is still claimed next time. A window pays the witness
 * bonus on all its hours if the player was present during any of them.
 */
export function pendingJars(p: PlayerRow, hours: readonly WeatherHour[], witnesses: readonly Witness[], now: number): Pending {
  const nowHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const completed = hours.filter((h) => h.start + HOUR_MS <= nowHour);
  const latest = completed.reduce((m, h) => Math.max(m, h.start), -Infinity);
  const to = Number.isFinite(latest) ? Math.min(nowHour, latest + HOUR_MS) : p.last_claim_hour;
  const from = Math.max(p.last_claim_hour, ceilHour(p.packing_until), to - GAME.yield.jarHours * HOUR_MS);
  if (to <= from) return { from, to: Math.max(to, p.last_claim_hour), grants: [] };

  const windows = detectWindows(hours);
  const witnessedWindow = (start: number, type: WeatherType) => {
    const w = windows.find((x) => x.type === type && x.start <= start && start < x.end);
    return !!w && witnesses.some((v) => v.type === type && v.hour >= w.start && v.hour < w.end);
  };
  const city = cityById(p.city);
  const sum = new Map<Grant["asset"], number>();
  for (const h of completed) {
    if (h.start < from || h.start >= to || h.type === "none") continue;
    const amt = hourYieldMilli(city, h.type, h.start, witnessedWindow(h.start, h.type));
    if (amt > 0) sum.set(MATERIAL_OF[h.type], (sum.get(MATERIAL_OF[h.type]) ?? 0) + amt);
  }
  return { from, to, grants: [...sum].map(([asset, amount]) => ({ asset, amount })) };
}

export function readWitnesses(sql: SqlStorage, uid: string, from: number): Witness[] {
  return sql
    .exec<{ hour: number; type: WeatherType }>("SELECT hour, type FROM witness WHERE uid = ? AND hour >= ?", uid, from)
    .toArray()
    .map((r) => ({ hour: Number(r.hour), type: r.type }));
}

/** Adds a fog lot (tarnish bookkeeping, see fog.ts). */
export function addFogLot(sql: SqlStorage, uid: string, amount: number, now: number): void {
  if (amount > 0) sql.exec("INSERT INTO fog_lot (uid, acquired_at, amount) VALUES (?, ?, ?)", uid, now, amount);
}

/** Claims the player's jars inside the current transaction. */
export function claimJars(ctx: Ctx, p: PlayerRow): Pending {
  if (!ctx.pre.hours) throw new Error("claimJars without prefetched hours");
  const witnesses = readWitnesses(ctx.sql, ctx.uid, Math.floor(ctx.now / HOUR_MS) * HOUR_MS - 48 * HOUR_MS);
  const pend = pendingJars(p, ctx.pre.hours, witnesses, ctx.now);
  if (pend.grants.length === 0) {
    if (pend.to > p.last_claim_hour) ctx.sql.exec("UPDATE player SET last_claim_hour = ? WHERE uid = ?", pend.to, ctx.uid);
    return { ...pend, grants: [] };
  }
  const res = ctx.book.mint(ctx.pid, pend.grants, "harvest", `jar:${ctx.pid}:${pend.to}`, "jar_claim", { from: pend.from, to: pend.to });
  if (!res?.applied) return { ...pend, grants: [] };
  ctx.sql.exec("UPDATE player SET last_claim_hour = ? WHERE uid = ?", pend.to, ctx.uid);
  // Letters and the Campfire recap read "today's harvest" (local day of the camp city).
  const day = localDay(cityById(p.city).tz, ctx.now);
  for (const g of pend.grants) {
    ctx.sql.exec(
      "INSERT INTO harvest_log (uid, day, asset, amount) VALUES (?, ?, ?, ?) ON CONFLICT(uid, day, asset) DO UPDATE SET amount = amount + excluded.amount",
      ctx.uid, day, g.asset, g.amount,
    );
  }
  addFogLot(ctx.sql, ctx.uid, pend.grants.find((g) => g.asset === "fog_silver")?.amount ?? 0, ctx.now);
  return pend;
}

export function requirePlayer(p: PlayerRow | null): PlayerRow {
  if (!p) throw new GameError("CITY_NOT_SET", 409);
  return p;
}
