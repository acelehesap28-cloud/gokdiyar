import type { CityId } from "../feeds/cities";
import { GAME } from "./config";
import { GameError } from "./actions";
import { HOUR_MS } from "./windows";

export const DAY_MS = 24 * HOUR_MS;

export type PlayerRow = {
  uid: string;
  created_at: number;
  city: CityId;
  city_set_at: number;
  packing_until: number;
  last_claim_hour: number;
  last_draw_day: string | null;
  last_seen_day: string | null;
};

export function readPlayer(sql: SqlStorage, uid: string): PlayerRow | null {
  const r = sql.exec<PlayerRow>("SELECT * FROM player WHERE uid = ?", uid).toArray()[0];
  if (!r) return null;
  return {
    ...r,
    created_at: Number(r.created_at),
    city_set_at: Number(r.city_set_at),
    packing_until: Number(r.packing_until),
    last_claim_hour: Number(r.last_claim_hour),
  };
}

export const relocationAvailableAt = (p: PlayerRow) => p.city_set_at + GAME.relocation.cooldownDays * DAY_MS;

/**
 * Chooses or changes the camp city. Moving needs 30 days since the last choice
 * and starts 72 h of packing (no harvest). The caller claims the old city's
 * jars first (inside the same transaction).
 */
export function setCity(sql: SqlStorage, p: PlayerRow | null, uid: string, city: CityId, now: number): PlayerRow {
  const hour = Math.floor(now / HOUR_MS) * HOUR_MS;
  if (!p) {
    sql.exec(
      "INSERT INTO player (uid, created_at, city, city_set_at, packing_until, last_claim_hour) VALUES (?, ?, ?, ?, 0, ?)",
      uid, now, city, now, hour,
    );
    return readPlayer(sql, uid)!;
  }
  if (p.city === city) return p;
  if (now < relocationAvailableAt(p)) throw new GameError("RELOCATION_COOLDOWN", 409);
  const packingUntil = now + GAME.relocation.packingHours * HOUR_MS;
  sql.exec(
    "UPDATE player SET city = ?, city_set_at = ?, packing_until = ?, last_claim_hour = ? WHERE uid = ?",
    city, now, packingUntil, Math.max(p.last_claim_hour, hour), uid,
  );
  return readPlayer(sql, uid)!;
}

export const playerView = (p: PlayerRow | null) => ({
  city: p?.city ?? null,
  packingUntil: p && p.packing_until > 0 ? p.packing_until : null,
  relocationAvailableAt: p ? relocationAvailableAt(p) : null,
});
