import { env, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { Ledger } from "../../src/economy/ledger";
import { Game } from "../../src/game/game";
import { addColumnIfMissing } from "../../src/game/schema";
import { FakeFeeds } from "./helpers";

// The 1A survey DDL as it exists on the live DO.
const SURVEY_1A = `CREATE TABLE survey (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, category TEXT NOT NULL, created_at INTEGER NOT NULL,
  sold_to TEXT, sold_at INTEGER, price_minor INTEGER)`;

describe("survey migration (1A → 1D)", () => {
  it("adds species_id and premium_bp once; later constructions are no-ops", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const cols = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const sql = s.storage.sql;
      sql.exec("DROP TABLE IF EXISTS survey");
      sql.exec(SURVEY_1A);
      sql.exec("INSERT INTO survey (id, uid, category, created_at) VALUES ('old', 'u', 'map', 1)");
      const ledger = new Ledger(s.storage);
      ledger.migrate();
      new Game(s.storage, ledger, new FakeFeeds());
      new Game(s.storage, ledger, new FakeFeeds());
      return {
        names: sql.exec<{ name: string }>("SELECT name FROM pragma_table_info('survey')").toArray().map((r) => r.name),
        old: sql.exec<{ species_id: string | null; premium_bp: number }>("SELECT species_id, premium_bp FROM survey WHERE id = 'old'").one(),
        again: addColumnIfMissing(sql, "survey", "premium_bp", "premium_bp INTEGER NOT NULL DEFAULT 0"),
      };
    });
    expect(cols.names).toEqual(expect.arrayContaining(["species_id", "premium_bp"]));
    expect(cols.old).toEqual({ species_id: null, premium_bp: 0 });
    expect(cols.again).toBe(false);
  });

  it("addColumnIfMissing alters once, then returns false", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const r = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const sql = s.storage.sql;
      sql.exec("CREATE TABLE t_mig (a INTEGER)");
      return [addColumnIfMissing(sql, "t_mig", "b", "b TEXT"), addColumnIfMissing(sql, "t_mig", "b", "b TEXT")];
    });
    expect(r).toEqual([true, false]);
  });
});
