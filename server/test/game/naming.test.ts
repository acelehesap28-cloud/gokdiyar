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

  it("the same normalized text as an approved name on another species: NAME_TAKEN", async () => {
    const { stub, rpc } = await camp();
    const g = (await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).body as Named;
    await findBoth(stub, rpc, S3, 2);
    expect(await nameAct(rpc, "A", S3, { free: { text: g.display.toLocaleUpperCase("tr"), acceptTerms: true } })).toEqual({ status: 409, body: { error: "NAME_TAKEN" } });
  });

  it("a pending name of another player does not block (no leak); both stay pending", async () => {
    const { stub, rpc } = await camp();
    expect((await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: true } })).status).toBe(200);
    await withCatalog(stub, [S1, S3]);
    for (const u of ["B", "A"]) expect((await rpc.act(u, key(), { type: "discover" }, T0 + 2 * DAY)).status).toBe(200);
    expect((await nameAct(rpc, "B", S3, { free: { text: "GECE FENERİ", acceptTerms: true } })).body).toMatchObject({ status: "pending" });
    expect((await nameRows(stub)).map((r) => r.status)).toEqual(["pending", "pending"]);
  });

  it("unknown species: UNKNOWN_SPECIES (404)", async () => {
    const { rpc } = await camp();
    expect(await nameAct(rpc, "A", S2, { guided: { epithet: 0 } })).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
  });

  it("naming.enabled = false: NAMING_PAUSED", async () => {
    const { stub, rpc } = await camp();
    await withNaming(stub, { enabled: false });
    const k = key();
    expect(await nameAct(rpc, "A", S1, { guided: { epithet: 0 } }, T0 + 3 * DAY, k)).toEqual({ status: 409, body: { error: "NAMING_PAUSED" } });
    // Not stored under the key: the same key succeeds once naming is back on.
    await withNaming(stub, { enabled: true });
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 0 } }, T0 + 3 * DAY, k)).status).toBe(200);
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
  const rep = (rpc: EconomyRpc, uid: string, target: "name" | "plate", speciesId: string, at = T0 + 3 * DAY + H) =>
    rpc.act(uid, key(), { type: "report", target, speciesId }, at);
  /** C and D find S1 too (A and B already did in camp()). */
  async function moreFinders(rpc: EconomyRpc) {
    for (const u of ["C", "D"]) expect((await rpc.act(u, key(), { type: "discover" }, T0)).status).toBe(200);
  }

  it("a player reports the approved name they see by species; three distinct reports in the window hide it", async () => {
    const { stub, rpc } = await camp();
    await moreFinders(rpc);
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).status).toBe(200);
    expect(await rep(rpc, "B", "name", S1)).toEqual({ status: 200, body: { ok: true } });
    expect(await rep(rpc, "B", "name", S1)).toEqual({ status: 409, body: { error: "ALREADY_REPORTED" } });
    expect(await rep(rpc, "A", "name", S1)).toEqual({ status: 409, body: { error: "CANNOT_REPORT_OWN" } });
    expect((await rep(rpc, "C", "name", S1)).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("approved");
    expect((await rep(rpc, "D", "name", S1)).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("hidden");
    // Hidden: everyone sees the fallback again, so there is no name left to report.
    expect(await rep(rpc, "D", "name", S1)).toEqual({ status: 404, body: { error: "UNKNOWN_NAME" } });
  });

  it("an approved name is hidden only inside the report window", async () => {
    const { stub, rpc } = await camp();
    await moreFinders(rpc);
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).status).toBe(200);
    const late = T0 + 3 * DAY + 49 * H;
    for (const u of ["B", "C", "D"]) expect((await rep(rpc, u, "name", S1, late)).status).toBe(200);
    expect((await nameRows(stub))[0]!.status).toBe("approved");
  });

  it("no approved name (none yet, or only the proposer's pending one): UNKNOWN_NAME (404)", async () => {
    const { rpc } = await camp();
    expect(await rep(rpc, "B", "name", S1)).toEqual({ status: 404, body: { error: "UNKNOWN_NAME" } });
    expect((await nameAct(rpc, "A", S1, { free: { text: "Gece Feneri", acceptTerms: true } })).status).toBe(200);
    expect(await rep(rpc, "B", "name", S1)).toEqual({ status: 404, body: { error: "UNKNOWN_NAME" } });
  });

  it("only a finder of the species may report its name or plate: NOT_FOUND_BY_YOU (409)", async () => {
    const { rpc } = await camp();
    expect((await nameAct(rpc, "A", S1, { guided: { epithet: 0 } })).status).toBe(200);
    expect(await rep(rpc, "C", "name", S1)).toEqual({ status: 409, body: { error: "NOT_FOUND_BY_YOU" } });
    expect(await rep(rpc, "C", "plate", S1)).toEqual({ status: 409, body: { error: "NOT_FOUND_BY_YOU" } });
  });

  it("unknown species: UNKNOWN_SPECIES (404); a finder may report a plate; the old {id} shape is refused", async () => {
    const { rpc } = await camp();
    expect(await rep(rpc, "B", "name", S2, T0)).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
    expect(await rep(rpc, "B", "plate", S2, T0)).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
    expect(await rep(rpc, "B", "plate", S1, T0)).toEqual({ status: 200, body: { ok: true } });
    expect((await rep(rpc, "B", "plate", "x".repeat(65), T0)).status).toBe(400);
    expect((await rpc.act("B", key(), { type: "report", target: "plate", id: S1 }, T0)).status).toBe(400);
  });
});
