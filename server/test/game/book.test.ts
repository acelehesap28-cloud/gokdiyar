import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger, LedgerError } from "../../src/economy/ledger";
import { Book, uidKey } from "../../src/game/book";

const withBook = <T>(fn: (b: Book, l: Ledger, state: DurableObjectState) => T) =>
  runInDurableObject(env.ECONOMY.get(env.ECONOMY.newUniqueId()), (_i: EconomyDO, state) => {
    const l = new Ledger(state.storage);
    l.migrate();
    const b = new Book(l);
    b.bootstrap();
    return fn(b, l, state);
  });

describe("Book", () => {
  it("bootstrap idempotent", async () => {
    await withBook((b) => {
      expect(() => b.bootstrap()).not.toThrow();
    });
  });

  it("multi-asset mint under one key is one journal, replay returns applied:false", async () => {
    const out = await withBook((b, _l, state) => {
      const grants = [{ asset: "fog_silver" as const, amount: 1500 }, { asset: "rain_glass" as const, amount: 800 }];
      const first = b.mint("uid-a", grants, "harvest", "jar:test:1", "jar_claim");
      const second = b.mint("uid-a", grants, "harvest", "jar:test:1", "jar_claim");
      const journals = Number(state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM journal").one().n);
      return { first, second, journals, fog: b.balance("uid-a", "fog_silver"), rain: b.balance("uid-a", "rain_glass") };
    });
    expect(out.first?.applied).toBe(true);
    expect(out.second?.applied).toBe(false);
    expect(out.journals).toBe(1);
    expect(out.fog).toBe(1500);
    expect(out.rain).toBe(800);
  });

  it("zero grants are dropped, all-zero returns null", async () => {
    const out = await withBook((b) => ({
      none: b.mint("uid-z", [{ asset: "fog_silver", amount: 0 }], "harvest", "jar:test:zero", "jar_claim"),
      some: b.mint("uid-z", [{ asset: "fog_silver", amount: 0 }, { asset: "star_salt", amount: 10 }], "harvest", "jar:test:some", "jar_claim"),
      star: b.balance("uid-z", "star_salt"),
    }));
    expect(out.none).toBeNull();
    expect(out.some?.applied).toBe(true);
    expect(out.star).toBe(10);
  });

  it("burn beyond balance → INSUFFICIENT_FUNDS", async () => {
    const err = await withBook((b) => {
      b.mint("uid-b", [{ asset: "fog_silver", amount: 100 }], "harvest", "jar:test:b", "jar_claim");
      try {
        b.burn("uid-b", [{ asset: "fog_silver", amount: 101 }], "craft", "craft:test:b", "craft_start");
        return null;
      } catch (e) {
        return (e as LedgerError).code;
      }
    });
    expect(err).toBe("INSUFFICIENT_FUNDS");
  });

  it("pay moves currency from the patron", async () => {
    const out = await withBook((b) => {
      b.pay("uid-p", "academy", 1820, "sale:test:1");
      return { eur: b.balance("uid-p", "academy_euro"), gbp: b.balance("uid-p", "sky_sterling") };
    });
    expect(out).toEqual({ eur: 1820, gbp: 0 });
  });

  it("128-char uid works (keys stay ≤128)", async () => {
    const uid = "u".repeat(128);
    const key = `tarnish:${uidKey(uid)}:${"9".repeat(13)}:${crypto.randomUUID()}`;
    expect(key.length).toBeLessThanOrEqual(128);
    const bal = await withBook((b) => {
      b.mint(uid, [{ asset: "fog_silver", amount: 5 }], "draw", `draw:${uidKey(uid)}:2026-12-07`, "draw_claim");
      return b.balance(uid, "fog_silver");
    });
    expect(bal).toBe(5);
    expect(uidKey(uid)).toMatch(/^[0-9a-f]{32}$/);
  });
});
