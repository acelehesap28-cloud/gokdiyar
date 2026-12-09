import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import { CITIES, isCityId, type City, type CityId } from "./cities";
import { ERROR_BACKOFF_MS, MET_ATTRIBUTION, parseMet, refreshCity, type CacheEntry } from "./met";
import { classifyHour, type WeatherType } from "./weather-type";
import type { WeatherHour } from "../game/windows";

const HOUR_MS = 60 * 60_000;
const HORIZON_HOURS = 48;
const HISTORY_MS = 8 * 24 * HOUR_MS;

export type WeatherResponse = {
  city: CityId;
  fetchedAt: number;
  stale: boolean;
  attribution: string;
  hours: { time: string; type: WeatherType }[];
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

/** External feeds. Phase 0: MET Norway weather for 3 cities, refreshed hourly by alarm. */
export class FeedsDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS met_cache (
        city TEXT PRIMARY KEY, body TEXT, fetched_at INTEGER NOT NULL,
        expires INTEGER NOT NULL, last_modified TEXT, stale INTEGER NOT NULL)`);
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS weather_hour (
        city TEXT NOT NULL, start INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY (city, start))`);
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS forecast_hour (
        city TEXT NOT NULL, start INTEGER NOT NULL, type TEXT NOT NULL, PRIMARY KEY (city, start))`);
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + 5_000);
    });
  }

  read(city: CityId): CacheEntry | null {
    const rows = this.ctx.storage.sql
      .exec<{ body: string | null; fetched_at: number; expires: number; last_modified: string | null; stale: number }>(
        "SELECT body, fetched_at, expires, last_modified, stale FROM met_cache WHERE city = ?",
        city,
      )
      .toArray();
    const r = rows[0];
    return r ? { body: r.body, fetchedAt: Number(r.fetched_at), expires: Number(r.expires), lastModified: r.last_modified, stale: Number(r.stale) === 1 } : null;
  }

  private write(city: CityId, e: CacheEntry) {
    this.ctx.storage.sql.exec(
      `INSERT INTO met_cache (city, body, fetched_at, expires, last_modified, stale) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(city) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at, expires = excluded.expires,
       last_modified = excluded.last_modified, stale = excluded.stale`,
      city, e.body, e.fetchedAt, e.expires, e.lastModified, e.stale ? 1 : 0,
    );
  }

  /** Refreshes one city (respecting Expires); returns null if nothing is cached and MET is down. */
  async refresh(city: City, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<CacheEntry | null> {
    const prev = this.read(city.id);
    try {
      const next = await refreshCity(city, prev, fetchFn, now);
      if (next !== prev) this.write(city.id, next);
      return next;
    } catch (e) {
      // Nothing cached and MET is down: store a placeholder so the next calls back off.
      console.error("feeds: refresh failed", city.id, (e as Error).message);
      this.write(city.id, { body: null, fetchedAt: now, expires: now + ERROR_BACKOFF_MS, lastModified: null, stale: true });
      return null;
    }
  }

  async refreshAll(fetchFn: typeof fetch = fetch, now = Date.now()): Promise<void> {
    for (const c of CITIES) {
      await this.refresh(c, fetchFn, now); // one subrequest per city, sequential to be polite
      this.recordHour(c.id, now);
    }
    this.ctx.storage.sql.exec("DELETE FROM weather_hour WHERE start < ?", now - HISTORY_MS);
  }

  /**
   * Stores the classification of the hour containing `now` from whatever
   * forecast is cached (fresh or stale). A placeholder or a cache without that
   * hour records nothing: a missed hour yields no harvest.
   */
  private recordHour(city: CityId, now: number): void {
    const e = this.read(city);
    if (!e || e.body === null) return;
    const start = Math.floor(now / HOUR_MS) * HOUR_MS;
    let parsed;
    try {
      parsed = parseMet(e.body);
    } catch {
      return;
    }
    // Keep the next 48 classified forecast hours for letters (replaced on every pass).
    this.ctx.storage.sql.exec("DELETE FROM forecast_hour WHERE city = ?", city);
    for (const h of parsed) {
      const t = Date.parse(h.time);
      if (t >= start && t < start + HORIZON_HOURS * HOUR_MS) {
        this.ctx.storage.sql.exec("INSERT OR REPLACE INTO forecast_hour (city, start, type) VALUES (?, ?, ?)", city, t, classifyHour(h));
      }
    }
    const hour = parsed.find((h) => Date.parse(h.time) === start);
    if (!hour) return;
    this.ctx.storage.sql.exec(
      "INSERT INTO weather_hour (city, start, type) VALUES (?, ?, ?) ON CONFLICT(city, start) DO UPDATE SET type = excluded.type",
      city, start, classifyHour(hour),
    );
  }

  /** Recorded hours with from ≤ start < to, ascending (RPC). */
  hours(city: CityId, from: number, to: number): WeatherHour[] {
    return this.ctx.storage.sql
      .exec<{ start: number; type: WeatherType }>("SELECT start, type FROM weather_hour WHERE city = ? AND start >= ? AND start < ? ORDER BY start", city, from, to)
      .toArray()
      .map((r) => ({ start: Number(r.start), type: r.type }));
  }

  /** The next forecast hours from the hour containing `now` (RPC, at most 18). */
  forecast(city: CityId, now: number): WeatherHour[] {
    return this.ctx.storage.sql
      .exec<{ start: number; type: WeatherType }>("SELECT start, type FROM forecast_hour WHERE city = ? AND start >= ? ORDER BY start LIMIT 18", city, Math.floor(now / HOUR_MS) * HOUR_MS)
      .toArray()
      .map((r) => ({ start: Number(r.start), type: r.type }));
  }

  /** Recorded type of the hour containing `now`, or null if that hour has no row (RPC). */
  currentType(city: CityId, now: number): WeatherType | null {
    const rows = this.ctx.storage.sql
      .exec<{ type: WeatherType }>("SELECT type FROM weather_hour WHERE city = ? AND start = ?", city, Math.floor(now / HOUR_MS) * HOUR_MS)
      .toArray();
    return rows.length ? rows[0]!.type : null;
  }

  /** Current type of every camp city from the recorded hours only: never fetches MET (RPC). */
  skyNow(now: number): { id: CityId; type: WeatherType | null }[] {
    return CITIES.map((c) => ({ id: c.id, type: this.currentType(c.id, now) }));
  }

  override async alarm(): Promise<void> {
    try {
      await this.refreshAll();
    } finally {
      await this.ctx.storage.setAlarm(Date.now() + HOUR_MS);
    }
  }

  weather(cityId: CityId, now = Date.now()): WeatherResponse | null {
    const e = this.read(cityId);
    if (!e || e.body === null) return null;
    const from = now - HOUR_MS;
    const to = now + HORIZON_HOURS * HOUR_MS;
    const hours = parseMet(e.body)
      .filter((h) => {
        const t = Date.parse(h.time);
        return t >= from && t <= to;
      })
      .map((h) => ({ time: h.time, type: classifyHour(h) }));
    return { city: cityId, fetchedAt: e.fetchedAt, stale: e.stale, attribution: MET_ATTRIBUTION, hours };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/weather") {
      const id = url.searchParams.get("city") ?? "";
      if (!isCityId(id)) return json({ error: "unknown_city" }, 400);
      const cached = this.read(id);
      if (!cached || (cached.body === null && Date.now() >= cached.expires)) await this.refresh(CITIES.find((c) => c.id === id)!);
      const w = this.weather(id);
      return w ? json(w) : json({ error: "unavailable" }, 503);
    }
    return json({ error: "not_found" }, 404);
  }
}
