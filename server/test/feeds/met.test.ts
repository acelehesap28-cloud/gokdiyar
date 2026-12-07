import { describe, expect, it } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import { MET_USER_AGENT, metUrl, refreshCity, type CacheEntry } from "../../src/feeds/met";
import fixture from "../fixtures/met-istanbul.json";

const IST = CITIES.find((c) => c.id === "ist")!;
const BODY = JSON.stringify(fixture);
const T0 = Date.UTC(2026, 11, 7, 13, 0, 0);

type Call = { url: string; headers: Headers };
function mockFetch(responder: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), headers: new Headers(init?.headers) };
    calls.push(call);
    return responder(call);
  }) as typeof fetch;
  return { fn, calls };
}
const ok = (body = BODY, expiresMs = T0 + 30 * 60_000, lastMod = "Mon, 07 Dec 2026 12:46:22 GMT") =>
  new Response(body, { status: 200, headers: { expires: new Date(expiresMs).toUTCString(), "last-modified": lastMod, "content-type": "application/json" } });

describe("MET Norway proxy", () => {
  it("keeps the Phase 0 cities' exact coordinates", () => {
    const pick = (id: string) => CITIES.filter((c) => c.id === id).map((c) => [c.id, c.lat, c.lon]);
    expect([...pick("ist"), ...pick("brg"), ...pick("dxb")]).toEqual([
      ["ist", 41.0082, 28.9784],
      ["brg", 60.3913, 5.3221],
      ["dxb", 25.2048, 55.2708],
    ]);
  });

  it("sends the identifying User-Agent and 4-decimal coordinates", async () => {
    const m = mockFetch(() => ok());
    const e = await refreshCity(IST, null, m.fn, T0);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]!.url).toBe("https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=41.0082&lon=28.9784");
    expect(m.calls[0]!.headers.get("user-agent")).toBe(MET_USER_AGENT);
    expect(MET_USER_AGENT).toBe("Gokdiyar/0.1 https://github.com/gokdiyar-studio"); // public org page MET can open
    expect(e.stale).toBe(false);
    expect(e.body).toBe(BODY);
    expect(metUrl({ ...IST, lat: 41.008249, lon: 28.97843 })).toContain("lat=41.0082&lon=28.9784");
  });

  it("never fetches before expires", async () => {
    const prev: CacheEntry = { body: BODY, fetchedAt: T0, expires: T0 + 30 * 60_000, lastModified: "x", stale: false };
    const m = mockFetch(() => ok());
    const e = await refreshCity(IST, prev, m.fn, T0 + 10 * 60_000);
    expect(m.calls).toHaveLength(0);
    expect(e).toBe(prev);
  });

  it("sends If-Modified-Since and keeps the cached body on 304", async () => {
    const prev: CacheEntry = { body: BODY, fetchedAt: T0, expires: T0 + 60_000, lastModified: "Mon, 07 Dec 2026 12:46:22 GMT", stale: true };
    const m = mockFetch(() => new Response(null, { status: 304, headers: { expires: new Date(T0 + 40 * 60_000).toUTCString() } }));
    const e = await refreshCity(IST, prev, m.fn, T0 + 5 * 60_000);
    expect(m.calls[0]!.headers.get("if-modified-since")).toBe(prev.lastModified);
    expect(e.body).toBe(BODY);
    expect(e.stale).toBe(false);
    expect(e.expires).toBe(Math.floor((T0 + 40 * 60_000) / 1000) * 1000);
  });

  it("serves stale on upstream error", async () => {
    const prev: CacheEntry = { body: BODY, fetchedAt: T0, expires: T0 + 60_000, lastModified: "x", stale: false };
    const e500 = await refreshCity(IST, prev, mockFetch(() => new Response("boom", { status: 500 })).fn, T0 + 5 * 60_000);
    expect(e500.body).toBe(BODY);
    expect(e500.stale).toBe(true);
    const timeout = await refreshCity(IST, prev, mockFetch(() => Promise.reject(new DOMException("timed out", "TimeoutError"))).fn, T0 + 5 * 60_000);
    expect(timeout.body).toBe(BODY);
    expect(timeout.stale).toBe(true);
    const garbage = await refreshCity(IST, prev, mockFetch(() => ok("{not json")).fn, T0 + 5 * 60_000);
    expect(garbage.body).toBe(BODY);
    expect(garbage.stale).toBe(true);
  });

  it("marks stale and backs off when the body read fails mid-stream", async () => {
    const prev: CacheEntry = { body: BODY, fetchedAt: T0, expires: T0 + 60_000, lastModified: "x", stale: false };
    const broken = new ReadableStream({ start(c) { c.error(new DOMException("timed out", "TimeoutError")); } });
    const e = await refreshCity(IST, prev, mockFetch(() => new Response(broken, { status: 200 })).fn, T0 + 5 * 60_000);
    expect(e.body).toBe(BODY);
    expect(e.stale).toBe(true);
    expect(e.expires).toBe(T0 + 10 * 60_000);
  });

  it("throws when there is no cache and upstream fails", async () => {
    await expect(refreshCity(IST, null, mockFetch(() => new Response("", { status: 503 })).fn, T0)).rejects.toThrow();
  });

  it("does not hammer MET after an error (backs off for 5 minutes)", async () => {
    const prev: CacheEntry = { body: BODY, fetchedAt: T0, expires: T0 + 60_000, lastModified: "x", stale: false };
    const failed = await refreshCity(IST, prev, mockFetch(() => new Response("", { status: 500 })).fn, T0 + 2 * 60_000);
    const m = mockFetch(() => ok());
    await refreshCity(IST, failed, m.fn, T0 + 3 * 60_000);
    expect(m.calls).toHaveLength(0);
  });
});
