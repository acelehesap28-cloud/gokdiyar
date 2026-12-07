// Double-entry ledger core for the single-writer Economy Durable Object.
// Every mutation runs inside storage.transactionSync with no await, so a
// transfer is all-or-nothing and serialised with every other transfer.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { z } from "zod";
import { SCHEMA_V1, SCHEMA_VERSION } from "./schema";

export const GENESIS_HASH = "0".repeat(64);
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;

export type Posting = { accountId: number; assetId: string; amount: number };
export type TransferRequest = {
  idemKey: string;
  kind: string;
  actor: string;
  postings: Posting[];
  meta?: Record<string, unknown>;
};
export type TransferResult = { journalId: string; applied: boolean };
export type AccountKind = "player" | "escrow" | "faucet" | "sink" | "fee" | "house" | "patron" | "rounding";
export type OwnerType = "player" | "system";
export type AssetDef = { id: string; kind: "currency" | "material" | "gear" | "survey" | "ai_credit"; scale: number; transferable?: boolean };

export type LedgerErrorCode =
  | "INVALID_REQUEST"
  | "UNBALANCED"
  | "INSUFFICIENT_FUNDS"
  | "UNKNOWN_ACCOUNT"
  | "UNKNOWN_ASSET"
  | "ASSET_MISMATCH"
  | "IDEMPOTENCY_CONFLICT"
  | "AMOUNT_OVERFLOW"
  | "NON_TRANSFERABLE";

export class LedgerError extends Error {
  constructor(public readonly code: LedgerErrorCode, message?: string) {
    super(message ?? code);
    this.name = "LedgerError";
  }
}

const ASSET_KINDS: ReadonlySet<string> = new Set(["currency", "material", "gear", "survey", "ai_credit"]);
const PLAYER_KINDS: ReadonlySet<AccountKind> = new Set(["player", "escrow"]);
const SYSTEM_KINDS: ReadonlySet<AccountKind> = new Set(["faucet", "sink", "fee", "house", "patron", "rounding"]);

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

const PostingSchema = z
  .object({
    accountId: z.number().int().positive(),
    assetId: z.string().min(1).max(64),
    amount: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= MAX_AMOUNT, "amount must be a non-zero safe integer"),
  })
  .strict();

const TransferSchema = z
  .object({
    idemKey: z.string().min(8).max(128).regex(/^[\x21-\x7e]+$/, "printable ASCII only"),
    kind: z.string().min(1).max(64),
    actor: z.string().min(1).max(128),
    postings: z.array(PostingSchema).min(2).max(64),
    meta: z
      .record(
        z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/).refine((k) => !FORBIDDEN_KEYS.has(k), "forbidden key"),
        z.union([z.string().max(256), z.number().finite(), z.boolean(), z.null()]),
      )
      .refine((m) => Object.keys(m).length <= 32, "too many meta keys")
      .optional(),
  })
  .strict();

/** Deterministic JSON: object keys sorted recursively. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return "[" + v.map(canonicalJson).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(o[k])).join(",") + "}";
}

const hex = (s: string) => bytesToHex(sha256(utf8ToBytes(s)));

const sortPostings = (ps: readonly Posting[]) =>
  [...ps]
    .map((p) => ({ accountId: p.accountId, assetId: p.assetId, amount: p.amount }))
    .sort((a, b) => a.accountId - b.accountId || a.amount - b.amount || (a.assetId < b.assetId ? -1 : a.assetId > b.assetId ? 1 : 0));

export type JournalRecord = {
  seq: number;
  id: string;
  kind: string;
  idemKey: string;
  actor: string;
  createdAt: number;
  meta: string; // canonical JSON as stored
  postings: Posting[];
};

/** hash = SHA-256(prevHash || "|" || canonical JSON of journal + postings). */
export function journalHash(prevHash: string, r: JournalRecord): string {
  return hex(
    prevHash +
      "|" +
      canonicalJson({
        seq: r.seq,
        id: r.id,
        kind: r.kind,
        idemKey: r.idemKey,
        actor: r.actor,
        createdAt: r.createdAt,
        meta: r.meta,
        postings: sortPostings(r.postings),
      }),
  );
}

type AccountRow = { id: number; asset_id: string; kind: AccountKind; owner_type: OwnerType; owner_id: string; amount: number; is_system: number; transferable: number };

export class Ledger {
  private readonly sql: SqlStorage;

  constructor(private readonly storage: DurableObjectStorage) {
    this.sql = storage.sql;
  }

