import { runInDurableObject } from "cloudflare:test";
import fixture from "../../../content/map/fixtures/revealed.v1.json";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { addColumnIfMissing } from "../../src/game/schema";
import { migrateDiscovery } from "../../src/game/discovery";
import { biomeOf, MAP, neighbours, pickTile, revealedSet } from "../../src/game/map";
import { CATALOG, speciesById } from "../../src/game/species";
import { DAY, H, T0, freshEconomy, key, withCatalog } from "./helpers";

const T = MAP.tiles;
const land = T.filter((t) => t.biome !== "sea");
const ONE = CATALOG.find((s) => s.weather === "fog" && s.rarity === "common")!.id;
type Found = { speciesId: string; tile: number };

describe("map content", () => {
  it("127 tiles; neighbours are symmetric and 6 at most", () => {
    expect(T).toHaveLength(127);
    for (const t of T) {
      expect(neighbours(t.id).length).toBeLessThanOrEqual(6);
      for (const n of neighbours(t.id)) expect(neighbours(n)).toContain(t.id);
    }
    expect(neighbours(0)).toHaveLength(6);
  });

  it("biomeOf follows the three live weathers", () => {
    expect([biomeOf("fog"), biomeOf("rain"), biomeOf("clear_night")]).toEqual(["marsh", "forest", "ridge"]);
  });
});

describe("revealedSet", () => {
  it("equals every shared fixture case", () => {
    expect(fixture.length).toBeGreaterThanOrEqual(6);
    for (const c of fixture) expect([...revealedSet(c.finds)].sort((a, b) => a - b)).toEqual(c.revealed);
  });
});

describe("pickTile", () => {
  it("is deterministic in the seed and returns an unrevealed tile of the biome", () => {
    const rev = revealedSet([]);
    for (const biome of ["marsh", "forest", "ridge"] as const) {
      const a = pickTile(rev, biome, "p|2026-12-07|tile");
      expect(pickTile(rev, biome, "p|2026-12-07|tile")).toBe(a);
      expect(T[a]!.biome).toBe(biome);
      expect(rev.has(a)).toBe(false);
    }
  });

  it("takes the lowest ring that still has an unrevealed tile of the biome", () => {
    const rev = revealedSet([]);
    for (const biome of ["marsh", "forest", "ridge"] as const) {
      const open = T.filter((t) => t.biome === biome && !rev.has(t.id));
      const low = Math.min(...open.map((t) => t.ring));
      for (let i = 0; i < 20; i++) expect(T[pickTile(rev, biome, `s${i}`)]!.ring).toBe(low);
    }
  });

  it("picks the id at fnv index among the lowest-ring candidates sorted by id", () => {
    const rev = revealedSet([]);
    const ids = T.filter((t) => t.biome === "marsh" && !rev.has(t.id) && t.ring === 2).map((t) => t.id);
    const got = new Set(Array.from({ length: 60 }, (_, i) => pickTile(rev, "marsh", `x${i}`)));
    for (const g of got) expect(ids).toContain(g);
    expect(got.size).toBeGreaterThan(1);
  });

  it("falls back to any unrevealed non-sea tile (lowest ring) when the biome is exhausted", () => {
    const marsh = land.filter((t) => t.biome === "marsh").map((t) => t.id);
    const rev = new Set<number>([0, ...neighbours(0), ...marsh]);
    const open = land.filter((t) => !rev.has(t.id));
    expect(open.length).toBeGreaterThan(0);
    const low = Math.min(...open.map((t) => t.ring));
    for (let i = 0; i < 20; i++) {
      const p = pickTile(rev, "marsh", `f${i}`);
      expect(rev.has(p)).toBe(false);
      expect(T[p]!.biome).not.toBe("sea");
      expect(T[p]!.ring).toBe(low);
    }
  });

  it("repeats a tile of the biome when every non-sea tile is revealed", () => {
    const rev = new Set(land.map((t) => t.id));
    for (const biome of ["marsh", "forest", "ridge"] as const) {
      const p = pickTile(rev, biome, "all|revealed");
      expect(T[p]!.biome).toBe(biome);
      expect(pickTile(rev, biome, "all|revealed")).toBe(p);
    }
  });
});

