import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { displayName } from "../../src/game/naming";
import { CATALOG, speciesById } from "../../src/game/species";
import { grantSurvey } from "../../src/game/surveys";
import { fallbackName } from "../../src/names/guided";
import { DAY, H, T0, freshEconomy, key, withCatalog } from "./helpers";

const UID = "firebase-uid-AbC123xyz";

async function played() {
  const eco = await freshEconomy();
  await eco.rpc.act(UID, key(), { type: "set_city", city: "ist" }, T0 - 20 * H);
  eco.feeds.set("ist", T0 - 20 * H, [...Array(12).fill("fog"), ...Array(8).fill("rain")]);
  await eco.rpc.act(UID, key(), { type: "claim_jars" }, T0);
  await eco.rpc.act(UID, key(), { type: "claim_draw" }, T0);
  await eco.rpc.act(UID, key(), { type: "craft_start", recipe: "fog_flask" }, T0);
  const sid = await runInDurableObject(eco.stub, (_i: EconomyDO, s) => grantSurvey(s.storage.sql, UID, "map", T0));
  await eco.rpc.act(UID, key(), { type: "sell_survey", surveyId: sid, patron: "sterling" }, T0);
  return eco;
}

const ledgerText = (stub: DurableObjectStub<EconomyDO>) =>
  runInDurableObject(stub, (_i: EconomyDO, s) =>
    [
      ...s.storage.sql.exec<{ v: string }>("SELECT owner_id v FROM account").toArray(),
      ...s.storage.sql.exec<{ v: string }>("SELECT actor || ' ' || idem_key || ' ' || meta v FROM journal").toArray(),
    ].map((r) => r.v).join("\n"));

describe("ledger pseudonyms", () => {
  it("no raw uid anywhere in ledger tables", async () => {
    const { stub } = await played();
    expect(await ledgerText(stub)).not.toContain(UID);
  });

  it("after deletion nothing links the uid to the ledger", async () => {
    const { stub, rpc } = await played();
    await rpc.deleteAccount(UID, T0 + H);
    const left = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const tables = ["pseudonym", "player", "activity", "action_log", "witness", "fog_lot", "craft", "survey", "field_find"];
      return tables.map((t) => s.storage.sql.exec(`SELECT 1 FROM ${t} WHERE uid = ?`, UID).toArray().length).reduce((a, b) => a + b, 0);
    });
    expect(left).toBe(0);
  });
});

describe("deleting an account that discovered and named species", () => {
  const [S1, S2, S3] = CATALOG.filter((s) => s.rarity === "common").map((s) => s.id) as [string, string, string];

  async function namedThenDeleted() {
    const eco = await freshEconomy();
    const { stub, rpc } = eco;
    for (const u of ["A", "B"]) await rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
    // Day 1: A finds S1 first and names it (guided → approved); B finds it second.
    await withCatalog(stub, [S1]);
    expect((await rpc.act("A", key(), { type: "discover" }, T0)).status).toBe(200);
    expect((await rpc.act("B", key(), { type: "discover" }, T0)).status).toBe(200);
    const g = await rpc.act("A", key(), { type: "name_species", speciesId: S1, guided: { epithet: 1 } }, T0);
    expect(g.status).toBe(200);
    // Day 2: B finds S2 first and names it; A finds it too and reports B's name.
    await withCatalog(stub, [S2]);
    expect((await rpc.act("B", key(), { type: "discover" }, T0 + DAY)).status).toBe(200);
    expect((await rpc.act("A", key(), { type: "discover" }, T0 + DAY)).status).toBe(200);
    expect((await rpc.act("B", key(), { type: "name_species", speciesId: S2, guided: { epithet: 2 } }, T0 + DAY)).status).toBe(200);
    expect((await rpc.act("A", key(), { type: "report", target: "name", speciesId: S2 }, T0 + DAY)).status).toBe(200);
    // Day 3: A finds S3 first and proposes a free name (pending).
    await withCatalog(stub, [S3]);
    expect((await rpc.act("A", key(), { type: "discover" }, T0 + 2 * DAY)).status).toBe(200);
    const p = await rpc.act("A", key(), { type: "name_species", speciesId: S3, free: { text: "Gece Feneri", acceptTerms: true } }, T0 + 2 * DAY);
    expect(p.status).toBe(200);
    const pidA = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ pid: string }>("SELECT pid FROM pseudonym WHERE uid = ?", "A").one().pid);
    await rpc.deleteAccount("A", T0 + 2 * DAY + H);
    await withCatalog(stub, [S1, S2, S3]);
    return { ...eco, pidA, approvedId: (g.body as { nameId: string }).nameId, pendingId: (p.body as { nameId: string }).nameId };
  }

  it("no discovery row keeps A's uid or pid", async () => {
    const { stub, pidA } = await namedThenDeleted();
    const rows = await runInDurableObject(stub, (_i: EconomyDO, s) =>
      ["species_claim", "species_name", "report", "field_find"].map((t) => JSON.stringify(s.storage.sql.exec(`SELECT * FROM ${t}`).toArray())).join("\n"));
    expect(rows).not.toContain("\"A\"");
    expect(rows).not.toContain(pidA);
  });

  it("A's approved name stays, credited to a former explorer; the pending name is gone and its claim shows the fallback", async () => {
    const { stub, rpc, approvedId, pendingId } = await namedThenDeleted();
    const atlas = (await rpc.sync("B", T0 + 3 * DAY)).atlas as { id: string; name: string; nameState: string; credit: string; handle: string | null }[];
    const e1 = atlas.find((e) => e.id === S1)!;
    expect(e1).toMatchObject({ nameState: "approved", credit: "former", handle: null });
    const left = await runInDurableObject(stub, (_i: EconomyDO, s) => ({
      approved: s.storage.sql.exec<{ status: string; text: string }>("SELECT status, text FROM species_name WHERE id = ?", approvedId).toArray(),
      pending: s.storage.sql.exec("SELECT 1 FROM species_name WHERE id = ?", pendingId).toArray().length,
      claim3: s.storage.sql.exec<{ name_id: string | null; first_pid: string | null }>("SELECT name_id, first_pid FROM species_claim WHERE species_id = ?", S3).one(),
    }));
    expect(left.approved).toEqual([{ status: "approved", text: e1.name }]);
    expect(left.pending).toBe(0);
    expect(left.claim3).toEqual({ name_id: null, first_pid: null });
    // B never found S3, so its entry is blank; the fallback is checked through displayName.
    const shown = await runInDurableObject(stub, (_i: EconomyDO, s) => displayName(s.storage.sql, speciesById(S3)!, null));
    expect(shown).toEqual({ name: fallbackName(speciesById(S3)!), state: "fallback" });
  });
});
