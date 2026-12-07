import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import type { ActResult } from "../../src/game/actions";
import { H, T0, freshEconomy, key } from "./helpers";

describe("act under parallel requests", () => {
  it("50 parallel same-key set_city → one effect, one action_log row, all 50 bodies equal", async () => {
    const { stub } = await freshEconomy();
    const k = key();
    const rpc = stub as unknown as { act(uid: string, k: string, b: unknown, now: number): Promise<ActResult> };
    const one = () => rpc.act("c1", k, { type: "set_city", city: "ist" }, T0);
    const res = await Promise.all(Array.from({ length: 50 }, one));
    for (const r of res) expect(r).toEqual(res[0]);
    expect(res[0]!.status).toBe(200);
    const n = await runInDurableObject(stub, (_i: EconomyDO, s) => ({
      log: s.storage.sql.exec("SELECT 1 FROM action_log WHERE uid = 'c1'").toArray().length,
      players: s.storage.sql.exec("SELECT 1 FROM player WHERE uid = 'c1'").toArray().length,
    }));
    expect(n).toEqual({ log: 1, players: 1 });
  });

  it("50 same-key + 10 different-key parallel claim_jars → one grant, lots == ledger", async () => {
    const { stub, rpc, feeds } = await freshEconomy();
    await rpc.act("c2", key(), { type: "set_city", city: "ist" }, T0 - 5 * H);
    feeds.set("ist", T0 - 5 * H, ["fog", "fog", "fog", "fog", "fog"]);
    const k = key();
    const calls = [
      ...Array.from({ length: 50 }, () => rpc.act("c2", k, { type: "claim_jars" }, T0)),
      ...Array.from({ length: 10 }, () => rpc.act("c2", key(), { type: "claim_jars" }, T0)),
    ];
    const res = await Promise.all(calls);
    const granted = res.filter((r) => r.status === 200 && (r.body as { grants: unknown[] }).grants.length > 0);
    const sameKey = res.slice(0, 50);
    for (const r of sameKey) expect(r).toEqual(sameKey[0]);
    const out = await runInDurableObject(stub, (_i: EconomyDO, s) => ({
      lots: Number(s.storage.sql.exec<{ n: number }>("SELECT COALESCE(SUM(amount),0) n FROM fog_lot WHERE uid = 'c2'").one().n),
      ledger: Number(s.storage.sql.exec<{ n: number }>("SELECT COALESCE(SUM(b.amount),0) n FROM account a JOIN balance b ON b.account_id = a.id JOIN pseudonym p ON p.pid = a.owner_id WHERE p.uid = 'c2' AND a.asset_id = 'fog_silver' AND a.kind = 'player'").one().n),
      jars: s.storage.sql.exec("SELECT 1 FROM journal j JOIN pseudonym p ON p.pid = j.actor WHERE j.kind = 'jar_claim' AND p.uid = 'c2'").toArray().length,
    }));
    expect(new Set(granted.map((r) => JSON.stringify(r.body))).size).toBe(1);
    expect(out.jars).toBe(1);
    expect(out.lots).toBe(out.ledger);
    expect(out.ledger).toBeGreaterThan(0);
  });
});
