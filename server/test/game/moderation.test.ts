import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import type { ActResult } from "../../src/game/actions";
import { isModerator } from "../../src/game/moderation";
import { displayName } from "../../src/game/naming";
import { CATALOG, speciesById } from "../../src/game/species";
import { fallbackName } from "../../src/names/guided";
import { DAY, H, T0, freshEconomy, key, withCatalog, type EconomyRpc } from "./helpers";

const S1 = CATALOG.filter((s) => s.rarity === "common")[0]!.id;
const ADMIN = "uid-admin";
const AT = T0 + 3 * DAY;
type Queue = { names: { nameId: string; speciesId: string; kind: string; text: string; status: string; reports: number; createdAt: number }[]; plates: { speciesId: string; reports: number }[] };

const USERS = ["A", "B", "C", "D", "E", "F", "G"];

async function camp() {
  const e = await freshEconomy();
  await withCatalog(e.stub, [S1]);
  for (const u of USERS) await e.rpc.act(u, key(), { type: "set_city", city: "ist" }, T0 - H);
  // A finds S1 first; the others find it too (only finders may report).
  for (const u of USERS) expect((await e.rpc.act(u, key(), { type: "discover" }, T0)).status).toBe(200);
  return e;
}

const propose = async (rpc: EconomyRpc, text: string, at = AT): Promise<ActResult> =>
  rpc.act("A", key(), { type: "name_species", speciesId: S1, free: { text, acceptTerms: true } }, at);

async function pidOf(stub: Parameters<typeof withCatalog>[0], uid: string): Promise<string> {
  return runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ pid: string }>("SELECT pid FROM pseudonym WHERE uid = ?", uid).one().pid);
}
const seenBy = (stub: Parameters<typeof withCatalog>[0], pid: string | null) =>
  runInDurableObject(stub, (_i: EconomyDO, st) => displayName(st.storage.sql, speciesById(S1)!, pid));
const logRows = (stub: Parameters<typeof withCatalog>[0]) =>
  runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ name_id: string | null; species_id: string | null; decision: string; reason: string }>("SELECT name_id, species_id, decision, reason FROM moderation_log ORDER BY at, rowid").toArray());

describe("isModerator", () => {
  it("splits on commas, trims, fails closed", () => {
    expect(isModerator({ ADMIN_UIDS: " a , uid-admin " }, "uid-admin")).toBe(true);
    expect(isModerator({ ADMIN_UIDS: "a,b" }, "uid-admin")).toBe(false);
    expect(isModerator({ ADMIN_UIDS: "" }, "")).toBe(false);
    expect(isModerator({ ADMIN_UIDS: " , " }, "")).toBe(false);
    expect(isModerator({}, "uid-admin")).toBe(false);
  });
});