describe("discovery tile", () => {
  async function camp() {
    const e = await freshEconomy();
    await withCatalog(e.stub, [ONE]);
    return e;
  }

  it("discover stores the tile of the species' biome and the action result carries it", async () => {
    const { stub, rpc } = await camp();
    await rpc.act("m1", key(), { type: "set_city", city: "ist" }, T0 - H);
    const r = await rpc.act("m1", key(), { type: "discover" }, T0);
    expect(r.status).toBe(200);
    const b = r.body as Found;
    expect(Number.isInteger(b.tile)).toBe(true);
    expect(T[b.tile]!.biome).toBe(biomeOf(speciesById(b.speciesId)!.weather));
    const row = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ tile: number | null }>("SELECT tile FROM field_find WHERE uid = 'm1'").one());
    expect(Number(row.tile)).toBe(b.tile);
  });

  it("a second find lands on a tile not revealed by the first (while the biome has open tiles)", async () => {
    const { rpc } = await camp();
    await rpc.act("m2", key(), { type: "set_city", city: "ist" }, T0 - H);
    const a = (await rpc.act("m2", key(), { type: "discover" }, T0)).body as Found;
    const b = (await rpc.act("m2", key(), { type: "discover" }, T0 + DAY)).body as Found;
    expect(revealedSet([a.tile]).has(b.tile)).toBe(false);
  });

  it("every non-sea tile already revealed: discover still succeeds with a repeat tile (Review Focus 2)", async () => {
    const { stub, rpc } = await camp();
    await rpc.act("m3", key(), { type: "set_city", city: "ist" }, T0 - H);
    await runInDurableObject(stub, (_i: EconomyDO, s) => {
      land.forEach((t, i) => {
        const day = new Date(Date.UTC(2020, 0, 1) + i * DAY).toISOString().slice(0, 10);
        s.storage.sql.exec("INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at, tile) VALUES ('m3', ?, 'old', ?, 0, 0, 1, ?)", day, `sv${i}`, t.id);
      });
    });
    const r = await rpc.act("m3", key(), { type: "discover" }, T0);
    expect(r.status).toBe(200);
    const b = r.body as Found;
    expect(T[b.tile]!.biome).toBe(biomeOf(speciesById(b.speciesId)!.weather));
  });

  it("sync map.finds: latest find per tile, no uid or pid", async () => {
    const { stub, rpc } = await camp();
    await rpc.act("m4", key(), { type: "set_city", city: "ist" }, T0 - H);
    await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const ins = (day: string, sp: string, at: number, tile: number) =>
        s.storage.sql.exec("INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at, tile) VALUES ('m4', ?, ?, ?, 0, 0, ?, ?)", day, sp, `sv-${day}`, at, tile);
      ins("2026-01-01", "old-a", 1, 9);
      ins("2026-01-02", "new-a", 2, 9);
      ins("2026-01-03", "only-b", 3, 4);
    });
    const sync = await rpc.sync("m4", T0);
    expect(sync.map).toEqual({
      version: 1,
      finds: [
        { tile: 4, speciesId: "only-b", day: "2026-01-03" },
        { tile: 9, speciesId: "new-a", day: "2026-01-02" },
      ],
    });
    const text = JSON.stringify(sync.map);
    expect(text).not.toContain("m4");
    expect(text).not.toMatch(/pid|uid/);
  });

  it("a legacy find with tile NULL: sync is fine, the map lacks it, discover ignores it (Review Focus 1)", async () => {
    const { stub, rpc } = await camp();
    await rpc.act("m5", key(), { type: "set_city", city: "ist" }, T0 - H);
    await runInDurableObject(stub, (_i: EconomyDO, s) => {
      s.storage.sql.exec("INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at, tile) VALUES ('m5', '2026-01-01', ?, 'legacy', 1, 1, 1, NULL)", ONE);
    });
    expect((await rpc.sync("m5", T0)).map).toEqual({ version: 1, finds: [] });
    const r = await rpc.act("m5", key(), { type: "discover" }, T0);
    expect(r.status).toBe(200);
    const b = r.body as Found;
    expect((await rpc.sync("m5", T0 + H)).map.finds).toEqual([{ tile: b.tile, speciesId: ONE, day: "2026-12-07" }]);
  });

  it("a player without finds syncs an empty map", async () => {
    const { rpc } = await camp();
    expect((await rpc.sync("nobody", T0)).map).toEqual({ version: 1, finds: [] });
  });

  it("the tile column migration is added once and is a no-op the second time", async () => {
    const { stub } = await camp();
    const r = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const sql = s.storage.sql;
      sql.exec("DROP TABLE IF EXISTS field_find");
      sql.exec(`CREATE TABLE field_find (uid TEXT NOT NULL, day TEXT NOT NULL, species_id TEXT NOT NULL, survey_id TEXT NOT NULL, rank INTEGER NOT NULL,
        is_new INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, day))`);
      sql.exec("INSERT INTO field_find (uid, day, species_id, survey_id, rank, is_new, at) VALUES ('u', 'd', 's', 'x', 1, 1, 1)");
      migrateDiscovery(sql);
      migrateDiscovery(sql);
      return {
        cols: sql.exec<{ name: string }>("SELECT name FROM pragma_table_info('field_find') WHERE name = 'tile'").toArray().length,
        old: sql.exec<{ tile: number | null }>("SELECT tile FROM field_find").one().tile,
        again: addColumnIfMissing(sql, "field_find", "tile", "tile INTEGER"),
      };
    });
    expect(r).toEqual({ cols: 1, old: null, again: false });
  });
});
