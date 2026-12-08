import { runInDurableObject } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { GAME } from "../../src/game/config";
import { pickSpecies, premiumFor } from "../../src/game/discovery";
import { CATALOG, speciesById } from "../../src/game/species";
import { DAY, H, T0, freshEconomy, key, withCatalog, withPid } from "./helpers";

const ALL = CATALOG.map((s) => s.id);
// A common species: it is in the calm-day pool, so it is found without any witness.
const ONE = CATALOG.find((s) => s.weather === "fog" && s.rarity === "common")!.id;
const RARE = CATALOG.find((s) => s.weather === "fog" && s.rarity === "rare")!.id;
type Found = { speciesId: string; isNew: boolean; isFirst: boolean; rank: number; surveyId: string; premiumBp: number };

async function camp(ids: readonly string[] = ALL) {
  const e = await freshEconomy();
  await withCatalog(e.stub, ids);
  return e;
}

describe("discover", () => {
  it("first discover: new, first, rank 1, premium 5000, one unsold survey tied to the species", async () => {
    const { stub, rpc } = await camp();
    await rpc.act("d1", key(), { type: "set_city", city: "ist" }, T0 - H);
    const r = await rpc.act("d1", key(), { type: "discover" }, T0);
    expect(r.status).toBe(200);
    const b = r.body as Found;
    expect(b).toMatchObject({ isNew: true, isFirst: true, rank: 1, premiumBp: 5000 });
    expect(speciesById(b.speciesId)).toBeDefined();
    const rows = await runInDurableObject(stub, (_i: EconomyDO, s) =>
      s.storage.sql.exec<{ id: string; species_id: string; premium_bp: number; category: string }>("SELECT id, species_id, premium_bp, category FROM survey WHERE uid = 'd1' AND sold_to IS NULL").toArray(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: b.surveyId, species_id: b.speciesId, premium_bp: 5000 });
    expect(rows[0]!.category).toBe(speciesById(b.speciesId)!.kind === "flora" ? "botanical" : "species");
  });

  it("one discovery per camp-local day; a replay returns the same body", async () => {
    const { rpc } = await camp();
    await rpc.act("d2", key(), { type: "set_city", city: "ist" }, T0 - H);
    const k = key();
    const first = await rpc.act("d2", k, { type: "discover" }, T0);
    const second = await rpc.act("d2", key(), { type: "discover" }, T0 + H);
    expect(second).toEqual({ status: 409, body: { error: "DISCOVERY_DONE_TODAY" } });
    expect(await rpc.act("d2", k, { type: "discover" }, T0)).toEqual(first);
  });

  it("without a city: CITY_NOT_SET", async () => {
    const { rpc } = await camp();
    expect(await rpc.act("d0", key(), { type: "discover" }, T0)).toEqual({ status: 409, body: { error: "CITY_NOT_SET" } });
  });

  it("nothing approved for the day's pool: DISCOVERY_UNAVAILABLE, nothing recorded", async () => {
    const { stub, rpc } = await camp([RARE]);
    await rpc.act("none", key(), { type: "set_city", city: "ist" }, T0 - H);
    expect(await rpc.act("none", key(), { type: "discover" }, T0)).toEqual({ status: 409, body: { error: "DISCOVERY_UNAVAILABLE" } });
    const n = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("SELECT 1 FROM survey WHERE uid = 'none'").toArray().length);
    expect(n).toBe(0);
  });

  it("DISCOVERY_UNAVAILABLE is not stored under the key: the same key succeeds once the pool is not empty", async () => {
    const { stub, rpc } = await camp([RARE]);
    await rpc.act("wait", key(), { type: "set_city", city: "ist" }, T0 - H);
    const k = key();
    expect(await rpc.act("wait", k, { type: "discover" }, T0)).toEqual({ status: 409, body: { error: "DISCOVERY_UNAVAILABLE" } });
    await withCatalog(stub, [RARE, ONE]);
    expect(await rpc.act("wait", k, { type: "discover" }, T0 + H)).toMatchObject({ status: 200, body: { speciesId: ONE, rank: 1 } });
  });

  it("extra fields are refused", async () => {
    const { rpc } = await camp();
    await rpc.act("dx", key(), { type: "set_city", city: "ist" }, T0 - H);
    expect((await rpc.act("dx", key(), { type: "discover", speciesId: ALL[0] }, T0)).status).toBe(400);
  });

  it("the next local day is deterministic for the same pid", async () => {
    const pid = "0123456789abcdef0123456789abcdef";
    const runs: string[][] = [];
    for (let i = 0; i < 2; i++) {
      const { stub, rpc } = await camp();
      await withPid(stub, "same", pid);
      await rpc.act("same", key(), { type: "set_city", city: "ist" }, T0 - H);
      const a = await rpc.act("same", key(), { type: "discover" }, T0);
      const b = await rpc.act("same", key(), { type: "discover" }, T0 + DAY);
      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      runs.push([(a.body as Found).speciesId, (b.body as Found).speciesId]);
    }
    expect(runs[0]).toEqual(runs[1]);
  });

  it("a witnessed fog hour picks a fog species; no witness picks a common one", async () => {
    const { rpc, feeds } = await camp();
    await rpc.act("fog", key(), { type: "set_city", city: "ist" }, T0 - H);
    feeds.set("ist", T0, ["fog"]);
    await rpc.sync("fog", T0);
    const f = (await rpc.act("fog", key(), { type: "discover" }, T0 + 10 * 60_000)).body as Found;
    expect(speciesById(f.speciesId)!.weather).toBe("fog");

    await rpc.act("calm", key(), { type: "set_city", city: "dxb" }, T0 - H);
    const c = (await rpc.act("calm", key(), { type: "discover" }, T0)).body as Found;
    expect(speciesById(c.speciesId)!.rarity).toBe("common");
  });

  it("three finders of one species: ranks 1, 2, 3 and premiums 5000, 2500, 1666; only the first is first", async () => {
    const { rpc } = await camp([ONE]);
    const out: Found[] = [];
    for (const u of ["A", "B", "C"]) {
      await rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
      const r = await rpc.act(u, key(), { type: "discover" }, T0);
      expect(r.status).toBe(200);
      out.push(r.body as Found);
    }
    expect(out.map((o) => o.speciesId)).toEqual([ONE, ONE, ONE]);
    expect(out.map((o) => o.rank)).toEqual([1, 2, 3]);
    expect(out.map((o) => o.premiumBp)).toEqual([5000, 2500, 1666]);
    expect(out.map((o) => o.isFirst)).toEqual([true, false, false]);
  });

  it("finder ranks are never re-issued after an account deletion; atlas finders counts every finder ever", async () => {
    const { rpc } = await camp([ONE]);
    for (const u of ["A", "B", "C"]) await rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
    expect((await rpc.act("A", key(), { type: "discover" }, T0)).body).toMatchObject({ rank: 1, isFirst: true, premiumBp: 5000 });
    await rpc.deleteAccount("A", T0 + H);
    expect((await rpc.act("B", key(), { type: "discover" }, T0 + 2 * H)).body).toMatchObject({ rank: 2, isFirst: false, premiumBp: 2500 });
    expect((await rpc.act("C", key(), { type: "discover" }, T0 + 3 * H)).body).toMatchObject({ rank: 3, isFirst: false, premiumBp: 1666 });
    const atlas = (await rpc.sync("C", T0 + 4 * H)).atlas as { id: string; finders: number }[];
    expect(atlas.find((e) => e.id === ONE)!.finders).toBe(3);
  });

  it("a re-find is not new: rank 0, premium 0", async () => {
    const { rpc } = await camp([ONE]);
    await rpc.act("re", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("re", key(), { type: "discover" }, T0);
    const r = (await rpc.act("re", key(), { type: "discover" }, T0 + DAY)).body as Found;
    expect(r).toMatchObject({ speciesId: ONE, isNew: false, isFirst: false, rank: 0, premiumBp: 0 });
  });

  it("8 players in parallel on one species: exactly one first, ranks 1..8 without duplicates", async () => {
    const { rpc } = await camp([ONE]);
    const uids = Array.from({ length: 8 }, (_, i) => `p${i}`);
    for (const u of uids) await rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
    const res = await Promise.all(uids.map((u) => rpc.act(u, key(), { type: "discover" }, T0)));
    for (const r of res) expect(r.status).toBe(200);
    const b = res.map((r) => r.body as Found);
    expect(b.filter((x) => x.isFirst)).toHaveLength(1);
    expect(b.map((x) => x.rank).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("premiumFor follows firstPremiumBp / rank for the first premiumRanks finders", () => {
    expect([1, 2, 3, 4, 5].map(premiumFor)).toEqual([5000, 2500, 1666, 1250, 0]);
    expect(premiumFor(0)).toBe(0);
  });

  it("pickSpecies never returns an owned species while an unowned one is in the pool", () => {
    fc.assert(
      fc.property(
        fc.subarray(CATALOG as never[], { minLength: 1 }),
        fc.func(fc.boolean()),
        fc.string(),
        (pool, owns, seed) => {
          const owned = new Set(pool.filter((s) => owns(s)).map((s) => (s as (typeof CATALOG)[number]).id));
          const got = pickSpecies(pool, owned, seed, GAME.discovery.rarityWeights);
          expect(pool).toContain(got);
          if (pool.some((s) => !owned.has((s as (typeof CATALOG)[number]).id))) expect(owned.has(got.id)).toBe(false);
        },
      ),
    );
  });
});
