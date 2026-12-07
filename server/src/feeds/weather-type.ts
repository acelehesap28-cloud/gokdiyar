// Hour → sky material trigger (plan § 2.2). Order decides ties: frost, rain,
// fog, wind, heat, clear night. Thresholds are Phase 0 constants; city
// percentiles replace the heat threshold later.
import type { MetHour } from "./met";

export type WeatherType = "fog" | "rain" | "heat" | "frost" | "wind" | "clear_night" | "none";

export const THRESHOLDS = {
  rainMmPerHour: 0.5,
  heatC: 24,
  frostC: -2,
  gustMs: 10,
  gustFromMeanFactor: 1.4, // compact API has no gust: estimate gust ≈ 1.4 × mean wind
  fogHumidity: 95,
  fogLowCloud: 80,
  clearNightCloud: 20,
} as const;

export function classifyHour(h: MetHour): WeatherType {
  const sym = h.symbol1h ?? "";
  const t = h.airTemperature;
  if (/snow|sleet|hail/.test(sym) || (t !== undefined && t <= THRESHOLDS.frostC)) return "frost";
  if ((h.precipitation1h ?? 0) >= THRESHOLDS.rainMmPerHour) return "rain";
  const lowCloud = h.cloudAreaFractionLow ?? h.fogAreaFraction;
  if (sym.startsWith("fog") || ((h.relativeHumidity ?? 0) >= THRESHOLDS.fogHumidity && (lowCloud ?? 0) >= THRESHOLDS.fogLowCloud)) return "fog";
  const gust = h.windSpeedOfGust ?? (h.windSpeed !== undefined ? h.windSpeed * THRESHOLDS.gustFromMeanFactor : 0);
  if (gust >= THRESHOLDS.gustMs) return "wind";
  if (t !== undefined && t >= THRESHOLDS.heatC) return "heat";
  if (sym.endsWith("_night") && (h.cloudAreaFraction ?? 100) <= THRESHOLDS.clearNightCloud) return "clear_night";
  return "none";
}
