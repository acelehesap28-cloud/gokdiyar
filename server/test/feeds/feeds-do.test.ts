import { createExecutionContext, createScheduledController, env, runInDurableObject, waitOnExecutionContext } from "cloudflare:test";
import type { Env } from "../../src/env";
import worker from "../../src/index";
import { describe, expect, it } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import type { FeedsDO } from "../../src/feeds/feeds-do";
import fixture from "../fixtures/met-istanbul.json";

const BODY = JSON.stringify(fixture);
const firstHour = Date.parse((fixture as { properties: { timeseries: { time: string }[] } }).properties.timeseries[0]!.time);

describe("FeedsDO", () => {
  it("persists refreshed cities and serves classified hours, stale after an outage", async () => {
    const stub = env.FEEDS.get(env.FEEDS.newUniqueId());
    const out = await runInDurableObject(stub, async (inst: FeedsDO) => {
      let calls = 0;
      const okFetch = (async () => {
        calls++;
        return new Response(BODY, { status: 200, headers: { expires: new Date(firstHour + 30 * 60_000).toUTCString(), "last-modified": "Mon, 07 Dec 2026 12:46:22 GMT" } });
      }) as typeof fetch;
      await inst.refreshAll(okFetch, firstHour);
      const fresh = inst.weather("ist", firstHour)!;
      // An hour later MET is down: the cache is served, marked stale.
      const downFetch = (async () => new Response("", { status: 502 })) as typeof fetch;
      await inst.refreshAll(downFetch, firstHour + 60 * 60_000);
      const stale = inst.weather("ist", firstHour)!;
      return { calls, fresh, stale, cities: CITIES.map((c) => inst.read(c.id) !== null) };
    });
    expect(out.calls).toBe(CITIES.length); // one MET call per city
    expect(out.cities).toEqual(CITIES.map(() => true));
    expect(out.fresh.stale).toBe(false);
    expect(out.fresh.attribution).toBe("Data from MET Norway");
    expect(out.fresh.hours.length).toBeGreaterThan(24);
    expect(out.stale.stale).toBe(true);
    expect(out.stale.hours).toEqual(out.fresh.hours);
  });

  it("rejects unknown cities", async () => {
    const stub = env.FEEDS.get(env.FEEDS.newUniqueId());
    const res = await stub.fetch("https://feeds/weather?city=paris");
    expect(res.status).toBe(400);
  });
});

describe("FeedsDO backoff and cron", () => {
  it("empty cache + MET down backs off (persisted)", async () => {
    const stub = env.FEEDS.get(env.FEEDS.newUniqueId());
    const out = await runInDurableObject(stub, async (inst: FeedsDO) => {
      let calls = 0;
      const down = (async () => {
        calls++;
        return new Response("", { status: 503 });
      }) as typeof fetch;
      const ist = CITIES.find((c) => c.id === "ist")!;
      await inst.refresh(ist, down, firstHour);
      await inst.refresh(ist, down, firstHour + 60_000);
      const afterOneMinute = calls;
      const w = inst.weather("ist", firstHour);
      await inst.refresh(ist, down, firstHour + 6 * 60_000);
      return { afterOneMinute, w, total: calls };
    });
    expect(out.afterOneMinute).toBe(1);
    expect(out.w).toBeNull();
    expect(out.total).toBe(2);
  });

  it("scheduled handler refreshes all cities", async () => {
    let calls = 0;
    const fakeEnv = {
      FEEDS: { idFromName: (n: string) => n, get: (_id: unknown) => ({ refreshAll: async () => void calls++ }) },
    } as unknown as Env;
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController(), fakeEnv, ctx);
    await waitOnExecutionContext(ctx);
    expect(calls).toBe(1);
  });
});
