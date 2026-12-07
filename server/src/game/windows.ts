import type { WeatherType } from "../feeds/weather-type";

export const HOUR_MS = 3_600_000;

/** One recorded hour of a city's weather: UTC hour start (ms) and its type. */
export type WeatherHour = { start: number; type: WeatherType };
export type SkyWindow = { type: Exclude<WeatherType, "none">; start: number; end: number };

/** Maximal runs of one non-"none" type over consecutive hours (one hour = a 60-minute window). */
export function detectWindows(hours: readonly WeatherHour[]): SkyWindow[] {
  const out: SkyWindow[] = [];
  const sorted = [...hours].sort((a, b) => a.start - b.start);
  for (const h of sorted) {
    if (h.type === "none") continue;
    const last = out[out.length - 1];
    if (last && last.type === h.type && last.end === h.start) last.end = h.start + HOUR_MS;
    else out.push({ type: h.type, start: h.start, end: h.start + HOUR_MS });
  }
  return out;
}
