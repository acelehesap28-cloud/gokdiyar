import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { DAY, H, T0, freshEconomy, hourOf, key } from "./helpers";

type Row = { city: string; created_at: number; city_set_at: number; packing_until: number; last_claim_hour: number };
const row = (stub: DurableObjectStub<EconomyDO>, uid: string) =>
  runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<Row>("SELECT * FROM player WHERE uid = ?", uid).toArray()[0]);

describe("set_city", () => {
  it("first set_city starts harvest now", async () => {
    const { stub, rpc } = await freshEconomy();
    const r = await rpc.act("u1", key(), { type: "set_city", city: "ist" }, T0 + 25 * 60_000);
    expect(r.status).toBe(200);
    const p = (await row(stub, "u1"))!;
    expect(p.city).toBe("ist");
    expect(Number(p.last_claim_hour)).toBe(hourOf(T0));
    expect(Number(p.created_at)).toBe(T0 + 25 * 60_000);
    expect(Number(p.packing_until)).toBe(0);
  });

  it("relocation inside 30 days → RELOCATION_COOLDOWN", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("u2", key(), { type: "set_city", city: "ist" }, T0);
    const r = await rpc.act("u2", key(), { type: "set_city", city: "brg" }, T0 + 29 * DAY);
    expect(r).toEqual({ status: 409, body: { error: "RELOCATION_COOLDOWN" } });
    expect((await row(stub, "u2"))!.city).toBe("ist");
  });

  it("relocation after 30 days sets packing_until = now + 72 h", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("u3", key(), { type: "set_city", city: "ist" }, T0);
    const now = T0 + 30 * DAY;
    const r = await rpc.act("u3", key(), { type: "set_city", city: "brg" }, now);
    expect(r.status).toBe(200);
    const p = (await row(stub, "u3"))!;
    expect(p.city).toBe("brg");
    expect(Number(p.packing_until)).toBe(now + 72 * H);
  });

  it("unknown city → 400", async () => {
    const { stub, rpc } = await freshEconomy();
    const r = await rpc.act("u4", key(), { type: "set_city", city: "par" }, T0);
    expect(r).toEqual({ status: 400, body: { error: "INVALID_REQUEST" } });
  });

  it("one free change within 24 h of the first choice", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("g1", key(), { type: "set_city", city: "ist" }, T0);
    const r = await rpc.act("g1", key(), { type: "set_city", city: "ank" }, T0 + 2 * H);
    expect(r.status).toBe(200);
    const p = (await row(stub, "g1"))!;
    expect(p.city).toBe("ank");
    expect(Number(p.packing_until)).toBe(0);
  });

  it("RELOCATION_COOLDOWN is not stored under the key: the same key relocates once the cooldown ends", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("u3", key(), { type: "set_city", city: "ist" }, T0);
    const k = key();
    expect(await rpc.act("u3", k, { type: "set_city", city: "brg" }, T0 + 29 * DAY)).toEqual({ status: 409, body: { error: "RELOCATION_COOLDOWN" } });
    expect((await rpc.act("u3", k, { type: "set_city", city: "brg" }, T0 + 31 * DAY)).status).toBe(200);
  });

  it("second change within 24 h → RELOCATION_COOLDOWN", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("g2", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("g2", key(), { type: "set_city", city: "ank" }, T0 + H);
    expect(await rpc.act("g2", key(), { type: "set_city", city: "izm" }, T0 + 2 * H)).toEqual({ status: 409, body: { error: "RELOCATION_COOLDOWN" } });
  });
});
