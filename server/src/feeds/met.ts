// MET Norway Locationforecast 2.0 client. Terms: identifying User-Agent,
// ≤ 4 decimals, honour Expires / If-Modified-Since, attribute "Data from MET Norway".
import type { City } from "./cities";

// Contact must be reachable by MET staff: the public org page (the repo itself is private).
export const MET_USER_AGENT = "Gokdiyar/0.1 https://github.com/gokdiyar-studio";
export const MET_ATTRIBUTION = "Data from MET Norway";
const TIMEOUT_MS = 8_000;
const DEFAULT_TTL_MS = 30 * 60_000;
export const ERROR_BACKOFF_MS = 5 * 60_000;

export type MetHour = {
  time: string;
  airTemperature?: number;
  relativeHumidity?: number;
  cloudAreaFraction?: number;
  cloudAreaFractionLow?: number;
  fogAreaFraction?: number;
  windSpeed?: number;
  windSpeedOfGust?: number;
  precipitation1h?: number;
  symbol1h?: string;
};

export type CacheEntry = {
  body: string | null; // raw MET JSON; null = placeholder written after a failed first fetch (backoff only)
  fetchedAt: number; // epoch ms of the last successful 200/304
  expires: number; // epoch ms; never call MET before this
  lastModified: string | null;
  stale: boolean; // true when the last refresh attempt failed
};

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
export const metUrl = (c: Pick<City, "lat" | "lon">) =>
  `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${round4(c.lat)}&lon=${round4(c.lon)}`;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Parses the MET JSON into hourly records (only steps that have a next_1_hours block). */
export function parseMet(body: string): MetHour[] {
  const j = JSON.parse(body) as { properties?: { timeseries?: unknown } };
  const ts = j?.properties?.timeseries;
  if (!Array.isArray(ts)) throw new Error("MET: no timeseries");
  const out: MetHour[] = [];
  for (const step of ts as { time?: unknown; data?: Record<string, { details?: Record<string, unknown>; summary?: { symbol_code?: unknown } }> }[]) {
    if (typeof step.time !== "string" || !step.data) continue;
    const d = step.data["instant"]?.details ?? {};
    const n1 = step.data["next_1_hours"];
    if (!n1) continue;
    const h: MetHour = { time: step.time };
    const set = <K extends keyof MetHour>(k: K, v: MetHour[K] | undefined) => {
      if (v !== undefined) h[k] = v;
    };
    set("airTemperature", num(d["air_temperature"]));
    set("relativeHumidity", num(d["relative_humidity"]));
    set("cloudAreaFraction", num(d["cloud_area_fraction"]));
    set("cloudAreaFractionLow", num(d["cloud_area_fraction_low"]));
    set("fogAreaFraction", num(d["fog_area_fraction"]));
    set("windSpeed", num(d["wind_speed"]));
    set("windSpeedOfGust", num(d["wind_speed_of_gust"]));
    set("precipitation1h", num(n1.details?.["precipitation_amount"]));
    if (typeof n1.summary?.symbol_code === "string") h.symbol1h = n1.summary.symbol_code;
    out.push(h);
  }
  if (out.length === 0) throw new Error("MET: empty timeseries");
  return out;
}

const parseDate = (s: string | null) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : null;
};

/**
 * Refreshes one city's cache entry. Never calls MET before `expires`; uses
 * If-Modified-Since; on any upstream failure keeps the last body and marks it
 * stale (and backs off for 5 minutes). Throws only when there is nothing cached.
 */
export async function refreshCity(city: City, prev: CacheEntry | null, fetchFn: typeof fetch, now: number = Date.now()): Promise<CacheEntry> {
  if (prev && now < prev.expires) return prev;
  const headers: Record<string, string> = { "User-Agent": MET_USER_AGENT, Accept: "application/json" };
  if (prev?.lastModified) headers["If-Modified-Since"] = prev.lastModified;
  const fail = (why: string): CacheEntry => {
    if (!prev) throw new Error(`MET ${city.id}: ${why}`);
    return { ...prev, stale: true, expires: now + ERROR_BACKOFF_MS };
  };
  let res: Response;
  try {
    res = await fetchFn(metUrl(city), { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    return fail(`network ${(e as Error).name}`);
  }
  const expires = parseDate(res.headers.get("expires")) ?? now + DEFAULT_TTL_MS;
  if (res.status === 304 && prev && prev.body !== null) {
    return { ...prev, fetchedAt: now, expires: Math.max(expires, now + 60_000), stale: false };
  }
  if (res.status !== 200) return fail(`status ${res.status}`);
  let body: string;
  try {
    body = await res.text(); // may fail mid-stream (timeout, reset)
    parseMet(body);
  } catch {
    return fail("body read or parse failed");
  }
  return { body, fetchedAt: now, expires: Math.max(expires, now + 60_000), lastModified: res.headers.get("last-modified"), stale: false };
}
