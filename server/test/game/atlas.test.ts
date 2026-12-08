import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { publicHandle } from "../../src/game/discovery";
import { accountCode } from "../../src/game/pseudonym";
import { CATALOG } from "../../src/game/species";
import { H, T0, freshEconomy, key, withCatalog } from "./helpers";

const ALL = CATALOG.map((s) => s.id);
const ONE = CATALOG.find((s) => s.weather === "fog" && s.rarity === "common")!.id;
type Entry = Record<string, unknown> & { id: string; found: boolean; finders: number };

async function camp(ids: readonly string[] = ALL) {
  const e = await freshEconomy();
  await withCatalog(e.stub, ids);
  return e;
}
const pidOfUid = (stub: DurableObjectStub<EconomyDO>, uid: string) =>
  runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ pid: string }>("SELECT pid FROM pseudonym WHERE uid = ?", uid).one().pid);

describe("atlas and discovery in sync", () => {
  it("a new camp sees 36 blank entries, sorted by id, and a discovery available", async () => {
    const { rpc } = await camp();
    await rpc.act("n1", key(), { type: "set_city", city: "ist" }, T0 - H);
    const s = await rpc.sync("n1", T0);
    expect(s.atlas).toHaveLength(36);
    expect(s.atlas.map((e: Entry) => e.id)).toEqual([...ALL].sort());
    for (const e of s.atlas as Entry[]) expect(e).toEqual({ id: e.id, found: false, finders: 0 });
    expect(s.discovery).toEqual({ availableToday: true, today: null });
    expect(s.moderator).toBe(false);
  });

  it("no city or nothing approved: no discovery offered", async () => {
    const { rpc } = await camp([]);
    expect((await rpc.sync("n2", T0)).discovery).toEqual({ availableToday: false, today: null });
    await rpc.act("n2", key(), { type: "set_city", city: "ist" }, T0 - H);
    const s = await rpc.sync("n2", T0);
    expect(s.discovery).toEqual({ availableToday: false, today: null });
    expect(s.atlas).toEqual([]);
  });

  it("first finder: credit me, can name; today's discovery shown; second finder sees a handle", async () => {
    const { stub, rpc } = await camp([ONE]);
    await rpc.act("alice-uid", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("bob-uid", key(), { type: "set_city", city: "ist" }, T0 - H);
    const found = (await rpc.act("alice-uid", key(), { type: "discover" }, T0)).body as { speciesId: string; surveyId: string };
    const sa = await rpc.sync("alice-uid", T0 + H);
    expect(sa.discovery).toEqual({ availableToday: false, today: { speciesId: ONE, isNew: true, isFirst: true, surveyId: found.surveyId } });
    const ea = sa.atlas[0] as Entry;
    expect(ea).toMatchObject({ id: ONE, found: true, finders: 1, credit: "me", handle: null, canName: true, nameState: "fallback", firstDay: "2026-12-07", myDay: "2026-12-07" });
    expect(typeof ea.name).toBe("string");
    expect(sa.surveys).toEqual([{ id: found.surveyId, category: expect.any(String), speciesId: ONE, premiumBp: 5000 }]);

    await rpc.act("bob-uid", key(), { type: "discover" }, T0 + H);
    const sb = await rpc.sync("bob-uid", T0 + 2 * H);
    expect(sb.discovery.today).toMatchObject({ speciesId: ONE, isNew: true, isFirst: false });
    const eb = sb.atlas[0] as Entry;
    expect(eb).toMatchObject({ found: true, finders: 2, credit: "handle", canName: false, name: ea.name });
    expect(eb.handle).toMatch(/^Kâşif [0-9A-F]{4}$/);
    const pidA = await pidOfUid(stub, "alice-uid");
    expect(eb.handle).toBe(await publicHandle("test-salt", pidA));

    // No identifier of A reaches B.
    const raw = JSON.stringify(sb);
    expect(raw).not.toContain(pidA);
    expect(raw).not.toContain(accountCode(pidA));
    expect(raw).not.toContain("alice-uid");
  });

  it("canName turns false once a name is proposed; a pending name shows only to its proposer", async () => {
    const { rpc } = await camp([ONE]);
    await rpc.act("a", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("b", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("a", key(), { type: "discover" }, T0);
    await rpc.act("b", key(), { type: "discover" }, T0);
    await rpc.act("a", key(), { type: "name_species", speciesId: ONE, free: { text: "Gece Feneri", acceptTerms: true } }, T0);
    expect((await rpc.sync("a", T0 + H)).atlas[0]).toMatchObject({ name: "Gece Feneri", nameState: "pending_mine", canName: false });
    expect((await rpc.sync("b", T0 + H)).atlas[0]).toMatchObject({ nameState: "fallback", canName: false });
  });

  it("first finder deleted: credit former, no handle", async () => {
    const { stub, rpc } = await camp([ONE]);
    await rpc.act("a", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("b", key(), { type: "set_city", city: "ist" }, T0 - H);
    await rpc.act("a", key(), { type: "discover" }, T0);
    await rpc.act("b", key(), { type: "discover" }, T0);
    await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("UPDATE species_claim SET first_pid = NULL"));
    expect((await rpc.sync("b", T0 + H)).atlas[0]).toMatchObject({ credit: "former", handle: null });
  });

  it("moderator is true only for uid-admin", async () => {
    const { rpc } = await camp();
    expect((await rpc.sync("uid-admin", T0)).moderator).toBe(true);
    expect((await rpc.sync("uid-x", T0)).moderator).toBe(false);
  });
});
