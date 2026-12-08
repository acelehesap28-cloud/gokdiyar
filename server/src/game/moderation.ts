// Founder moderation (plan 1D Task 7, D9): the queue and reasoned decisions.
// Player names are data only: shown to the founder, never sent to a model.
import { z } from "zod";
import type { Env } from "../env";
import { GameError } from "./actions";
import { approvedNameTaken } from "./naming";
import { CATALOG } from "./species";

export const MOD_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS moderation_log (
     id TEXT PRIMARY KEY, name_id TEXT, species_id TEXT, decision TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL)`,
];

/** True only for a uid listed in ADMIN_UIDS (comma-separated). Empty or missing: nobody. */
export function isModerator(env: Pick<Env, "ADMIN_UIDS">, uid: string): boolean {
  if (!uid) return false;
  return (env.ADMIN_UIDS ?? "").split(",").map((s) => s.trim()).filter(Boolean).includes(uid);
}

export const MOD_REASONS = ["ok", "profanity", "real_person", "brand", "politics_religion", "sexual", "drugs_gambling", "impersonation", "unsuitable"] as const;
export type ModReason = (typeof MOD_REASONS)[number];

const Id = z.string().min(1).max(64);
const REJECT_REASONS = MOD_REASONS.filter((r): r is Exclude<ModReason, "ok"> => r !== "ok") as [Exclude<ModReason, "ok">, ...Exclude<ModReason, "ok">[]];
/** Approve and dismiss say "ok"; a rejection names what was wrong (never "ok"). */
export const ModDecisionSchema = z.union([
  z.strictObject({ nameId: Id, decision: z.literal("approve"), reason: z.literal("ok") }),
  z.strictObject({ nameId: Id, decision: z.literal("reject"), reason: z.enum(REJECT_REASONS) }),
  z.strictObject({ speciesId: Id, decision: z.literal("dismiss"), reason: z.literal("ok") }),
]);
export type ModDecision = z.infer<typeof ModDecisionSchema>;

export type ModQueue = {
  names: { nameId: string; speciesId: string; kind: "guided" | "free"; text: string; status: string; reports: number; createdAt: number }[];
  plates: { speciesId: string; reports: number }[];
};

const LIMIT = 50;

/** Pending or hidden names, approved names with unreviewed reports, reported plates. Oldest first. */
export function modQueue(sql: SqlStorage, _now: number): ModQueue {
  const names = sql
    .exec<{ id: string; species_id: string; kind: "guided" | "free"; text: string; status: string; created_at: number; reports: number }>(
      `SELECT n.id, n.species_id, n.kind, n.text, n.status, n.created_at,
              (SELECT COUNT(*) FROM report r WHERE r.target_type = 'name' AND r.target_id = n.id AND r.reviewed = 0) AS reports
         FROM species_name n
        WHERE n.status IN ('pending','hidden')
           OR (n.status = 'approved' AND EXISTS (SELECT 1 FROM report r WHERE r.target_type = 'name' AND r.target_id = n.id AND r.reviewed = 0))
        ORDER BY n.created_at, n.id LIMIT ?`,
      LIMIT,
    )
    .toArray()
    .map((r) => ({ nameId: r.id, speciesId: r.species_id, kind: r.kind, text: r.text, status: r.status, reports: Number(r.reports), createdAt: Number(r.created_at) }));
  const plates = sql
    .exec<{ target_id: string; n: number }>(
      "SELECT target_id, COUNT(*) AS n FROM report WHERE target_type = 'plate' AND reviewed = 0 GROUP BY target_id ORDER BY MIN(at), target_id LIMIT ?",
      LIMIT,
    )
    .toArray()
    .map((r) => ({ speciesId: r.target_id, reports: Number(r.n) }));
  return { names, plates };
}

const unreviewed = (sql: SqlStorage, type: "name" | "plate", id: string): number =>
  Number(sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM report WHERE target_type = ? AND target_id = ? AND reviewed = 0", type, id).one().n);

const markReviewed = (sql: SqlStorage, type: "name" | "plate", id: string) =>
  sql.exec("UPDATE report SET reviewed = 1 WHERE target_type = ? AND target_id = ? AND reviewed = 0", type, id);

const log = (sql: SqlStorage, now: number, nameId: string | null, speciesId: string, decision: string, reason: ModReason) =>
  sql.exec("INSERT INTO moderation_log (id, name_id, species_id, decision, reason, at) VALUES (?, ?, ?, ?, ?, ?)", crypto.randomUUID(), nameId, speciesId, decision, reason, now);

/**
 * One founder decision; writes one moderation_log row (the statement of reasons).
 * Repeating a decision that changes nothing is a no-op with the same result.
 * A rejected name keeps its claim link (claim.name_id), so the proposer sees
 * "rejected_mine" and the Task 6 rule allows exactly one more proposal.
 */
export function modDecide(sql: SqlStorage, now: number, d: ModDecision): { ok: true } {
  if ("speciesId" in d) {
    if (!CATALOG.some((s) => s.id === d.speciesId)) throw new GameError("UNKNOWN_SPECIES", 404);
    if (unreviewed(sql, "plate", d.speciesId) === 0) return { ok: true };
    markReviewed(sql, "plate", d.speciesId);
    log(sql, now, null, d.speciesId, d.decision, d.reason);
    return { ok: true };
  }
  const n = sql.exec<{ species_id: string; status: string; normalized: string }>("SELECT species_id, status, normalized FROM species_name WHERE id = ?", d.nameId).toArray()[0];
  if (!n) throw new GameError("UNKNOWN_NAME", 404);
  const open = unreviewed(sql, "name", d.nameId);
  if (d.decision === "approve") {
    if (n.status === "rejected") throw new GameError("NAME_DECIDED", 409);
    if (n.status === "approved" && open === 0) return { ok: true };
    // Pending names are not unique among themselves: the first one approved wins the text (a hidden name keeps it).
    if (n.status !== "approved" && approvedNameTaken(sql, n.normalized, d.nameId)) throw new GameError("NAME_TAKEN", 409);
    // The report window runs from the first approval; approving over reports confirms the name.
    const confirm = n.status === "hidden" || open > 0 ? 1 : 0;
    sql.exec(
      "UPDATE species_name SET status = 'approved', reason = ?, decided_at = ?, approved_at = COALESCE(approved_at, ?), confirmed = MAX(confirmed, ?) WHERE id = ?",
      d.reason, now, now, confirm, d.nameId,
    );
  } else {
    if (n.status === "rejected") return { ok: true };
    sql.exec("UPDATE species_name SET status = 'rejected', reason = ?, decided_at = ? WHERE id = ?", d.reason, now, d.nameId);
  }
  markReviewed(sql, "name", d.nameId);
  log(sql, now, d.nameId, n.species_id, d.decision, d.reason);
  return { ok: true };
}
