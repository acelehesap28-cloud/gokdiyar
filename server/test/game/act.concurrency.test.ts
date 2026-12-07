import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import type { ActResult } from "../../src/game/actions";
import { T0, freshEconomy, key } from "./helpers";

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
});