  migrate(): void {
    this.storage.transactionSync(() => {
      for (const stmt of SCHEMA_V1) this.sql.exec(stmt);
      this.sql.exec("INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('version', ?)", String(SCHEMA_VERSION));
    });
  }

  defineAsset(a: AssetDef): void {
    if (!/^[a-z0-9_]{1,64}$/.test(a.id) || !Number.isSafeInteger(a.scale) || a.scale <= 0 || !ASSET_KINDS.has(a.kind)) {
      throw new LedgerError("INVALID_REQUEST");
    }
    const transferable = a.transferable === false ? 0 : 1;
    const existing = this.sql
      .exec<{ kind: string; scale: number; transferable: number }>("SELECT kind, scale, transferable FROM asset WHERE id = ?", a.id)
      .toArray();
    if (existing.length) {
      const e = existing[0]!;
      if (e.kind !== a.kind || Number(e.scale) !== a.scale || Number(e.transferable) !== transferable) throw new LedgerError("INVALID_REQUEST");
      return;
    }
    this.sql.exec(
      "INSERT OR IGNORE INTO asset (id, kind, scale, transferable) VALUES (?, ?, ?, ?)",
      a.id,
      a.kind,
      a.scale,
      transferable,
    );
  }

  openAccount(ownerType: OwnerType, ownerId: string, assetId: string, kind: AccountKind): number {
    return this.storage.transactionSync(() => this.accountFor(ownerType, ownerId, assetId, kind));
  }

  /** Get-or-create an account inside the caller's transaction. */
  accountFor(ownerType: OwnerType, ownerId: string, assetId: string, kind: AccountKind): number {
    const allowed = ownerType === "player" ? PLAYER_KINDS : SYSTEM_KINDS;
    if (!allowed.has(kind) || ownerId.length < 1 || ownerId.length > 128) throw new LedgerError("INVALID_REQUEST");
    {
      if (this.sql.exec("SELECT 1 FROM asset WHERE id = ?", assetId).toArray().length === 0) throw new LedgerError("UNKNOWN_ASSET");
      this.sql.exec(
        "INSERT OR IGNORE INTO account (owner_type, owner_id, asset_id, kind) VALUES (?, ?, ?, ?)",
        ownerType,
        ownerId,
        assetId,
        kind,
      );
      const id = Number(
        this.sql
          .exec<{ id: number }>("SELECT id FROM account WHERE owner_type = ? AND owner_id = ? AND asset_id = ? AND kind = ?", ownerType, ownerId, assetId, kind)
          .one().id,
      );
      this.sql.exec("INSERT OR IGNORE INTO balance (account_id, amount, is_system) VALUES (?, 0, ?)", id, ownerType === "system" ? 1 : 0);
      return id;
    }
  }

  balance(accountId: number): number {
    const rows = this.sql.exec<{ amount: number }>("SELECT amount FROM balance WHERE account_id = ?", accountId).toArray();
    if (rows.length === 0) throw new LedgerError("UNKNOWN_ACCOUNT");
    return Number(rows[0]!.amount);
  }

  balancesOf(ownerId: string): { assetId: string; kind: AccountKind; amount: number }[] {
    return this.sql
      .exec<{ asset_id: string; kind: AccountKind; amount: number }>(
        `SELECT a.asset_id, a.kind, b.amount FROM account a JOIN balance b ON b.account_id = a.id
         WHERE a.owner_type = 'player' AND a.owner_id = ? ORDER BY a.asset_id, a.kind`,
        ownerId,
      )
      .toArray()
      .map((r) => ({ assetId: r.asset_id, kind: r.kind, amount: Number(r.amount) }));
  }

  chainHead(): string {
    const rows = this.sql.exec<{ hash: string }>("SELECT hash FROM journal ORDER BY seq DESC LIMIT 1").toArray();
    return rows.length ? rows[0]!.hash : GENESIS_HASH;
  }

  /** Validates and applies a transfer in its own transaction. */
  transfer(input: TransferRequest): TransferResult {
    return this.storage.transactionSync(() => this.applyTransfer(input));
  }

