import type { Context } from "hono";
import { CITIES, type CityId } from "../feeds/cities";
import type { WeatherType } from "../feeds/weather-type";
import type { Env } from "../env";
import { feedsFromEnv } from "../game/feeds-source";

export type SkyResponse = { at: number; cities: { id: CityId; lat: number; lon: number; type: WeatherType | null }[] };

const BUCKET_MS = 10 * 60_000;
const json = (body: SkyResponse, cacheControl: string) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl } });

/** Tests only: lets a test move the 10-minute bucket without breaking token validation. */
export const skyClock = { now: (): number => Date.now() };

/** The edge cache, or null where it does not exist (some test and dev runtimes). */
function edgeCache(): Cache | null {
  try {
    return (globalThis as { caches?: { default?: Cache } }).caches?.default ?? null;
  } catch {
    return null;
  }
}

/**
 * Tests only: swap the edge cache (null = none, as on *.workers.dev, where the Cache API is a
 * no-op) and clear the isolate memo.
 */
export const skyEdge = {
  cache: edgeCache as () => Cache | null,
  reset(): void {
    this.cache = edgeCache;
    memo = null;
  },
};

/** Last good answer in this isolate: works where the Cache API does not (workers.dev). */
let memo: { bucket: number; text: string } | null = null;

/**
 * GET /v1/sky: each camp city's current weather type (the globe's sky echoes). Auth is checked by
 * the /v1/* middleware before this runs. The body holds no user data, so one copy per 10-minute
 * bucket is shared by every user at the edge: at most one FeedsDO call per bucket per location.
 */
export async function skyHandler(c: Context<{ Bindings: Env; Variables: { uid: string } }>): Promise<Response> {
  const now = skyClock.now();
  const bucket = Math.floor(now / BUCKET_MS);
  if (memo && memo.bucket === bucket) {
    return new Response(memo.text, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=600" } });
  }
  const cache = skyEdge.cache();
  // Synthetic key: the bucket is the only variable. Never the caller's URL, headers or token.
  const cacheKey = new Request(`https://sky.gokdiyar.invalid/v1/sky/${bucket}`);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return new Response(hit.body, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=600" } });
    } catch {
      // A broken cache is a miss.
    }
  }

  let types: ReadonlyMap<CityId, WeatherType | null>;
  let ok = true;
  try {
    types = new Map((await feedsFromEnv(c.env).skyNow(now)).map((e) => [e.id, e.type] as const));
  } catch (e) {
    console.error("sky: feeds unavailable", (e as Error).message);
    types = new Map();
    ok = false;
  }
  const body: SkyResponse = { at: now, cities: CITIES.map((city) => ({ id: city.id, lat: city.lat, lon: city.lon, type: types.get(city.id) ?? null })) };
  if (!ok) return json(body, "no-store"); // never cached: the next call retries
  memo = { bucket, text: JSON.stringify(body) };
  if (cache) {
    // The edge copy is shared and public; the copy the client receives stays private.
    const put = cache.put(cacheKey, json(body, "public, max-age=600")).catch(() => undefined);
    try {
      c.executionCtx.waitUntil(put);
    } catch {
      await put; // no execution context (tests): finish before returning
    }
  }
  return json(body, "private, max-age=600");
}
