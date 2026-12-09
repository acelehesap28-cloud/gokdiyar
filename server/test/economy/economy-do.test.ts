import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger } from "../../src/economy/ledger";

describe("EconomyDO", () => {
  it("test-only RPCs refuse outside ENV=dev", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const r = await runInDurableObject(stub, (inst: EconomyDO) => {
      const holder = inst as unknown as { env: Record<string, unknown> };
      const saved = holder.env;
      const tryAll = () =>
        [
          () => inst.setCatalogForTest([]),
          () => inst.setNamingForTest({ enabled: false }),
          () => inst.setFeedsSourceForTest({ hours: async () => [], forecast: async () => [], currentType: async () => null, skyNow: async () => [] }),
        ].map((f) => {
          try {
            f();
            return "ok";
          } catch (e) {
            return String(e);
          }
        });
      try {
        const dev = tryAll();
        holder.env = { ...saved, ENV: "production" };
        const prod = tryAll();
        holder.env = { ...saved, ENV: undefined };
        const unset = tryAll();
        return { dev, prod, unset };
      } finally {
        holder.env = saved;
      }
    });
    expect(r.dev).toEqual(["ok", "ok", "ok"]);
    for (const x of [...r.prod, ...r.unset]) expect(x).toMatch(/dev only/);
  });

  it("idempotent under concurrent duplicates", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.idFromName("concurrency"));
    const ids = await runInDurableObject(stub, (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.migrate();
      l.defineAsset({ id: "sis_gumusu", kind: "material", scale: 1000 });
      return {
        faucet: l.openAccount("system", "faucet", "sis_gumusu", "faucet"),
        player: l.openAccount("player", "uid-1", "sis_gumusu", "player"),
      };
    });
    const body = JSON.stringify({
      idemKey: "same-key-0001",
      kind: "claim",
      actor: "uid-1",
      postings: [
        { accountId: ids.faucet, assetId: "sis_gumusu", amount: -1500 },
        { accountId: ids.player, assetId: "sis_gumusu", amount: 1500 },
      ],
    });
    const responses = await Promise.all(
      Array.from({ length: 50 }, () =>
        stub.fetch("https://economy/transfer", { method: "POST", headers: { "content-type": "application/json" }, body }),
      ),
    );
    const json = await Promise.all(responses.map((r) => r.json() as Promise<{ journalId: string; applied: boolean }>));
    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(new Set(json.map((j) => j.journalId)).size).toBe(1);
    expect(json.filter((j) => j.applied).length).toBe(1);
    const rows = await runInDurableObject(stub, (_i: EconomyDO, state) => ({
      journals: Number(state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM journal").one().n),
      balance: new Ledger(state.storage).balance(ids.player),
    }));
    expect(rows).toEqual({ journals: 1, balance: 1500 });
  });

  it("rejects malformed and overdraft requests with error codes", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.idFromName("errors"));
    const ids = await runInDurableObject(stub, (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.migrate();
      l.defineAsset({ id: "gok_sterlini", kind: "currency", scale: 100 });
      return {
        a: l.openAccount("player", "uid-a", "gok_sterlini", "player"),
        b: l.openAccount("player", "uid-b", "gok_sterlini", "player"),
      };
    });
    const post = (b: unknown) =>
      stub.fetch("https://economy/transfer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    const bad = await post({ idemKey: "x", postings: "nope" });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "INVALID_REQUEST" });
    const over = await post({
      idemKey: "overdraft-0001", kind: "gift", actor: "uid-a",
      postings: [{ accountId: ids.a, assetId: "gok_sterlini", amount: -10 }, { accountId: ids.b, assetId: "gok_sterlini", amount: 10 }],
    });
    expect(over.status).toBe(409);
    expect(await over.json()).toEqual({ error: "INSUFFICIENT_FUNDS" });
  });

  it("lists a player's balances", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.idFromName("balances"));
    await runInDurableObject(stub, (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.migrate();
      l.defineAsset({ id: "sis_gumusu", kind: "material", scale: 1000 });
      const f = l.openAccount("system", "faucet", "sis_gumusu", "faucet");
      const p = l.openAccount("player", "uid-9", "sis_gumusu", "player");
      l.transfer({ idemKey: "seed-0000001", kind: "claim", actor: "uid-9", postings: [
        { accountId: f, assetId: "sis_gumusu", amount: -700 }, { accountId: p, assetId: "sis_gumusu", amount: 700 }] });
    });
    const res = await stub.fetch("https://economy/balances?owner=uid-9");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ balances: [{ assetId: "sis_gumusu", kind: "player", amount: 700 }] });
  });
});
