import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import type { ActResult } from "../../src/game/actions";
import { displayName } from "../../src/game/naming";
import { CATALOG, speciesById } from "../../src/game/species";
import { fallbackName, guidedName } from "../../src/names/guided";
import { DAY, H, T0, freshEconomy, key, withCatalog, withNaming, type EconomyRpc } from "./helpers";

// Common species: found from the calm-day pool without any witness.
const COMMONS = CATALOG.filter((s) => s.rarity === "common").map((s) => s.id);
const S1 = COMMONS[0]!;
const S2 = COMMONS[1]!;
const S3 = COMMONS[2]!;
type Named = { nameId: string; status: "approved" | "pending"; display: string };

/** A finds `id` first, then B (each on its own day index `d`). */
async function findBoth(stub: Parameters<typeof withCatalog>[0], rpc: EconomyRpc, id: string, d: number) {
  await withCatalog(stub, [id]);
  for (const u of ["A", "B"]) expect((await rpc.act(u, key(), { type: "discover" }, T0 + d * DAY)).status).toBe(200);
}

async function camp() {
  const e = await freshEconomy();
  for (const u of ["A", "B", "C", "D"]) await e.rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
  await findBoth(e.stub, e.rpc, S1, 0);
  return e;
}

const nameAct = (rpc: EconomyRpc, uid: string, speciesId: string, payload: object, at = T0 + 3 * DAY, k = key()): Promise<ActResult> =>
  rpc.act(uid, k, { type: "name_species", speciesId, ...payload }, at);

async function pidOf(stub: Parameters<typeof withCatalog>[0], uid: string): Promise<string> {
  return runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ pid: string }>("SELECT pid FROM pseudonym WHERE uid = ?", uid).one().pid);
}

async function nameRows(stub: Parameters<typeof withCatalog>[0]): Promise<{ id: string; status: string; text: string }[]> {
  return runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ id: string; status: string; text: string }>("SELECT id, status, text FROM species_name").toArray());
}

