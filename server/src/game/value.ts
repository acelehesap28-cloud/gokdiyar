// Climate balancing (spec 04 §2.2): rarity factor and the per-city value budget.
import { CITIES, type City } from "../feeds/cities";
import { GAME, LIVE_MATERIALS, type LiveMaterial, type MaterialId } from "./config";

/** clamp((fRef / fLocal)^alpha, min, max); a city that never sees the weather gets the maximum. */
export function rarityFactor(fRef: number, fLocal: number): number {
  const { alpha, min, max } = GAME.yield;
  if (fLocal <= 0) return max;
  return Math.min(max, Math.max(min, Math.pow(fRef / fLocal, alpha)));
}

export const isLive = (m: MaterialId): m is LiveMaterial => (LIVE_MATERIALS as readonly MaterialId[]).includes(m);

/** Median of the cities' prior hours for a material and month (0 = January). */
export function fRef(m: MaterialId, month: number): number {
  if (!isLive(m)) return 0;
  const v = CITIES.map((c) => c.priorHours[m][month]!).sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

/** Unscaled, unwitnessed milli-units per window-hour (float). 0 for non-live materials. */
export function hourYieldMilliRaw(city: City, m: MaterialId, month: number): number {
  if (!isLive(m)) return 0;
  return GAME.materials[m]!.baseMilliPerHour * rarityFactor(fRef(m, month), city.priorHours[m][month]!);
}

/** Steady Draw value per month: 2 signatures + 1 rotating, 30 days. */
export function drawSvuPerMonth(): number {
  const d = GAME.steadyDraw;
  const units = (2 * d.perSignatureMilli + d.rotatingMilli) / 1000;
  return 30 * units * GAME.materials.fog_silver!.svuPerUnit;
}

/**
 * Expected monthly value of an engaged player in `city`: prior hours × the
 * integer per-hour yield `perHourMilli(m)` gives, plus the Steady Draw.
 */
export function expectedSvu(city: City, month: number, perHourMilli: (m: LiveMaterial) => number): number {
  let svu = drawSvuPerMonth();
  for (const m of LIVE_MATERIALS) {
    svu += (city.priorHours[m][month]! * Math.floor(perHourMilli(m)) * GAME.materials[m]!.svuPerUnit) / 1000;
  }
  return svu;
}

/** Scale on harvest so the city's expected monthly value equals the target (spec: 85–115 %). */
export function cityScale(city: City, month: number): number {
  let harvest = 0;
  for (const m of LIVE_MATERIALS) {
    harvest += (city.priorHours[m][month]! * hourYieldMilliRaw(city, m, month) * GAME.materials[m]!.svuPerUnit) / 1000;
  }
  const need = GAME.yield.targetMonthlySvu - drawSvuPerMonth();
  return harvest > 0 ? need / harvest : 0;
}
