import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { cityById } from "../../src/feeds/cities";
import { drawGrants, localDay, rotatingMaterial } from "../../src/game/draw";
import { DAY, H, T0, freshEconomy, key, balancesOf } from "./helpers";

const balances = (stub: DurableObjectStub<EconomyDO>, uid: string) => balancesOf(stub, uid);

describe("Steady Draw", () => {
  it("grants 2+2 signature + 1 rotating, all three balances", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0);
    const r = await rpc.act("d", key(), { type: "claim_draw" }, T0);
    expect(r.status).toBe(200);
    const b = await balances(stub, "d");
    // İstanbul signature: rain + fog → rotating is star salt (the only other live material).
    expect(b).toEqual({ rain_glass: 2000, fog_silver: 2000, star_salt: 1000 });
  });

  it("rotating never equals a signature", () => {
    for (let d = 0; d < 21; d++) {
      for (const id of ["ist", "dxb", "sin", "erz"] as const) {
        const c = cityById(id);
        expect(c.signature).not.toContain(rotatingMaterial(T0 + d * DAY, c.signature));
      }
    }
    expect(drawGrants(cityById("ist"), T0).reduce((s, g) => s + g.amount, 0)).toBe(5000);
  });

  it("second claim same local day → 409", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("d", key(), { type: "claim_draw" }, T0);
    expect(await rpc.act("d", key(), { type: "claim_draw" }, T0 + 5 * H)).toEqual({ status: 409, body: { error: "DRAW_ALREADY_CLAIMED" } });
  });

  it("Istanbul new day at 21:00Z allows a claim", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("d", key(), { type: "claim_draw" }, Date.UTC(2026, 11, 7, 20, 30)); // 23:30 local
    const r = await rpc.act("d", key(), { type: "claim_draw" }, Date.UTC(2026, 11, 7, 21, 0)); // 00:00 local, 8 Dec
    expect(r.status).toBe(200);
    expect((r.body as { day: string }).day).toBe("2026-12-08");
    expect(localDay("Europe/Istanbul", Date.UTC(2026, 11, 7, 21, 0))).toBe("2026-12-08");
  });

  it("missed days do not accumulate", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("d", key(), { type: "claim_draw" }, T0 + 5 * DAY);
    const b = await balances(stub, "d");
    expect(b.fog_silver).toBe(2000);
  });

  it("relocating Istanbul → London near midnight gives no second draw for the same day", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("d", key(), { type: "set_city", city: "ist" }, T0 - 31 * DAY);
    const t = Date.UTC(2026, 11, 7, 22, 30); // İstanbul 8 Dec 01:30, London 7 Dec 22:30
    await rpc.act("d", key(), { type: "claim_draw" }, t);
    await rpc.act("d", key(), { type: "set_city", city: "lon" }, t + 60_000);
    expect(await rpc.act("d", key(), { type: "claim_draw" }, t + 2 * 60_000)).toEqual({ status: 409, body: { error: "DRAW_ALREADY_CLAIMED" } });
  });

  it("draw in İstanbul, free switch to Singapore, claim again → DRAW_ALREADY_CLAIMED", async () => {
    const { rpc } = await freshEconomy();
    const t = Date.UTC(2026, 11, 7, 20, 30); // İstanbul 23:30 (7 Dec); Singapore 04:30 (8 Dec)
    await rpc.act("z", key(), { type: "set_city", city: "ist" }, t - H);
    expect((await rpc.act("z", key(), { type: "claim_draw" }, t)).status).toBe(200);
    expect((await rpc.act("z", key(), { type: "set_city", city: "sin" }, t + 60_000)).status).toBe(200);
    expect(await rpc.act("z", key(), { type: "claim_draw" }, t + 2 * 60_000)).toEqual({ status: 409, body: { error: "DRAW_ALREADY_CLAIMED" } });
  });
});