describe("name_species", () => {
  it("only the first discoverer may name", async () => {
    const { rpc } = await camp();
    expect(await nameAct(rpc, "B", S1, { guided: { epithet: 2 } })).toEqual({ status: 409, body: { error: "NOT_FIRST_DISCOVERER" } });
  });

  it("guided name is approved at once and locks the species", async () => {
    const { rpc } = await camp();
    const r = await nameAct(rpc, "A", S1, { guided: { epithet: 2 } });
    expect(r.status).toBe(200);
    const b = r.body as Named;
    expect(b.status).toBe("approved");
    expect(b.display).toBe(guidedName(speciesById(S1)!, 2));
    expect(await nameAct(rpc, "A", S1, { guided: { epithet: 1 } })).toEqual({ status: 409, body: { error: "NAME_LOCKED" } });
  });

  it("free text waits as pending; only the proposer sees it", async () => {
    const { stub, rpc } = await camp();
    await findBoth(stub, rpc, S2, 1);
    const r = await nameAct(rpc, "A", S2, { free: { text: "Gece Feneri", acceptTerms: true } });
    expect(r.status).toBe(200);
    expect((r.body as Named).status).toBe("pending");
    const [pa, pb] = [await pidOf(stub, "A"), await pidOf(stub, "B")];
    const s = speciesById(S2)!;
    const seen = await runInDurableObject(stub, (_i: EconomyDO, st) => [displayName(st.storage.sql, s, pa), displayName(st.storage.sql, s, pb), displayName(st.storage.sql, s, null)]);
    expect(seen[0]).toEqual({ name: "Gece Feneri", state: "pending_mine" });
    expect(seen[1]).toEqual({ name: fallbackName(s), state: "fallback" });
    expect(seen[2]).toEqual({ name: fallbackName(s), state: "fallback" });
  });

  it("free text needs acceptTerms: true (zod literal)", async () => {
    const { rpc } = await camp();
    expect(await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri" } })).toEqual({ status: 400, body: { error: "INVALID_REQUEST" } });
    expect(await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: false } })).toEqual({ status: 400, body: { error: "INVALID_REQUEST" } });
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 1 }, free: { text: "Gece Feneri", acceptTerms: true } })).status).toBe(400);
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 5 } })).status).toBe(400);
  });

  it("a blocked word in disguise is refused and nothing is inserted", async () => {
    const { stub, rpc } = await camp();
    for (const text of ["Fück Otu", "Ş1K", "Gece s i k"]) {
      expect(await nameAct(rpc, "A", S1, { free: { text, acceptTerms: true } }), text).toEqual({ status: 409, body: { error: "NAME_BLOCKED" } });
    }
    expect(await nameAct(rpc, "A", S1, { free: { text: "x", acceptTerms: true } })).toEqual({ status: 409, body: { error: "NAME_INVALID" } });
    expect(await nameRows(stub)).toEqual([]);
  });

  it("the same normalized text on another species: NAME_TAKEN", async () => {
    const { stub, rpc } = await camp();
    expect((await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: true } })).status).toBe(200);
    await findBoth(stub, rpc, S3, 2);
    expect(await nameAct(rpc, "A", S3, { free: { text: "GECE FENERİ", acceptTerms: true } })).toEqual({ status: 409, body: { error: "NAME_TAKEN" } });
  });

  it("unknown species: UNKNOWN_SPECIES (404)", async () => {
    const { rpc } = await camp();
    expect(await nameAct(rpc, "A", S2, { guided: { epithet: 0 } })).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
  });

  it("naming.enabled = false: NAMING_PAUSED", async () => {
    const { stub, rpc } = await camp();
    await withNaming(stub, { enabled: false });
    expect(await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).toEqual({ status: 409, body: { error: "NAMING_PAUSED" } });
  });

  it("an idempotent replay returns an identical body", async () => {
    const { rpc } = await camp();
    const k = key();
    const first = await nameAct(rpc, "A", S1, { guided: { epithet: 3 } }, T0 + 3 * DAY, k);
    expect(first.status).toBe(200);
    expect(await nameAct(rpc, "A", S1, { guided: { epithet: 3 } }, T0 + 3 * DAY, k)).toEqual(first);
  });

  it("after a rejection the proposer may propose once more, then the species is locked", async () => {
    const { stub, rpc } = await camp();
    const r = (await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: true } })).body as Named;
    await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("UPDATE species_name SET status = 'rejected', reason = 'other' WHERE id = ?", r.nameId));
    const pa = await pidOf(stub, "A");
    const seen = await runInDurableObject(stub, (_i: EconomyDO, st) => displayName(st.storage.sql, speciesById(S1)!, pa));
    expect(seen).toEqual({ name: fallbackName(speciesById(S1)!), state: "rejected_mine" });
    expect((await nameAct(rpc, "A", S1, { free: { text: "Sis Kandili", acceptTerms: true } })).status).toBe(200);
    const second = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ id: string }>("SELECT name_id AS id FROM species_claim WHERE species_id = ?", S1).one().id);
    await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("UPDATE species_name SET status = 'rejected' WHERE id = ?", second));
    expect(await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).toEqual({ status: 409, body: { error: "NAME_LOCKED" } });
  });
});

describe("report", () => {
  it("three distinct reports hide a pending name; duplicates and own reports are refused", async () => {
    const { stub, rpc } = await camp();
    const n = (await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: true } })).body as Named;
    const rep = (uid: string) => rpc.act(uid, key(), { type: "report", target: "name", id: n.nameId }, T0 + 3 * DAY + H);
    expect(await rep("B")).toEqual({ status: 200, body: { ok: true } });
    expect(await rep("B")).toEqual({ status: 409, body: { error: "ALREADY_REPORTED" } });
    expect(await rep("A")).toEqual({ status: 409, body: { error: "CANNOT_REPORT_OWN" } });
    expect((await rep("C")).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("pending");
    expect((await rep("D")).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("hidden");
  });

  it("an approved name is hidden only inside the report window", async () => {
    const { stub, rpc } = await camp();
    const n = (await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).body as Named;
    const late = T0 + 3 * DAY + 49 * H;
    for (const u of ["B", "C", "D"]) expect((await rpc.act(u, key(), { type: "report", target: "name", id: n.nameId }, late)).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("approved");
  });

  it("unknown name: UNKNOWN_NAME (404); a plate report needs an approved species", async () => {
    const { rpc } = await camp();
    expect(await rpc.act("B", key(), { type: "report", target: "name", id: "nope" }, T0)).toEqual({ status: 404, body: { error: "UNKNOWN_NAME" } });
    expect(await rpc.act("B", key(), { type: "report", target: "plate", id: S2 }, T0)).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
    expect(await rpc.act("B", key(), { type: "report", target: "plate", id: S1 }, T0)).toEqual({ status: 200, body: { ok: true } });
    expect((await rpc.act("B", key(), { type: "report", target: "plate", id: "x".repeat(65) }, T0)).status).toBe(400);
  });
});
