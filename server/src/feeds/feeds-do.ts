import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import { CITIES, isCityId, type City, type CityId } from "./cities";
import { ERROR_BACKOFF_MS, MET_ATTRIBUTION, parseMet, refreshCity, type CacheEntry } from "./met";
import { classifyHour, type WeatherType } from "./weather-type";

const HOUR_MS = 60 * 60_000;
const HORIZON_HOURS = 48;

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
    for (const c of CITIES) await this.refresh(c, fetchFn, now); // one subrequest per city, sequential to be polite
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
