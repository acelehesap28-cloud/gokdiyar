import { env, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import type { FeedsDO } from "../../src/feeds/feeds-do";
import { createApp } from "../../src/index";
import { skyClock, skyEdge } from "../../src/routes/sky";
import { appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "../auth/keys";

let id: KeySet;
let ac: KeySet;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  id = await makeKeySet("id-1");
  ac = await makeKeySet("ac-1");
  app = createApp({ idJwks: id.jwks, appCheckJwks: ac.jwks });
});
afterEach(() => {
  vi.restoreAllMocks();
  skyClock.now = () => Date.now();
  skyEdge.reset();
});

const nowSec = () => Math.floor(Date.now() / 1000);
const BUCKET = 600_000;
// Each test runs in its own 10-minute bucket so the shared edge cache never leaks between tests.
let bucketNo = 0;
const inFreshBucket = (): number => {
  const t = (Math.floor(Date.now() / BUCKET) + 1000 + ++bucketNo * 3) * BUCKET + 1234;
  skyClock.now = () => t;
  return t;
};

async function authed(): Promise<Record<string, string>> {
  return {
    Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-sky"))),
    "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
  };
}
const get = (headers: Record<string, string>, e: unknown = env) => app.fetch(new Request("https://api.gokdiyar.test/v1/sky", { headers }), e as typeof env);

type Sky = { at: number; cities: { id: string; lat: number; lon: number; type: string | null }[] };

describe("GET /v1/sky", () => {
  it("401 without Authorization, without App Check, and with a forged App Check token", async () => {
    expect((await get({ "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()) })).status).toBe(401);
    expect((await get({ Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-sky"))) })).status).toBe(401);
    expect((await get({ ...(await authed()), "X-Firebase-AppCheck": await id.sign({}, appCheckOpts()) })).status).toBe(401);
  });

  it("200 with the 13 cities, their coordinates and the type FeedsDO has recorded (null where none)", async () => {
    const t = inFreshBucket();
    const hour = Math.floor(t / 3_600_000) * 3_600_000;
    const stub = env.FEEDS.get(env.FEEDS.idFromName("feeds"));
    await runInDurableObject(stub, (_i: FeedsDO, s) => {
      s.storage.sql.exec("INSERT OR REPLACE INTO weather_hour (city, start, type) VALUES ('ist', ?, 'fog'), ('lon', ?, 'rain')", hour, hour);
    });
    const res = await get(await authed());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, max-age=600");
    const body = (await res.json()) as Sky;
    expect(body.at).toBe(t);
    expect(body.cities.map((c) => c.id)).toEqual(CITIES.map((c) => c.id));
    expect(body.cities).toHaveLength(13);
    for (const c of body.cities) {
      const def = CITIES.find((x) => x.id === c.id)!;
      expect([c.lat, c.lon]).toEqual([def.lat, def.lon]);
    }
    const type = (cid: string) => body.cities.find((c) => c.id === cid)!.type;
    expect(type("ist")).toBe("fog");
    expect(type("lon")).toBe("rain");
    expect(type("sin")).toBeNull();
    expect(JSON.stringify(body)).not.toContain("uid-sky");
  });

  it("serves the second call in the same bucket from the shared edge cache, for another user too", async () => {
    inFreshBucket();
    const first = (await (await get(await authed())).json()) as Sky;
    const calls = vi.fn();
    const spy = { ...env, FEEDS: { idFromName: () => "x", get: () => ({ skyNow: () => { calls(); return []; } }) } };
    const second = await get(await authed(), spy);
    expect(second.status).toBe(200);
    expect(second.headers.get("cache-control")).toBe("private, max-age=600");
    expect(await second.json()).toEqual(first);
    expect(calls).not.toHaveBeenCalled();
  });

  it("FeedsDO throwing gives 200 with every type null, and that answer is not cached", async () => {
    inFreshBucket();
    const broken = { ...env, FEEDS: { idFromName: () => "x", get: () => ({ skyNow: () => { throw new Error("boom"); } }) } };
    const res = await get(await authed(), broken);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Sky;
    expect(body.cities).toHaveLength(13);
    expect(body.cities.every((c) => c.type === null)).toBe(true);
    expect(res.headers.get("cache-control")).toBe("no-store");
    // Same bucket, FeedsDO healthy again: the failure was not stored.
    const calls = vi.fn();
    const healthy = { ...env, FEEDS: { idFromName: () => "x", get: () => ({ skyNow: async () => { calls(); return [{ id: "ist", type: "rain" }]; } }) } };
    const next = (await (await get(await authed(), healthy)).json()) as Sky;
    expect(calls).toHaveBeenCalledOnce();
    expect(next.cities.find((c) => c.id === "ist")!.type).toBe("rain");
  });

  it("an async rejection from FeedsDO is handled the same way", async () => {
    inFreshBucket();
    const broken = { ...env, FEEDS: { idFromName: () => "x", get: () => ({ skyNow: () => Promise.reject(new Error("down")) }) } };
    const res = await get(await authed(), broken);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Sky).cities.every((c) => c.type === null)).toBe(true);
  });

  it("without an edge cache (workers.dev has none), the same bucket is served from the isolate memo", async () => {
    inFreshBucket();
    skyEdge.cache = () => null;
    const calls = vi.fn();
    const counting = { ...env, FEEDS: { idFromName: () => "x", get: () => ({ skyNow: async () => { calls(); return [{ id: "ist", type: "fog" }]; } }) } };
    const first = (await (await get(await authed(), counting)).json()) as Sky;
    const second = await get(await authed(), counting);
    expect(second.headers.get("cache-control")).toBe("private, max-age=600");
    expect(await second.json()).toEqual(first);
    expect(calls).toHaveBeenCalledOnce();
    // A new bucket asks FeedsDO again.
    inFreshBucket();
    await get(await authed(), counting);
    expect(calls).toHaveBeenCalledTimes(2);
  });
});
