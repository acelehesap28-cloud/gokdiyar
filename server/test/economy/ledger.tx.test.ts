import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger } from "../../src/economy/ledger";

describe("Ledger.applyTransfer inside a caller's transaction", () => {
  it("applyTransfer rolls back with the caller", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const out = await runInDurableObject(stub, (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.migrate();
      l.defineAsset({ id: "tx_asset", kind: "material", scale: 1000 });
      const f = l.openAccount("system", "faucet", "tx_asset", "faucet");
      const p = l.openAccount("player", "uid-tx", "tx_asset", "player");
      const journalsBefore = Number(state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM journal").one().n);
      expect(() =>
        state.storage.transactionSync(() => {
          l.applyTransfer({ idemKey: "tx-rollback-01", kind: "claim", actor: "uid-tx", postings: [
            { accountId: f, assetId: "tx_asset", amount: -500 }, { accountId: p, assetId: "tx_asset", amount: 500 }] });
          throw new Error("handler failed after the ledger write");
        }),
      ).toThrow("handler failed");
      const journalsAfter = Number(state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM journal").one().n);
      return { journalsBefore, journalsAfter, bal: l.balance(p) };
    });
    expect(out.journalsAfter).toBe(out.journalsBefore);
    expect(out.bal).toBe(0);
  });

  it("accountFor creates inside a caller's transaction and is get-or-create", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const ids = await runInDurableObject(stub, (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.defineAsset({ id: "tx_asset", kind: "material", scale: 1000 });
      return state.storage.transactionSync(() => [l.accountFor("player", "u", "tx_asset", "player"), l.accountFor("player", "u", "tx_asset", "player")]);
    });
    expect(ids[0]).toBe(ids[1]);
  });
});
