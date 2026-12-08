// Naming and reports (plan 1D Task 6, D6). Player names are data only: never sent to a model.
import { isBlocked } from "../names/blocklist";
import { fallbackName, guidedName } from "../names/guided";
import { foldForMatch, validateFree } from "../names/normalize";
import { GameError } from "./actions";
import { GAME, type GameConfig } from "./config";
import type { Ctx } from "./game";
import { APPROVED, type SpeciesDef } from "./species";

export const NAMING_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS species_name (
     id TEXT PRIMARY KEY, species_id TEXT NOT NULL, proposer_pid TEXT,
     kind TEXT NOT NULL CHECK (kind IN ('guided','free')), text TEXT NOT NULL, normalized TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','hidden')), reason TEXT, terms TEXT,
     created_at INTEGER NOT NULL, decided_at INTEGER, approved_at INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS name_norm_live ON species_name (normalized) WHERE status IN ('pending','approved','hidden')`,
  `CREATE INDEX IF NOT EXISTS name_species ON species_name (species_id, status)`,
  `CREATE TABLE IF NOT EXISTS report (
     target_type TEXT NOT NULL CHECK (target_type IN ('name','plate')), target_id TEXT NOT NULL, reporter_pid TEXT NOT NULL,
     at INTEGER NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (target_type, target_id, reporter_pid))`,
];

export const NAMES_TERMS = "names-v1";
const HOUR = 3_600_000;

export type NameProposal = { guided: { epithet: number } } | { free: { text: string; acceptTerms: true } };
export type NameStatus = "pending" | "approved" | "rejected" | "hidden";
type NameRow = { id: string; species_id: string; proposer_pid: string | null; text: string; status: NameStatus; approved_at: number | null };
export type ClaimRow ={ first_pid: string | null; name_id: string | null; proposals: number };

const nameById = (sql: SqlStorage, id: string): NameRow | undefined =>
  sql.exec<NameRow>("SELECT id, species_id, proposer_pid, text, status, approved_at FROM species_name WHERE id = ?", id).toArray()[0];

const claimOf = (sql: SqlStorage, speciesId: string): ClaimRow | undefined =>
  sql.exec<ClaimRow>("SELECT first_pid, name_id, proposals FROM species_claim WHERE species_id = ?", speciesId).toArray()[0];

/** The lock rule: no live name, and at most one more proposal after a rejection. */
export function proposalOpen(sql: SqlStorage, claim: ClaimRow): boolean {
  const proposals = Number(claim.proposals);
  const last = claim.name_id ? nameById(sql, claim.name_id) : undefined;
  return !((last && last.status !== "rejected") || proposals >= 2 || (proposals === 1 && last?.status !== "rejected"));
}

/** Atlas: may `pid` propose a name for species `speciesId` now? */
export function canName(sql: SqlStorage, speciesId: string, pid: string | null, naming: GameConfig["naming"] = GAME.naming): boolean {
  const claim = claimOf(sql, speciesId);
  return naming.enabled && pid !== null && claim !== undefined && claim.first_pid === pid && proposalOpen(sql, claim);
}

export function proposeName(
  ctx: Ctx,
  speciesId: string,
  p: NameProposal,
  approved: readonly SpeciesDef[] = APPROVED,
  naming: GameConfig["naming"] = GAME.naming,
): { nameId: string; status: "approved" | "pending"; display: string } {
  if (!naming.enabled) throw new GameError("NAMING_PAUSED", 409);
  const s = approved.find((x) => x.id === speciesId);
  if (!s) throw new GameError("UNKNOWN_SPECIES", 404);
  const claim = claimOf(ctx.sql, s.id);
  if (!claim || claim.first_pid !== ctx.pid) throw new GameError("NOT_FIRST_DISCOVERER", 409);
  if (!proposalOpen(ctx.sql, claim)) throw new GameError("NAME_LOCKED", 409);

  let display: string;
  let normalized: string;
  if ("free" in p) {
    if (p.free.acceptTerms !== true) throw new GameError("TERMS_REQUIRED", 409);
    // A disguised word (digits, lookalike letters) is refused as blocked, not merely as invalid.
    if (isBlocked(foldForMatch(p.free.text), p.free.text)) throw new GameError("NAME_BLOCKED", 409);
    const v = validateFree(p.free.text);
    if (!v.ok) throw new GameError("NAME_INVALID", 409);
    ({ display, normalized } = v);
  } else {
    display = guidedName(s, p.guided.epithet);
    normalized = foldForMatch(display);
  }
  if (isBlocked(normalized, display)) throw new GameError("NAME_BLOCKED", 409);
  if (ctx.sql.exec("SELECT 1 FROM species_name WHERE normalized = ? AND status IN ('pending','approved','hidden')", normalized).toArray().length) {
    throw new GameError("NAME_TAKEN", 409);
  }

  const nameId = crypto.randomUUID();
  const guided = "guided" in p;
  const status = guided ? "approved" : "pending";
  ctx.sql.exec(
    "INSERT INTO species_name (id, species_id, proposer_pid, kind, text, normalized, status, terms, created_at, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    nameId, s.id, ctx.pid, guided ? "guided" : "free", display, normalized, status, guided ? null : NAMES_TERMS, ctx.now, guided ? ctx.now : null,
  );
  ctx.sql.exec("UPDATE species_claim SET name_id = ?, proposals = proposals + 1 WHERE species_id = ?", nameId, s.id);
  return { nameId, status, display };
}

export function reportTarget(
  ctx: Ctx,
  target: "name" | "plate",
  id: string,
  approved: readonly SpeciesDef[] = APPROVED,
  naming: GameConfig["naming"] = GAME.naming,
): { ok: true } {
  let name: NameRow | undefined;
  if (target === "name") {
    name = nameById(ctx.sql, id);
    if (!name || (name.status !== "approved" && name.status !== "pending")) throw new GameError("UNKNOWN_NAME", 404);
    if (name.proposer_pid === ctx.pid) throw new GameError("CANNOT_REPORT_OWN", 409);
  } else if (!approved.some((s) => s.id === id)) {
    throw new GameError("UNKNOWN_SPECIES", 404);
  }
  const added = ctx.sql
    .exec("INSERT INTO report (target_type, target_id, reporter_pid, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING target_id", target, id, ctx.pid, ctx.now)
    .toArray().length;
  if (!added) throw new GameError("ALREADY_REPORTED", 409);

  if (name) {
    const inWindow = name.status === "pending" || (name.approved_at !== null && ctx.now - Number(name.approved_at) <= naming.reportWindowH * HOUR);
    const n = Number(ctx.sql.exec<{ n: number }>("SELECT COUNT(DISTINCT reporter_pid) AS n FROM report WHERE target_type = 'name' AND target_id = ? AND reviewed = 0", id).one().n);
    if (inWindow && n >= naming.hideAtReports) ctx.sql.exec("UPDATE species_name SET status = 'hidden' WHERE id = ?", id);
  }
  return { ok: true };
}

export type DisplayState = "fallback" | "approved" | "pending_mine" | "rejected_mine";

/** The name a viewer sees for species `s`: approved names for all, unapproved ones only for their proposer. */
export function displayName(sql: SqlStorage, s: SpeciesDef, viewerPid: string | null): { name: string; state: DisplayState } {
  const claim = claimOf(sql, s.id);
  const n = claim?.name_id ? nameById(sql, claim.name_id) : undefined;
  const mine = n !== undefined && viewerPid !== null && n.proposer_pid === viewerPid;
  if (n?.status === "approved") return { name: n.text, state: "approved" };
  if (n && mine && (n.status === "pending" || n.status === "hidden")) return { name: n.text, state: "pending_mine" };
  if (n && mine && n.status === "rejected") return { name: fallbackName(s), state: "rejected_mine" };
  return { name: fallbackName(s), state: "fallback" };
}