  /**
   * Same checks and effects as transfer(), but runs inside the caller's
   * transactionSync so game state and the journal commit or roll back together.
   */
  applyTransfer(input: TransferRequest): TransferResult {
    const rawMeta = (input as { meta?: unknown } | null)?.meta;
    if (rawMeta !== null && typeof rawMeta === "object" && Object.prototype.hasOwnProperty.call(rawMeta, "__proto__")) {
      throw new LedgerError("INVALID_REQUEST");
    }
    let parsed;
    try {
      parsed = TransferSchema.safeParse(input);
    } catch {
      throw new LedgerError("INVALID_REQUEST");
    }
    if (!parsed.success) throw new LedgerError("INVALID_REQUEST");
    const req = parsed.data;
    const meta = canonicalJson(req.meta ?? {});
    const reqHash = hex(canonicalJson({ kind: req.kind, actor: req.actor, meta, postings: sortPostings(req.postings) }));

    {
      const dup = this.sql.exec<{ id: string; req_hash: string }>("SELECT id, req_hash FROM journal WHERE idem_key = ?", req.idemKey).toArray();
      if (dup.length) {
        if (dup[0]!.req_hash !== reqHash) throw new LedgerError("IDEMPOTENCY_CONFLICT");
        return { journalId: dup[0]!.id, applied: false };
      }

      // Resolve accounts and check every posting's asset.
      const accounts = new Map<number, AccountRow>();
      for (const p of req.postings) {
        if (!accounts.has(p.accountId)) {
          const rows = this.sql
            .exec<AccountRow>(
              "SELECT a.id, a.asset_id, a.kind, a.owner_type, a.owner_id, b.amount, b.is_system, s.transferable FROM account a JOIN balance b ON b.account_id = a.id JOIN asset s ON s.id = a.asset_id WHERE a.id = ?",
              p.accountId,
            )
            .toArray();
          if (rows.length === 0) throw new LedgerError("UNKNOWN_ACCOUNT");
          accounts.set(p.accountId, rows[0]!);
        }
        if (accounts.get(p.accountId)!.asset_id !== p.assetId) throw new LedgerError("ASSET_MISMATCH");
      }

      // Double entry: postings sum to zero per asset.
      // Exact arithmetic: float sums of near-2^53 amounts can hide an imbalance.
      const perAsset = new Map<string, bigint>();
      for (const p of req.postings) perAsset.set(p.assetId, (perAsset.get(p.assetId) ?? 0n) + BigInt(p.amount));
      for (const sum of perAsset.values()) if (sum !== 0n) throw new LedgerError("UNBALANCED");

      // Non-transferable assets may only flow between one player and the system.
      const playerOwners = new Map<string, Set<string>>();
      for (const p of req.postings) {
        const a = accounts.get(p.accountId)!;
        if (Number(a.transferable) === 1 || a.owner_type !== "player") continue;
        const set = playerOwners.get(p.assetId) ?? new Set<string>();
        set.add(a.owner_id);
        playerOwners.set(p.assetId, set);
      }
      for (const owners of playerOwners.values()) if (owners.size > 1) throw new LedgerError("NON_TRANSFERABLE");

      // Net effect per account; player-owned balances may never go negative.
      const net = new Map<number, bigint>();
      for (const p of req.postings) net.set(p.accountId, (net.get(p.accountId) ?? 0n) + BigInt(p.amount));
      const next = new Map<number, number>();
      for (const [id, delta] of net) {
        const a = accounts.get(id)!;
        const exact = BigInt(Number(a.amount)) + delta;
        if (exact > BigInt(MAX_AMOUNT) || exact < -BigInt(MAX_AMOUNT)) throw new LedgerError("AMOUNT_OVERFLOW");
        if (Number(a.is_system) !== 1 && exact < 0n) throw new LedgerError("INSUFFICIENT_FUNDS");
        next.set(id, Number(exact));
      }

      // Append to the hash-chained journal, then apply.
      const seq = Number(this.sql.exec<{ s: number }>("SELECT COALESCE(MAX(seq), 0) + 1 AS s FROM journal").one().s);
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      const prevHash = this.chainHead();
      const hash = journalHash(prevHash, { seq, id, kind: req.kind, idemKey: req.idemKey, actor: req.actor, createdAt, meta, postings: req.postings });
      this.sql.exec(
        "INSERT INTO journal (seq, id, kind, idem_key, req_hash, actor, created_at, meta, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        seq,
        id,
        req.kind,
        req.idemKey,
        reqHash,
        req.actor,
        createdAt,
        meta,
        prevHash,
        hash,
      );
      for (const p of req.postings) this.sql.exec("INSERT INTO posting (journal_id, account_id, amount) VALUES (?, ?, ?)", id, p.accountId, p.amount);
      for (const [accId, value] of next) this.sql.exec("UPDATE balance SET amount = ? WHERE account_id = ?", value, accId);
      return { journalId: id, applied: true };
    }
  }
}
