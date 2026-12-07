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

describe("FeedsDO weather hour history", () => {
  const H = 3_600_000;
  const t13 = Date.UTC(2026, 11, 7, 13, 20);
  const okFetch = (() => {
    const f = (async () => new Response(BODY, { status: 200, headers: { expires: new Date(t13 + 50 * 60_000).toUTCString() } })) as typeof fetch;
    return f;
  })();
  const downFetch = (async () => new Response("", { status: 502 })) as typeof fetch;
  const fresh = () => env.FEEDS.get(env.FEEDS.newUniqueId());

  it("pass records the current hour", async () => {
    const rows = await runInDurableObject(fresh(), async (inst: FeedsDO) => {
      await inst.refreshAll(okFetch, t13);
      return inst.hours("ist", Date.UTC(2026, 11, 7, 13), Date.UTC(2026, 11, 7, 14));
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.start).toBe(Date.UTC(2026, 11, 7, 13));
    expect(typeof rows[0]!.type).toBe("string");
  });

  it("records even when cache is unexpired and no fetch happens", async () => {
    const out = await runInDurableObject(fresh(), async (inst: FeedsDO) => {
      await inst.refreshAll(okFetch, t13 - 10 * 60_000); // 13:10, expires 14:10
      let calls = 0;
      const counting = (async () => {
        calls++;
        return new Response(BODY);
      }) as typeof fetch;
      await inst.refreshAll(counting, t13 + 40 * 60_000 + H - H); // 14:00 — still before expiry
      return { calls, rows: inst.hours("ist", Date.UTC(2026, 11, 7, 13), Date.UTC(2026, 11, 7, 15)) };
    });
    expect(out.calls).toBe(0);
    expect(out.rows.map((r) => r.start)).toEqual([Date.UTC(2026, 11, 7, 13), Date.UTC(2026, 11, 7, 14)]);
  });

  it("records from stale cache during MET outage", async () => {
    const rows = await runInDurableObject(fresh(), async (inst: FeedsDO) => {
      await inst.refreshAll(okFetch, t13);
      await inst.refreshAll(downFetch, t13 + 2 * H);
      return inst.hours("ist", Date.UTC(2026, 11, 7, 15), Date.UTC(2026, 11, 7, 16));
    });
    expect(rows).toHaveLength(1);
  });

  it("placeholder cache records nothing", async () => {
    const rows = await runInDurableObject(fresh(), async (inst: FeedsDO) => {
      await inst.refreshAll(downFetch, t13);
      return inst.hours("ist", 0, Number.MAX_SAFE_INTEGER);
    });
    expect(rows).toEqual([]);
  });

  it("later pass in the same hour overwrites and currentType reads the row", async () => {
    const out = await runInDurableObject(fresh(), async (inst: FeedsDO, state) => {
      await inst.refreshAll(okFetch, t13);
      state.storage.sql.exec("UPDATE weather_hour SET type = 'none' WHERE city = 'ist'");
      await inst.refreshAll(okFetch, t13 + 5 * 60_000);
      return { rows: inst.hours("ist", 0, Number.MAX_SAFE_INTEGER), cur: inst.currentType("ist", t13), none: inst.currentType("ist", t13 + 30 * H) };
    });
    expect(out.rows).toHaveLength(1);
    expect(out.cur).toBe(out.rows[0]!.type);
    expect(out.none).toBeNull();
  });

  it("rows older than 8 days pruned", async () => {
    const rows = await runInDurableObject(fresh(), async (inst: FeedsDO, state) => {
      state.storage.sql.exec("INSERT INTO weather_hour (city, start, type) VALUES ('ist', ?, 'fog')", t13 - 9 * 24 * H);
      await inst.refreshAll(okFetch, t13);
      return inst.hours("ist", 0, Number.MAX_SAFE_INTEGER);
    });
    expect(rows).toHaveLength(1);
  });
});
