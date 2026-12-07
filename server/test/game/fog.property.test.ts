import { env, runInDurableObject } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger } from "../../src/economy/ledger";
import { Book } from "../../src/game/book";
import { applyTarnish, protectFog, spendFog, unprotectedFog } from "../../src/game/fog";
import { addFogLot, JAR_SCHEMA } from "../../src/game/jars";
import { GAME_SCHEMA } from "../../src/game/schema";
import { DAY, T0 } from "./helpers";

const Op = fc.oneof(
  fc.record({ k: fc.constant("add" as const), amount: fc.integer({ min: 1, max: 30000 }), dt: fc.integer({ min: 0, max: 5 * DAY }) }),
  fc.record({ k: fc.constant("spend" as const), amount: fc.integer({ min: 1, max: 30000 }), dt: fc.integer({ min: 0, max: DAY }) }),
  fc.record({ k: fc.constant("tarnish" as const), dt: fc.integer({ min: 0, max: 20 * DAY }) }),
  fc.record({ k: fc.constant("protect" as const), dt: fc.integer({ min: 0, max: 3 * DAY }) }),
);

describe("fog lots", () => {
  it("lots equal ledger", async () => {
    await runInDurableObject(env.ECONOMY.get(env.ECONOMY.newUniqueId()), (_i: EconomyDO, state) => {
      const l = new Ledger(state.storage);
      l.migrate();
      const sql = state.storage.sql;
      for (const s of [...GAME_SCHEMA, ...JAR_SCHEMA]) sql.exec(s);
      const book = new Book(l);
      book.bootstrap();
      let run = 0;
      fc.assert(
        fc.property(fc.array(Op, { minLength: 1, maxLength: 25 }), (ops) => {
          const uid = `prop-${++run}`;
          let now = T0;
          let n = 0;
          for (const op of ops) {
            now += op.dt;
            state.storage.transactionSync(() => {
              applyTarnish(sql, book, uid, now);
              if (op.k === "add") {
                book.mint(uid, [{ asset: "fog_silver", amount: op.amount }], "harvest", `p:${uid}:${++n}`, "test");
                addFogLot(sql, uid, op.amount, now);
              } else if (op.k === "spend") {
                const have = book.balance(uid, "fog_silver");
                const amt = Math.min(op.amount, have);
                if (amt > 0) {
                  book.burn(uid, [{ asset: "fog_silver", amount: amt }], "craft", `p:${uid}:${++n}`, "test");
                  spendFog(sql, uid, amt, now);
                }
              } else if (op.k === "protect") {
                if (unprotectedFog(sql, uid, now) > 0) protectFog(sql, uid, 20000, now + 30 * DAY, now);
              }
            });
            const lots = Number(sql.exec<{ n: number }>("SELECT COALESCE(SUM(amount),0) n FROM fog_lot WHERE uid = ?", uid).one().n);
            const neg = sql.exec("SELECT 1 FROM fog_lot WHERE uid = ? AND amount < 0", uid).toArray().length;
            expect(lots).toBe(book.balance(uid, "fog_silver"));
            expect(neg).toBe(0);
          }
        }),
        { numRuns: 200 },
      );
    });
  });
});
