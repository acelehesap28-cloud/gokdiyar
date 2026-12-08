import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { H, T0, freshEconomy, key, balancesOf } from "./helpers";

const MIN = 60_000;
type B = Record<string, number>;
const balances = (stub: DurableObjectStub<EconomyDO>, uid: string) => balancesOf(stub, uid);

/** A player in İstanbul with jars full of fog and rain (14 h fog, 9 h rain claimed + one draw). */
async function rich() {
  const eco = await freshEconomy();
  await eco.rpc.act("c", key(), { type: "set_city", city: "ist" }, T0 - 23 * H);
  eco.feeds.set("ist", T0 - 23 * H, [...Array(14).fill("fog"), ...Array(9).fill("rain")]);
  await eco.rpc.act("c", key(), { type: "claim_jars" }, T0);
  await eco.rpc.act("c", key(), { type: "claim_draw" }, T0);
  return eco;
}

describe("Fog Flask", () => {
  it("burns 3 fog + 1 rain in one journal, collect after 30 min", async () => {
    const { stub, rpc } = await rich();
    const before = await balances(stub, "c");
    const s = await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0 + MIN);
    expect(s.status).toBe(200);
    const { craftId, readyAt } = s.body as { craftId: string; readyAt: number };
    expect(readyAt).toBe(T0 + 31 * MIN);
    const mid = await balances(stub, "c");
    expect(before.fog_silver! - mid.fog_silver!).toBe(3000);
    expect(before.rain_glass! - mid.rain_glass!).toBe(1000);
    const c = await rpc.act("c", key(), { type: "craft_collect", craftId }, T0 + 31 * MIN);
    expect(c.status).toBe(200);
    expect((await balances(stub, "c")).fog_flask).toBe(1);
  });

  it("early collect → CRAFT_NOT_READY", async () => {
    const { rpc } = await rich();
    const { craftId } = (await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).body as { craftId: string };
    expect(await rpc.act("c", key(), { type: "craft_collect", craftId }, T0 + 29 * MIN)).toEqual({ status: 409, body: { error: "CRAFT_NOT_READY" } });
  });

  it("CRAFT_NOT_READY is not stored under the key: the same key collects once ready", async () => {
    const { rpc } = await rich();
    const { craftId } = (await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).body as { craftId: string };
    const k = key();
    expect((await rpc.act("c", k, { type: "craft_collect", craftId }, T0 + 29 * MIN)).body).toEqual({ error: "CRAFT_NOT_READY" });
    expect((await rpc.act("c", k, { type: "craft_collect", craftId }, T0 + 30 * MIN)).status).toBe(200);
  });

  it("fourth concurrent craft → CRAFT_QUEUE_FULL", async () => {
    const { rpc } = await rich();
    for (let i = 0; i < 3; i++) expect((await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).status).toBe(200);
    expect(await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).toEqual({ status: 409, body: { error: "CRAFT_QUEUE_FULL" } });
  });

  it("another player's craft → UNKNOWN_CRAFT", async () => {
    const { rpc } = await rich();
    const { craftId } = (await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).body as { craftId: string };
    expect(await rpc.act("thief", key(), { type: "craft_collect", craftId }, T0 + H)).toEqual({ status: 404, body: { error: "UNKNOWN_CRAFT" } });
  });

  it("not enough fog → INSUFFICIENT_FUNDS, nothing changes", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("poor", key(), { type: "set_city", city: "ist" }, T0);
    expect(await rpc.act("poor", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).toEqual({ status: 409, body: { error: "INSUFFICIENT_FUNDS" } });
    expect(await balances(stub, "poor")).toEqual({});
  });

  it("flask_store protects at most 20 units", async () => {
    const { stub, rpc } = await rich();
    const { craftId } = (await rpc.act("c", key(), { type: "craft_start", recipe: "fog_flask" }, T0)).body as { craftId: string };
    await rpc.act("c", key(), { type: "craft_collect", craftId }, T0 + H);
    const r = await rpc.act("c", key(), { type: "flask_store" }, T0 + H);
    expect(r.status).toBe(200);
    const fog = (await balances(stub, "c")).fog_silver!;
    expect((r.body as { protectedMilli: number }).protectedMilli).toBe(Math.min(20000, fog));
    expect((await balances(stub, "c")).fog_flask).toBe(0);
    expect(await rpc.act("c", key(), { type: "flask_store" }, T0 + H)).toEqual({ status: 409, body: { error: "NO_FLASK" } });
  });
});
