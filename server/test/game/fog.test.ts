import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger } from "../../src/economy/ledger";
import { Book } from "../../src/game/book";
import { addFogLot } from "../../src/game/jars";
import { applyTarnish, protectFog, spendFog } from "../../src/game/fog";
import { GAME_SCHEMA } from "../../src/game/schema";
import { JAR_SCHEMA } from "../../src/game/jars";
import { DAY, T0 } from "./helpers";

/** A world with `uid` holding one fresh fog lot of `amount` at T0. */
const world = <T>(fn: (w: { sql: SqlStorage; book: Book; uid: string }) => T) =>
  runInDurableObject(env.ECONOMY.get(env.ECONOMY.newUniqueId()), (_i: EconomyDO, state) => {
    const l = new Ledger(state.storage);
    l.migrate();
    for (const s of [...GAME_SCHEMA, ...JAR_SCHEMA]) state.storage.sql.exec(s);
    const book = new Book(l);
    book.bootstrap();
    return state.storage.transactionSync(() => fn({ sql: state.storage.sql, book, uid: "f" }));
  });
const give = (w: { sql: SqlStorage; book: Book; uid: string }, amount: number, at: number) => {
  w.book.mint(w.uid, [{ asset: "fog_silver", amount }], "harvest", `t:${at}:${amount}:${Math.random()}`, "test");
  addFogLot(w.sql, w.uid, amount, at);
};
const lots = (sql: SqlStorage) => sql.exec<{ amount: number; protected_until: number }>("SELECT amount, protected_until FROM fog_lot ORDER BY id").toArray().map((r) => ({ amount: Number(r.amount), protected_until: Number(r.protected_until) }));

describe("Fog Silver tarnish", () => {
  it("no tarnish in first 7 days", async () => {
    const out = await world((w) => {
      give(w, 10000, T0);
      return { burned: applyTarnish(w.sql, w.book, w.uid, T0 + 7 * DAY), bal: w.book.balance(w.uid, "fog_silver") };
    });
    expect(out).toEqual({ burned: 0, bal: 10000 });
  });

  it("day 9 lot keeps floor(floor(x·0.98)·0.98)", async () => {
    const bal = await world((w) => {
      give(w, 10000, T0);
      applyTarnish(w.sql, w.book, w.uid, T0 + 9 * DAY);
      return w.book.balance(w.uid, "fog_silver");
    });
    expect(bal).toBe(Math.floor(Math.floor((10000 * 9800) / 10000) * 9800 / 10000)); // 9604
    expect(bal).toBe(9604);
  });

  it("6-hourly sync for 10 days burns the same as one sync at day 10", async () => {
    const [often, once] = await Promise.all([
      world((w) => {
        give(w, 12345, T0);
        for (let t = T0; t <= T0 + 17 * DAY; t += DAY / 4) applyTarnish(w.sql, w.book, w.uid, t);
        return w.book.balance(w.uid, "fog_silver");
      }),
      world((w) => {
        give(w, 12345, T0);
        applyTarnish(w.sql, w.book, w.uid, T0 + 17 * DAY);
        return w.book.balance(w.uid, "fog_silver");
      }),
    ]);
    expect(often).toBe(once);
    expect(once).toBeLessThan(12345);
  });

  it("protected lot does not tarnish, resumes right after 30 days", async () => {
    const out = await world((w) => {
      give(w, 10000, T0);
      protectFog(w.sql, w.uid, 20000, T0 + 30 * DAY, T0);
      const during = (applyTarnish(w.sql, w.book, w.uid, T0 + 29 * DAY), w.book.balance(w.uid, "fog_silver"));
      applyTarnish(w.sql, w.book, w.uid, T0 + 31 * DAY);
      return { during, after: w.book.balance(w.uid, "fog_silver") };
    });
    expect(out.during).toBe(10000);
    expect(out.after).toBe(9800);
  });

  it("spend takes unprotected oldest first", async () => {
    const out = await world((w) => {
      give(w, 1000, T0); // will be protected
      give(w, 2000, T0 + DAY);
      give(w, 3000, T0 + 2 * DAY);
      protectFog(w.sql, w.uid, 1000, T0 + 40 * DAY, T0 + 3 * DAY);
      w.book.burn(w.uid, [{ asset: "fog_silver", amount: 2500 }], "craft", "spend-test-1", "test");
      spendFog(w.sql, w.uid, 2500, T0 + 3 * DAY);
      return lots(w.sql);
    });
    expect(out).toEqual([
      { amount: 1000, protected_until: T0 + 40 * DAY },
      { amount: 2500, protected_until: 0 },
    ]);
  });
});
