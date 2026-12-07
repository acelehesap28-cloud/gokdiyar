// Regression tests for the adversarial review findings (wf_1da20ea2-cf1).
import { env, runInDurableObject } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger, LedgerError, type Posting } from "../../src/economy/ledger";

const M = Number.MAX_SAFE_INTEGER;

async function inObject<T>(body: (l: Ledger, storage: DurableObjectStorage) => T): Promise<T> {
  const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
  return runInDurableObject(stub, (_i: EconomyDO, state) => body(new Ledger(state.storage), state.storage));
}
const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return "OK";
  } catch (e) {
    return e instanceof LedgerError ? e.code : `THROWN:${(e as Error).name}`;
  }
};

describe("review fixes", () => {
  it("rejects postings whose float sum hides an imbalance", async () => {
    await inObject((l) => {
      l.defineAsset({ id: "x", kind: "currency", scale: 100 });
      const f = l.openAccount("system", "faucet", "x", "faucet");
      const p = l.openAccount("player", "u1", "x", "player");
      const postings: Posting[] = [
        { accountId: f, assetId: "x", amount: M },
        { accountId: p, assetId: "x", amount: 2 },
        { accountId: f, assetId: "x", amount: -M },
        { accountId: f, assetId: "x", amount: -1 },
      ];
      expect(codeOf(() => l.transfer({ idemKey: "float-0001", kind: "t", actor: "a", postings }))).toBe("UNBALANCED");
      expect(l.balance(p)).toBe(0);
    });
  });

  it("posting table always agrees with balances, even with huge amounts", async () => {
    await inObject((l, storage) => {
      l.defineAsset({ id: "x", kind: "currency", scale: 100 });
      const accts = [l.openAccount("system", "faucet", "x", "faucet"), l.openAccount("system", "sink", "x", "sink"),
        l.openAccount("player", "u1", "x", "player"), l.openAccount("player", "u2", "x", "player")];
      const amt = fc.oneof(fc.integer({ min: 1, max: 1000 }), fc.integer({ min: M - 10, max: M }));
      let n = 0;
      fc.assert(
        fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 3 }), amt), { minLength: 2, maxLength: 6 }), (legs) => {
          const postings: Posting[] = legs.map(([i, a], k) => ({ accountId: accts[i]!, assetId: "x", amount: k % 2 ? -a : a }));
          codeOf(() => l.transfer({ idemKey: `big-${n++}-key`, kind: "t", actor: "a", postings }));
          const total = BigInt(storage.sql.exec<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM posting").one().s);
          expect(total).toBe(0n);
          for (const id of accts) {
            const s = Number(storage.sql.exec<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM posting WHERE account_id = ?", id).one().s);
            expect(s).toBe(l.balance(id));
          }
        }),
        { numRuns: 300 },
      );
    });
  });

  it("refuses to move a non-transferable asset between players", async () => {
    await inObject((l) => {
      l.defineAsset({ id: "ai_credit", kind: "ai_credit", scale: 1, transferable: false });
      const f = l.openAccount("system", "faucet", "ai_credit", "faucet");
      const p1 = l.openAccount("player", "u1", "ai_credit", "player");
      const p2 = l.openAccount("player", "u2", "ai_credit", "player");
      // grant from the system is fine
      expect(codeOf(() => l.transfer({ idemKey: "grant-0001", kind: "grant", actor: "sys", postings: [
        { accountId: f, assetId: "ai_credit", amount: -10 }, { accountId: p1, assetId: "ai_credit", amount: 10 }] }))).toBe("OK");
      // player → player is not
      expect(codeOf(() => l.transfer({ idemKey: "gift-0001", kind: "gift", actor: "u1", postings: [
        { accountId: p1, assetId: "ai_credit", amount: -5 }, { accountId: p2, assetId: "ai_credit", amount: 5 }] }))).toBe("NON_TRANSFERABLE");
      expect(l.balance(p2)).toBe(0);
    });
  });

  it("rejects deep or prototype-polluting meta as INVALID_REQUEST", async () => {
    await inObject((l) => {
      l.defineAsset({ id: "x", kind: "currency", scale: 100 });
      const f = l.openAccount("system", "faucet", "x", "faucet");
      const p = l.openAccount("player", "u1", "x", "player");
      const postings = [{ accountId: f, assetId: "x", amount: -1 }, { accountId: p, assetId: "x", amount: 1 }];
      let deep: unknown = 1;
      for (let i = 0; i < 20_000; i++) deep = [deep];
      expect(codeOf(() => l.transfer({ idemKey: "deep-0001", kind: "t", actor: "a", postings, meta: { m: deep } }))).toBe("INVALID_REQUEST");
      const proto = JSON.parse('{"__proto__":{"x":1},"a":1}') as Record<string, unknown>;
      expect(codeOf(() => l.transfer({ idemKey: "proto-0001", kind: "t", actor: "a", postings, meta: proto }))).toBe("INVALID_REQUEST");
      expect(codeOf(() => l.transfer({ idemKey: "flat-00001", kind: "t", actor: "a", postings, meta: { bell: 12, weather: "fog", ok: true } }))).toBe("OK");
    });
  });

  it("rejects a conflicting asset redefinition and an unknown kind", async () => {
    await inObject((l) => {
      l.defineAsset({ id: "x", kind: "currency", scale: 100 });
      expect(codeOf(() => l.defineAsset({ id: "x", kind: "currency", scale: 100 }))).toBe("OK");
      expect(codeOf(() => l.defineAsset({ id: "x", kind: "currency", scale: 1000 }))).toBe("INVALID_REQUEST");
      expect(codeOf(() => l.defineAsset({ id: "y", kind: "bogus" as "currency", scale: 1 }))).toBe("INVALID_REQUEST");
    });
  });

  it("counts the body limit in bytes, not characters", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const body = JSON.stringify({ idemKey: "bytes-0001", kind: "t", actor: "a", postings: [], meta: { s: "ş".repeat(40_000) } });
    const res = await stub.fetch("https://economy/transfer", { method: "POST", body: new TextEncoder().encode(body) });
    expect(res.status).toBe(413);
  });
});
