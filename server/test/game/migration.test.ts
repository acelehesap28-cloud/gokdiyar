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

  it("1D live DO: species_claim gains finders (backfilled once), name index reserves approved and hidden texts", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const r = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const sql = s.storage.sql;
      sql.exec("DROP TABLE IF EXISTS species_claim");
      sql.exec("CREATE TABLE species_claim (species_id TEXT PRIMARY KEY, first_pid TEXT, at INTEGER NOT NULL, name_id TEXT, proposals INTEGER NOT NULL DEFAULT 0)");
      sql.exec("INSERT INTO species_claim (species_id, first_pid, at) VALUES ('s1', NULL, 1), ('s2', 'p', 1)");
      sql.exec("DELETE FROM field_find");
      sql.exec("INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at) VALUES ('u1', 'd', 's2', 'x', 1, 1, 1), ('u2', 'd', 's2', 'y', 2, 1, 1)");
      sql.exec("DROP INDEX IF EXISTS name_norm_approved");
      sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS name_norm_live ON species_name (normalized) WHERE status IN ('pending','approved','hidden')");
      const ledger = new Ledger(s.storage);
      ledger.migrate();
      new Game(s.storage, ledger, new FakeFeeds());
      sql.exec("UPDATE species_claim SET finders = finders + 5 WHERE species_id = 's2'");
      new Game(s.storage, ledger, new FakeFeeds());
      return {
        finders: sql.exec<{ species_id: string; finders: number }>("SELECT species_id, finders FROM species_claim ORDER BY species_id").toArray().map((x) => [x.species_id, Number(x.finders)]),
        indexes: sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'species_name' AND name LIKE 'name_norm%'").toArray().map((x) => x.name),
      };
    });
    expect(r.finders).toEqual([["s1", 1], ["s2", 7]]);
    expect(r.indexes).toEqual(["name_norm_reserved"]);
  });

  it("the approved-only name index (1D draft on the live DO) is replaced by the reserved index, idempotently", async () => {
    const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
    const idx = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const sql = s.storage.sql;
      sql.exec("DROP INDEX IF EXISTS name_norm_reserved");
      sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS name_norm_approved ON species_name (normalized) WHERE status = 'approved'");
      const ledger = new Ledger(s.storage);
      ledger.migrate();
      new Game(s.storage, ledger, new FakeFeeds());
      new Game(s.storage, ledger, new FakeFeeds());
      return sql.exec<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'species_name' AND name LIKE 'name_norm%'").toArray();
    });
    expect(idx.map((x) => x.name)).toEqual(["name_norm_reserved"]);
    expect(idx[0]!.sql).toContain("('approved','hidden')");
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
