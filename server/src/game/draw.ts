// Steady Draw (spec 04 §2.2): a small daily grant so no one is ever at zero.
import { cityById, type City } from "../feeds/cities";
import { GameError } from "./actions";
import type { Grant } from "./book";
import { GAME, LIVE_MATERIALS, type MaterialId } from "./config";
import type { Ctx } from "./game";
import { addFogLot, requirePlayer } from "./jars";
import { DAY_MS, type PlayerRow } from "./player";

const dayFmt = new Map<string, Intl.DateTimeFormat>();

/** Local calendar date YYYY-MM-DD of `now` in `tz`. */
export function localDay(tz: string, now: number): string {
  let f = dayFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFmt.set(tz, f);
  }
  return f.format(now);
}

/** This week's trade-wind material (Monday-aligned UTC weeks), never one of the city's signatures. */
export function rotatingMaterial(now: number, signature: readonly MaterialId[]): MaterialId {
  const week = Math.floor((Math.floor(now / DAY_MS) + 3) / 7);
  const live = LIVE_MATERIALS;
  for (let i = 0; i < live.length; i++) {
    const m = live[(week + i) % live.length]!;
    if (!signature.includes(m)) return m;
  }
  return live[week % live.length]!;
}

export function drawGrants(city: City, now: number): Grant[] {
  const d = GAME.steadyDraw;
  return [
    { asset: city.signature[0], amount: d.perSignatureMilli },
    { asset: city.signature[1], amount: d.perSignatureMilli },
    { asset: rotatingMaterial(now, city.signature), amount: d.rotatingMilli },
  ];
}

/** True when the player has not drawn on the current local day of their city (or any later one). */
export function drawAvailable(lastDay: string | null, day: string): boolean {
  return lastDay === null || day > lastDay;
}

/**
 * A new local day in the current city AND in the city of the last draw, so
 * moving to a city whose day has already turned never pays twice.
 */
export function canDraw(p: PlayerRow, day: string, now: number): boolean {
  if (!drawAvailable(p.last_draw_day, day)) return false;
  return !p.last_draw_tz || drawAvailable(p.last_draw_day, localDay(p.last_draw_tz, now));
}

export function claimDraw(ctx: Ctx): { grants: Grant[]; day: string } {
  const p = requirePlayer(ctx.player);
  const city = cityById(p.city);
  const day = localDay(city.tz, ctx.now);
  if (!canDraw(p, day, ctx.now)) throw new GameError("DRAW_ALREADY_CLAIMED", 409);
  const grants = drawGrants(city, ctx.now);
  const res = ctx.book.mint(ctx.pid, grants, "draw", `draw:${ctx.pid}:${day}`, "draw_claim", { day });
  if (!res?.applied) throw new GameError("DRAW_ALREADY_CLAIMED", 409);
  ctx.sql.exec("UPDATE player SET last_draw_day = ?, last_draw_tz = ? WHERE uid = ?", day, city.tz, ctx.uid);
  addFogLot(ctx.sql, ctx.uid, grants.filter((g) => g.asset === "fog_silver").reduce((s, g) => s + g.amount, 0), ctx.now);
  return { grants, day };
}
