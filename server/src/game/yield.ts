// Per-hour harvest (spec 04 §2.2): base × rarity(month) × city value scale × witness bonus.
import type { City } from "../feeds/cities";
import type { WeatherType } from "../feeds/weather-type";
import { GAME, MATERIAL_OF } from "./config";
import { cityScale, hourYieldMilliRaw, isLive } from "./value";

const monthFmt = new Map<string, Intl.DateTimeFormat>();

/** Calendar month (0 = January) of `ms` in time zone `tz`. */
export function monthIn(tz: string, ms: number): number {
  let f = monthFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "numeric" });
    monthFmt.set(tz, f);
  }
  return Number(f.format(ms)) - 1;
}

/** Milli-units one window-hour of `type` starting at `startMs` yields in `city`. 0 for none/non-live. */
export function hourYieldMilli(city: City, type: WeatherType, startMs: number, witnessed: boolean): number {
  if (type === "none") return 0;
  const m = MATERIAL_OF[type];
  if (!isLive(m)) return 0;
  const month = monthIn(city.tz, startMs);
  const base = hourYieldMilliRaw(city, m, month) * cityScale(city, month);
  return Math.floor(base * (witnessed ? 1 + GAME.yield.witnessBonus : 1));
}
