import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { H, T0, freshEconomy, key } from "./helpers";

describe("Game.sync", () => {
  it("new player sees 13 cities and null city", async () => {
    const { rpc } = await freshEconomy();
    const s = await rpc.sync("n", T0);
    expect(s.cities).toHaveLength(13);
    expect(s.player).toEqual({ city: null, packingUntil: null, relocationAvailableAt: null, accountCode: null });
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
});