describe("moderation", () => {
  it("a non-moderator is refused by the RPC too", async () => {
    const { rpc } = await camp();
    expect(await rpc.modQueue("A", AT)).toEqual({ status: 403, body: { error: "FORBIDDEN" } });
    expect(await rpc.modDecide("A", { decision: "dismiss", speciesId: S1, reason: "ok" }, AT)).toEqual({ status: 403, body: { error: "FORBIDDEN" } });
  });

  it("pending free name → queue → approve: everyone sees it", async () => {
    const { stub, rpc } = await camp();
    const n = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    const q = (await rpc.modQueue(ADMIN, AT + H)).body as Queue;
    expect(q.names).toEqual([{ nameId: n.nameId, speciesId: S1, kind: "free", text: "Gece Feneri", status: "pending", reports: 0, createdAt: AT }]);
    expect(await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "approve", reason: "ok" }, AT + H)).toEqual({ status: 200, body: { ok: true } });
    expect(await seenBy(stub, await pidOf(stub, "B"))).toEqual({ name: "Gece Feneri", state: "approved" });
    expect(await seenBy(stub, null)).toEqual({ name: "Gece Feneri", state: "approved" });
    expect(((await rpc.modQueue(ADMIN, AT + H)).body as Queue).names).toEqual([]);
  });

  it("reject → fallback for everyone, a reasoned log row, one more proposal, then NAME_LOCKED", async () => {
    const { stub, rpc } = await camp();
    const n = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    expect((await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "reject", reason: "profanity" }, AT + H)).status).toBe(200);
    const fb = fallbackName(speciesById(S1)!);
    expect(await seenBy(stub, await pidOf(stub, "B"))).toEqual({ name: fb, state: "fallback" });
    expect((await seenBy(stub, await pidOf(stub, "A"))).name).toBe(fb);
    expect(await logRows(stub)).toEqual([{ name_id: n.nameId, species_id: S1, decision: "reject", reason: "profanity" }]);
    const second = await propose(rpc, "Sis Kandili", AT + 2 * H);
    expect(second.status).toBe(200);
    const id2 = (second.body as { nameId: string }).nameId;
    expect((await rpc.modDecide(ADMIN, { nameId: id2, decision: "reject", reason: "brand" }, AT + 3 * H)).status).toBe(200);
    expect(await propose(rpc, "Yağmur Feneri", AT + 4 * H)).toEqual({ status: 409, body: { error: "NAME_LOCKED" } });
  });

  it("a hidden name is queued; approve makes it visible again and old reports no longer count", async () => {
    const { stub, rpc } = await camp();
    const n = (await rpc.act("A", key(), { type: "name_species", speciesId: S1, guided: { epithet: 0 } }, AT)).body as { nameId: string; display: string };
    for (const u of ["B", "C", "D"]) expect((await rpc.act(u, key(), { type: "report", target: "name", speciesId: S1 }, AT + H)).status).toBe(200);
    const q = (await rpc.modQueue(ADMIN, AT + H)).body as Queue;
    expect(q.names.map((x) => [x.status, x.reports])).toEqual([["hidden", 3]]);
    expect((await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "approve", reason: "ok" }, AT + 2 * H)).status).toBe(200);
    expect(await seenBy(stub, null)).toEqual({ name: n.display, state: "approved" });
    expect(((await rpc.modQueue(ADMIN, AT + 2 * H)).body as Queue).names).toEqual([]);
    expect((await rpc.act("E", key(), { type: "report", target: "name", speciesId: S1 }, AT + 3 * H)).status).toBe(200);
    expect(await seenBy(stub, null)).toEqual({ name: n.display, state: "approved" });
  });

  it("an approved name with new reports is queued; plate reports are queued and dismissed", async () => {
    const { stub, rpc } = await camp();
    const g = (await rpc.act("A", key(), { type: "name_species", speciesId: S1, guided: { epithet: 1 } }, AT)).body as { nameId: string };
    expect((await rpc.act("B", key(), { type: "report", target: "name", speciesId: S1 }, AT + H)).status).toBe(200);
    expect((await rpc.act("C", key(), { type: "report", target: "plate", speciesId: S1 }, AT + H)).status).toBe(200);
    const q = (await rpc.modQueue(ADMIN, AT + H)).body as Queue;
    expect(q.names.map((x) => [x.nameId, x.status, x.kind, x.reports])).toEqual([[g.nameId, "approved", "guided", 1]]);
    expect(q.plates).toEqual([{ speciesId: S1, reports: 1 }]);
    expect((await rpc.modDecide(ADMIN, { speciesId: S1, decision: "dismiss", reason: "ok" }, AT + 2 * H)).status).toBe(200);
    expect(((await rpc.modQueue(ADMIN, AT + 2 * H)).body as Queue).plates).toEqual([]);
    expect((await logRows(stub)).map((r) => r.decision)).toEqual(["dismiss"]);
  });

  it("approve keeps the first approved_at; once the founder confirms a reported name, reports queue it but never hide it", async () => {
    const { stub, rpc } = await camp();
    const n = (await rpc.act("A", key(), { type: "name_species", speciesId: S1, guided: { epithet: 0 } }, AT)).body as { nameId: string; display: string };
    const row = () => runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ status: string; approved_at: number; confirmed: number }>("SELECT status, approved_at, confirmed FROM species_name WHERE id = ?", n.nameId).one());
    for (const u of ["B", "C", "D"]) expect((await rpc.act(u, key(), { type: "report", target: "name", speciesId: S1 }, AT + H)).status).toBe(200);
    expect((await row()).status).toBe("hidden");
    expect((await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "approve", reason: "ok" }, AT + 2 * H)).status).toBe(200);
    expect(await row()).toEqual({ status: "approved", approved_at: AT, confirmed: 1 });
    for (const u of ["E", "F", "G"]) expect((await rpc.act(u, key(), { type: "report", target: "name", speciesId: S1 }, AT + 3 * H)).status).toBe(200);
    expect((await row()).status).toBe("approved");
    expect(((await rpc.modQueue(ADMIN, AT + 3 * H)).body as Queue).names.map((x) => [x.status, x.reports])).toEqual([["approved", 3]]);
  });

  it("approving a pending name starts its window then (not confirmed); approving open reports on an approved name confirms it", async () => {
    const { stub, rpc } = await camp();
    const n = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    const row = () => runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ approved_at: number; confirmed: number }>("SELECT approved_at, confirmed FROM species_name WHERE id = ?", n.nameId).one());
    expect((await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "approve", reason: "ok" }, AT + H)).status).toBe(200);
    expect(await row()).toEqual({ approved_at: AT + H, confirmed: 0 });
    expect((await rpc.act("B", key(), { type: "report", target: "name", speciesId: S1 }, AT + 40 * H)).status).toBe(200);
    expect((await rpc.modDecide(ADMIN, { nameId: n.nameId, decision: "approve", reason: "ok" }, AT + 41 * H)).status).toBe(200);
    expect(await row()).toEqual({ approved_at: AT + H, confirmed: 1 });
  });

  it("approving a pending name whose text another approved name already has: NAME_TAKEN, it stays pending", async () => {
    const { stub, rpc } = await camp();
    const S2 = CATALOG.filter((s) => s.rarity === "common")[1]!.id;
    const a = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    await withCatalog(stub, [S1, S2]);
    expect((await rpc.act("B", key(), { type: "discover" }, T0 + DAY)).body).toMatchObject({ speciesId: S2, isFirst: true });
    const b = (await rpc.act("B", key(), { type: "name_species", speciesId: S2, free: { text: "GECE FENERİ", acceptTerms: true } }, AT)).body as { nameId: string; status: string };
    expect(b.status).toBe("pending");
    expect((await rpc.modDecide(ADMIN, { nameId: a.nameId, decision: "approve", reason: "ok" }, AT + H)).status).toBe(200);
    expect(await rpc.modDecide(ADMIN, { nameId: b.nameId, decision: "approve", reason: "ok" }, AT + H)).toEqual({ status: 409, body: { error: "NAME_TAKEN" } });
    const st = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ status: string }>("SELECT status FROM species_name WHERE id = ?", b.nameId).one().status);
    expect(st).toBe("pending");
    expect((await rpc.modDecide(ADMIN, { nameId: b.nameId, decision: "reject", reason: "unsuitable" }, AT + H)).status).toBe(200);
  });

  it("a hidden name keeps its text reserved: other proposals get NAME_TAKEN, approving one is refused, restoring it works", async () => {
    const { stub, rpc } = await camp();
    const S2 = CATALOG.filter((s) => s.rarity === "common")[1]!.id;
    const a = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    await withCatalog(stub, [S1, S2]);
    expect((await rpc.act("B", key(), { type: "discover" }, T0 + DAY)).body).toMatchObject({ speciesId: S2, isFirst: true });
    const proposeB = (at: number) => rpc.act("B", key(), { type: "name_species", speciesId: S2, free: { text: "GECE FENERİ", acceptTerms: true } }, at);
    const b = (await proposeB(AT)).body as { nameId: string; status: string };
    expect(b.status).toBe("pending");
    expect((await rpc.modDecide(ADMIN, { nameId: a.nameId, decision: "approve", reason: "ok" }, AT + H)).status).toBe(200);
    for (const u of ["C", "D", "E"]) expect((await rpc.act(u, key(), { type: "report", target: "name", speciesId: S1 }, AT + 2 * H)).status).toBe(200);
    const statusOf = (id: string) => runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ status: string }>("SELECT status FROM species_name WHERE id = ?", id).one().status);
    expect(await statusOf(a.nameId)).toBe("hidden");
    expect(await rpc.modDecide(ADMIN, { nameId: b.nameId, decision: "approve", reason: "ok" }, AT + 3 * H)).toEqual({ status: 409, body: { error: "NAME_TAKEN" } });
    expect(await statusOf(b.nameId)).toBe("pending");
    expect((await rpc.modDecide(ADMIN, { nameId: b.nameId, decision: "reject", reason: "unsuitable" }, AT + 3 * H)).status).toBe(200);
    expect(await proposeB(AT + 4 * H)).toEqual({ status: 409, body: { error: "NAME_TAKEN" } });
    expect(await rpc.modDecide(ADMIN, { nameId: a.nameId, decision: "approve", reason: "ok" }, AT + 5 * H)).toEqual({ status: 200, body: { ok: true } });
    expect(await statusOf(a.nameId)).toBe("approved");
  });

  it("the unique index covers approved and hidden names", async () => {
    const { stub } = await camp();
    const err = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const ins = (id: string, status: string) =>
        s.storage.sql.exec("INSERT INTO species_name (id, species_id, kind, text, normalized, status, created_at) VALUES (?, 's', 'free', 'x', 'x', ?, 1)", id, status);
      ins("h", "hidden");
      try {
        ins("a", "approved");
        return null;
      } catch (e) {
        return String(e);
      }
    });
    expect(err).toMatch(/UNIQUE/);
  });

  it("repeating a decision is a no-op: same result, log count unchanged", async () => {
    const { stub, rpc } = await camp();
    const n = (await propose(rpc, "Gece Feneri")).body as { nameId: string };
    const d = { nameId: n.nameId, decision: "approve", reason: "ok" };
    const first = await rpc.modDecide(ADMIN, d, AT + H);
    expect(await rpc.modDecide(ADMIN, d, AT + 2 * H)).toEqual(first);
    expect(await logRows(stub)).toHaveLength(1);
    const rej = { nameId: n.nameId, decision: "reject", reason: "sexual" };
    expect((await rpc.modDecide(ADMIN, rej, AT + 3 * H)).status).toBe(200);
    expect((await rpc.modDecide(ADMIN, rej, AT + 4 * H)).status).toBe(200);
    expect(await logRows(stub)).toHaveLength(2);
    expect(await rpc.modDecide(ADMIN, { ...d }, AT + 5 * H)).toEqual({ status: 409, body: { error: "NAME_DECIDED" } });
    expect((await rpc.modDecide(ADMIN, { speciesId: S1, decision: "dismiss", reason: "ok" }, AT + 5 * H)).status).toBe(200);
    expect(await logRows(stub)).toHaveLength(2);
  });

  it("bad bodies and unknown targets", async () => {
    const { rpc } = await camp();
    for (const b of [
      {},
      { nameId: "x", decision: "approve", reason: "nope" },
      { nameId: "x", decision: "dismiss", reason: "ok" },
      { speciesId: S1, decision: "approve", reason: "ok" },
      { nameId: "x", speciesId: S1, decision: "reject", reason: "ok" },
      { nameId: "x", decision: "approve", reason: "ok", extra: 1 },
      // Reason pairing: approve and dismiss say "ok"; a rejection names what was wrong.
      { nameId: "x", decision: "approve", reason: "profanity" },
      { nameId: "x", decision: "reject", reason: "ok" },
      { speciesId: S1, decision: "dismiss", reason: "brand" },
    ]) expect(await rpc.modDecide(ADMIN, b, AT), JSON.stringify(b)).toEqual({ status: 400, body: { error: "INVALID_REQUEST" } });
    expect(await rpc.modDecide(ADMIN, { nameId: "nope", decision: "approve", reason: "ok" }, AT)).toEqual({ status: 404, body: { error: "UNKNOWN_NAME" } });
    expect(await rpc.modDecide(ADMIN, { speciesId: "nope", decision: "dismiss", reason: "ok" }, AT)).toEqual({ status: 404, body: { error: "UNKNOWN_SPECIES" } });
  });
});
