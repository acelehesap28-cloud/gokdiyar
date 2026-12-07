import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { cityById } from "../../src/feeds/cities";
import { hourYieldMilli } from "../../src/game/yield";
import { DAY, H, T0, freshEconomy, hourOf, key } from "./helpers";

const ist = cityById("ist");
const y = (type: "fog" | "rain" | "clear_night", start: number, w = false) => hourYieldMilli(ist, type, start, w);

async function balances(stub: DurableObjectStub<EconomyDO>, uid: string) {
  return runInDurableObject(stub, (_i: EconomyDO, s) => {
    const out: Record<string, number> = {};
    for (const r of s.storage.sql.exec<{ asset_id: string; amount: number }>(
      "SELECT a.asset_id, b.amount FROM account a JOIN balance b ON b.account_id = a.id WHERE a.owner_type = 'player' AND a.owner_id = ?", uid).toArray()) out[r.asset_id] = Number(r.amount);
    return out;
  });
}

/** Player in İstanbul since `start` (hour-aligned). */
async function setup(start = T0 - 30 * H) {
  const eco = await freshEconomy();
  await eco.rpc.act("p", key(), { type: "set_city", city: "ist" }, start);
  return eco;
}

describe("claim_jars", () => {
  it("only completed hours count", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 3 * H);
    feeds.set("ist", T0 - 3 * H, ["fog", "fog", "fog", "fog"]); // 07,08,09 complete; 10 is the current hour
    const r = await rpc.act("p", key(), { type: "claim_jars" }, T0 + 30 * 60_000);
    expect(r.status).toBe(200);
    expect((await balances(stub, "p")).fog_silver).toBe(y("fog", T0 - 3 * H) * 3);
  });

  it("jar caps at 24 h", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 30 * H);
    feeds.set("ist", T0 - 30 * H, Array(30).fill("fog"));
    await rpc.act("p", key(), { type: "claim_jars" }, T0);
    expect((await balances(stub, "p")).fog_silver).toBe(y("fog", T0) * 24);
  });

  it("second claim in same hour grants nothing", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 3 * H);
    feeds.set("ist", T0 - 3 * H, ["rain", "rain", "rain"]);
    await rpc.act("p", key(), { type: "claim_jars" }, T0 + 60_000);
    const second = await rpc.act("p", key(), { type: "claim_jars" }, T0 + 50 * 60_000);
    expect(second.status).toBe(200);
    expect((second.body as { grants: unknown[] }).grants).toEqual([]);
    expect((await balances(stub, "p")).rain_glass).toBe(y("rain", T0) * 3);
  });

  it("fog and rain hours in one claim → one journal, both balances", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 4 * H);
    feeds.set("ist", T0 - 4 * H, ["fog", "fog", "rain", "clear_night"]);
    const journalsBefore = await runInDurableObject(stub, (_i: EconomyDO, s) => Number(s.storage.sql.exec<{ n: number }>("SELECT COUNT(*) n FROM journal").one().n));
    await rpc.act("p", key(), { type: "claim_jars" }, T0);
    const b = await balances(stub, "p");
    expect(b.fog_silver).toBe(y("fog", T0) * 2);
    expect(b.rain_glass).toBe(y("rain", T0));
    expect(b.star_salt).toBe(y("clear_night", T0));
    const journalsAfter = await runInDurableObject(stub, (_i: EconomyDO, s) => Number(s.storage.sql.exec<{ n: number }>("SELECT COUNT(*) n FROM journal").one().n));
    expect(journalsAfter - journalsBefore).toBe(1);
  });

  it("witnessed 3-hour fog window pays 1.2× on all 3 hours", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 3 * H);
    feeds.set("ist", T0 - 3 * H, ["fog", "fog", "fog", "none"]);
    await rpc.sync("p", T0 - 2 * H + 10 * 60_000); // the app was open during hour 2 of the window
    await rpc.act("p", key(), { type: "claim_jars" }, T0 + 5 * 60_000);
    expect((await balances(stub, "p")).fog_silver).toBe(y("fog", T0, true) * 3);
  });

  it("packing hours yield nothing", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 40 * DAY);
    const moveAt = T0 - 80 * H;
    await rpc.act("p", key(), { type: "set_city", city: "brg" }, moveAt); // packing until T0 - 8 h
    feeds.set("brg", moveAt, Array(80).fill("rain"));
    await rpc.act("p", key(), { type: "claim_jars" }, T0);
    const brg = cityById("brg");
    expect((await balances(stub, "p")).rain_glass).toBe(hourYieldMilli(brg, "rain", T0, false) * 8);
  });

  it("missing late hour is claimed next time", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 3 * H);
    feeds.set("ist", T0 - 3 * H, ["fog", "fog"]); // 09:00 not recorded yet
    await rpc.act("p", key(), { type: "claim_jars" }, T0 + 60_000);
    feeds.set("ist", T0 - H, ["fog"]); // written late
    await rpc.act("p", key(), { type: "claim_jars" }, T0 + 2 * 60_000);
    expect((await balances(stub, "p")).fog_silver).toBe(y("fog", T0) * 3);
  });

  it("feeds down leaves state untouched", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 3 * H);
    feeds.set("ist", T0 - 3 * H, ["fog", "fog", "fog"]);
    feeds.down = true;
    const r = await rpc.act("p", key(), { type: "claim_jars" }, T0);
    expect(r).toEqual({ status: 503, body: { error: "FEEDS_UNAVAILABLE" } });
    const lc = await runInDurableObject(stub, (_i: EconomyDO, s) => Number(s.storage.sql.exec<{ h: number }>("SELECT last_claim_hour h FROM player WHERE uid = 'p'").one().h));
    expect(lc).toBe(hourOf(T0 - 3 * H));
    expect(await balances(stub, "p")).toEqual({});
  });

  it("claim before choosing a city → CITY_NOT_SET", async () => {
    const { stub, rpc } = await freshEconomy();
    expect(await rpc.act("nobody", key(), { type: "claim_jars" }, T0)).toEqual({ status: 409, body: { error: "CITY_NOT_SET" } });
  });

  it("relocation claims old jars first", async () => {
    const { stub, rpc, feeds } = await setup(T0 - 31 * DAY);
    feeds.set("ist", T0 - 5 * H, ["fog", "fog", "fog", "fog", "fog"]);
    await rpc.act("p", key(), { type: "set_city", city: "brg" }, T0 + 60_000);
    expect((await balances(stub, "p")).fog_silver).toBe(y("fog", T0) * 5);
  });
});
