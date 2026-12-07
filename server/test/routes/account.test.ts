import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { createApp } from "../../src/index";
import { H, T0, balancesOf, freshEconomy, key } from "../game/helpers";

describe("account deletion", () => {
  it("delete zeroes balances and removes game rows", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("d1", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("d1", key(), { type: "claim_draw" }, T0);
    await rpc.deleteAccount("d1", T0 + H);
    expect(await balancesOf(stub, "d1")).toEqual({});
    const sinks = await runInDurableObject(stub, (_i: EconomyDO, s) =>
      Number(s.storage.sql.exec<{ n: number }>("SELECT COALESCE(SUM(b.amount),0) n FROM account a JOIN balance b ON b.account_id = a.id WHERE a.owner_id = 'sink_deleted'").one().n));
    expect(sinks).toBe(5000);
    const s = await rpc.sync("d1", T0 + 2 * H);
    expect(s.player.city).toBeNull();
    expect(s.balances).toEqual({});
  });

  it("delete twice → no error", async () => {
    const { rpc } = await freshEconomy();
    await rpc.act("d2", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.deleteAccount("d2", T0);
    await expect(rpc.deleteAccount("d2", T0)).resolves.toBeUndefined();
  });

  it("play again with the same uid then delete again → balances 0", async () => {
    const { stub, rpc } = await freshEconomy();
    for (let round = 0; round < 2; round++) {
      const t = T0 + round * 3 * 24 * H;
      await rpc.act("d3", key(), { type: "set_city", city: "ist" }, t);
      await rpc.act("d3", key(), { type: "claim_draw" }, t);
      await rpc.deleteAccount("d3", t + H);
      expect(await balancesOf(stub, "d3")).toEqual({});
    }
  });

  it("web code deletes the right account; wrong code deletes nothing", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("w1", key(), { type: "set_city", city: "ist" }, T0);
    await rpc.act("w2", key(), { type: "set_city", city: "ank" }, T0);
    const code = (await rpc.sync("w1", T0)).player.accountCode as string;
    expect(code).toMatch(/^[0-9a-f]{16}$/);
    await rpc.deleteByCode("0000000000000000", T0);
    await rpc.deleteByCode(code, T0);
    const players = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ uid: string }>("SELECT uid FROM player ORDER BY uid").toArray().map((r) => r.uid));
    expect(players).toEqual(["w2"]);
  });

  it("DELETE /v1/account and the web pages exist", async () => {
    const app = createApp({ idJwks: async () => { throw new Error("unused"); }, appCheckJwks: async () => { throw new Error("unused"); } });
    for (const path of ["/gizlilik", "/hesap-sil"]) {
      const res = await app.fetch(new Request(`https://api.gokdiyar.test${path}`), env);
      expect(res.status, path).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
    }
    const bad = await app.fetch(new Request("https://api.gokdiyar.test/web/hesap-sil", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "code=nothex" }), env);
    expect(bad.status).toBe(400);
    const unauth = await app.fetch(new Request("https://api.gokdiyar.test/v1/account", { method: "DELETE" }), env);
    expect(unauth.status).toBe(401);
  });
});
