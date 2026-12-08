import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { H, T0, freshEconomy, key } from "./helpers";

describe("Game.sync", () => {
  it("new player sees 13 cities and null city", async () => {
    const { rpc } = await freshEconomy();
    const s = await rpc.sync("n", T0);
    expect(s.cities).toHaveLength(13);
    expect(s.player).toEqual({ city: null, packingUntil: null, relocationAvailableAt: null, accountCode: null, dayOnPlanet: null, campUtcOffsetMin: null });
    expect(s.forecast).toEqual([]);
    expect(s.today).toEqual({ harvested: [], drew: false });
    expect(s.jars).toBeNull();
    expect(s.draw).toEqual({ available: false, day: null, grants: [] });
    expect(s.attribution).toBe("Data from MET Norway");
  });

  it("pending jar after a fog hour", async () => {
    const { rpc, feeds } = await freshEconomy();
    await rpc.act("p", key(), { type: "set_city", city: "ist" }, T0 - 2 * H);
    feeds.set("ist", T0 - 2 * H, ["fog", "fog", "rain"]);
    const s = await rpc.sync("p", T0 + 5 * 60_000);
    expect(s.jars.from).toBe(T0 - 2 * H);
    expect(s.jars.to).toBe(T0);
    expect(s.jars.grants.map((g: { asset: string }) => g.asset)).toEqual(["fog_silver"]);
    expect(s.weather.current).toBe("rain");
    expect(s.weather.windows.map((w: { type: string }) => w.type)).toEqual(["fog", "rain"]);
    expect(s.draw.available).toBe(true);
  });

  it("witness recorded once per hour", async () => {
    const { stub, rpc, feeds } = await freshEconomy();
    await rpc.act("w", key(), { type: "set_city", city: "ist" }, T0 - H);
    feeds.set("ist", T0, ["fog"]);
    const a = await rpc.sync("w", T0 + 60_000);
    await rpc.sync("w", T0 + 20 * 60_000);
    const n = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("SELECT 1 FROM witness WHERE uid = 'w'").toArray().length);
    expect(n).toBe(1);
    expect(a.jars.witnessedNow).toBe(true);
  });

  it("feeds down → 200 with jars null", async () => {
    const { rpc, feeds } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0 - 2 * H);
    feeds.down = true;
    const s = await rpc.sync("d", T0);
    expect(s.jars).toBeNull();
    expect(s.weather.current).toBeNull();
    expect(s.player.city).toBe("ist");
  });

  it("dayOnPlanet counts local days since the account started", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("day", key(), { type: "set_city", city: "ist" }, Date.UTC(2026, 11, 5, 20)); // 23:00 İstanbul, 5 Dec
    const s = await rpc.sync("day", Date.UTC(2026, 11, 7, 6)); // 09:00 İstanbul, 7 Dec
    expect(s.player.dayOnPlanet).toBe(3);
  });

  it("campUtcOffsetMin gives the camp clock's offset from UTC, DST included", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("off-ist", key(), { type: "set_city", city: "ist" }, T0 - H);
    expect((await rpc.sync("off-ist", T0)).player.campUtcOffsetMin).toBe(180);
    await rpc.act("off-lon", key(), { type: "set_city", city: "lon" }, Date.UTC(2026, 0, 10));
    expect((await rpc.sync("off-lon", Date.UTC(2026, 0, 10, 12))).player.campUtcOffsetMin).toBe(0);
    expect((await rpc.sync("off-lon", Date.UTC(2026, 6, 10, 12))).player.campUtcOffsetMin).toBe(60);
  });

  it("forecast has the next hours of the camp city", async () => {
    const { rpc, feeds } = await freshEconomy();
    await rpc.act("fc", key(), { type: "set_city", city: "ist" }, T0 - H);
    feeds.setForecast("ist", T0, ["fog", "fog", "rain"]);
    const s = await rpc.sync("fc", T0 + 60_000);
    expect(s.forecast.map((h: { type: string }) => h.type)).toEqual(["fog", "fog", "rain"]);
  });

  it("today sums this local day's harvest only, and whether the draw was taken", async () => {
    const { rpc, feeds } = await freshEconomy();
    await rpc.act("td", key(), { type: "set_city", city: "ist" }, T0 - 30 * H);
    feeds.set("ist", T0 - 30 * H, Array(30).fill("fog"));
    await rpc.act("td", key(), { type: "claim_jars" }, T0 - 20 * H); // previous local day
    await rpc.act("td", key(), { type: "claim_jars" }, T0); // 13:00 İstanbul today
    await rpc.act("td", key(), { type: "claim_draw" }, T0);
    const s = await rpc.sync("td", T0 + H);
    const fog = s.today.harvested.find((g: { asset: string }) => g.asset === "fog_silver");
    expect(fog.amount).toBeGreaterThan(0);
    expect(s.today.drew).toBe(true);
    const all = await rpc.sync("td", T0 + H);
    expect(all.today.harvested).toEqual(s.today.harvested);
    // yesterday's claim is not counted: today's amount equals hours claimed today only
    expect(fog.amount).toBeLessThan(30 * 1000 * 5);
  });

  it("feeds down → forecast []", async () => {
    const { rpc, feeds } = await freshEconomy();
    await rpc.act("fd", key(), { type: "set_city", city: "ist" }, T0 - H);
    feeds.down = true;
    expect((await rpc.sync("fd", T0)).forecast).toEqual([]);
  });
});
