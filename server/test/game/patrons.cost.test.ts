import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { activePlayers7d, patronsView } from "../../src/game/patrons";
import { utcDay } from "../../src/game/game";
import { DAY, H, T0, freshEconomy, key } from "./helpers";

/** Wraps SqlStorage and counts statements that touch the activity table. */
const counting = (sql: SqlStorage) => {
  const box = { n: 0 };
  const proxy = new Proxy(sql, {
    get(t, p) {
      if (p === "exec") return (q: string, ...a: unknown[]) => {
        if (/^\s*SELECT[\s\S]*\bactivity\b/i.test(q)) box.n++; // reads only (the hourly prune is an indexed DELETE)
        return (t.exec as (q: string, ...a: unknown[]) => unknown)(q, ...a);
      };
      return Reflect.get(t, p);
    },
  });
  return { sql: proxy as SqlStorage, box };
};

describe("patron demand cost", () => {
  it("patronsView reads activity at most once, and not again within the hour", async () => {
    const { stub } = await freshEconomy();
    const out = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const c = counting(s.storage.sql);
      patronsView(c.sql, "u", T0);
      const first = c.box.n;
      patronsView(c.sql, "u", T0 + 10 * 60_000);
      const second = c.box.n - first;
      patronsView(c.sql, "u", T0 + H);
      return { first, second, third: c.box.n - first - second };
    });
    expect(out.first).toBeLessThanOrEqual(1);
    expect(out.second).toBe(0);
    expect(out.third).toBeLessThanOrEqual(1);
  });

  it("activity older than 7 days is pruned", async () => {
    const { stub, rpc } = await freshEconomy();
    await runInDurableObject(stub, (_i: EconomyDO, s) => {
      for (let d = 10; d < 40; d++) s.storage.sql.exec("INSERT INTO activity (uid, day) VALUES ('old', ?)", utcDay(T0 - d * DAY));
    });
    await rpc.sync("x", T0); // quotes are computed → the hourly demand scan prunes the old week
    const left = await runInDurableObject(stub, (_i: EconomyDO, s) =>
      Number(s.storage.sql.exec<{ n: number }>("SELECT COUNT(*) n FROM activity WHERE day < ?", utcDay(T0 - 7 * DAY)).one().n));
    expect(left).toBe(0);
  });

  it("cold start: demand counts at least the configured launch floor", async () => {
    const { stub } = await freshEconomy();
    const n = await runInDurableObject(stub, (_i: EconomyDO, s) => activePlayers7d(s.storage.sql, T0));
    expect(n).toBe(20);
  });

  it("claim_draw alone never makes a player active", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("lazy", key(), { type: "set_city", city: "ist" }, T0 - 20 * DAY);
    await rpc.act("lazy", key(), { type: "claim_draw" }, T0 - DAY);
    await rpc.act("lazy", key(), { type: "claim_draw" }, T0);
    const rows = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("SELECT 1 FROM activity WHERE uid = 'lazy'").toArray().length);
    expect(rows).toBe(0);
  });
});
