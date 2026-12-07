import { env, runInDurableObject } from "cloudflare:test";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { GENESIS_HASH, Ledger, LedgerError, journalHash, type Posting } from "../../src/economy/ledger";

const RUNS = 200;
const ASSETS = ["sis_gumusu", "gok_sterlini"] as const;
const PLAYERS = ["p1", "p2", "p3"] as const;

type World = {
  ledger: Ledger;
  faucet: Record<string, number>;
  sink: Record<string, number>;
  player: Record<string, Record<string, number>>; // player -> asset -> accountId
  all: number[];
  playerAccounts: number[];
};

const TABLES = ["posting", "journal", "balance", "account", "asset", "audit_log", "schema_meta"];

/** Wipe the ledger tables and build a fresh world in the given storage. */
function freshWorld(storage: DurableObjectStorage): World {
    for (const t of TABLES) storage.sql.exec(`DROP TABLE IF EXISTS ${t}`);
    const ledger = new Ledger(storage);
    ledger.migrate();
    const w: World = { ledger, faucet: {}, sink: {}, player: {}, all: [], playerAccounts: [] };
    for (const a of ASSETS) {
      ledger.defineAsset({ id: a, kind: a === "sis_gumusu" ? "material" : "currency", scale: 1000 });
      w.faucet[a] = ledger.openAccount("system", "faucet", a, "faucet");
      w.sink[a] = ledger.openAccount("system", "sink", a, "sink");
      w.all.push(w.faucet[a]!, w.sink[a]!);
    }
    for (const p of PLAYERS) {
      w.player[p] = {};
      for (const a of ASSETS) {
        const id = ledger.openAccount("player", p, a, "player");
        w.player[p]![a] = id;
        w.all.push(id);
        w.playerAccounts.push(id);
      }
    }
    return w;
}

/** Run a whole fast-check property inside one Durable Object (fast), resetting state per run. */
async function inObject(body: (storage: DurableObjectStorage) => void): Promise<void> {
  const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
  await runInDurableObject(stub, (_instance: EconomyDO, state) => body(state.storage));
}

const sumByAsset = (w: World) => {
  const out: Record<string, number> = {};
  for (const a of ASSETS) {
    let s = w.ledger.balance(w.faucet[a]!) + w.ledger.balance(w.sink[a]!);
    for (const p of PLAYERS) s += w.ledger.balance(w.player[p]![a]!);
    out[a] = s;
  }
  return out;
};

const journalCount = (storage: DurableObjectStorage) =>
  Number(storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM journal").one().n);

// A random move: from one account to another of the same asset (players, faucet or sink).
const moveArb = fc.record({
  asset: fc.constantFrom(...ASSETS),
  from: fc.constantFrom("faucet", "sink", ...PLAYERS),
  to: fc.constantFrom("faucet", "sink", ...PLAYERS),
  amount: fc.integer({ min: 1, max: 5_000 }),
});
type Move = { asset: string; from: string; to: string; amount: number };

const acct = (w: World, who: string, asset: string) =>
  who === "faucet" ? w.faucet[asset]! : who === "sink" ? w.sink[asset]! : w.player[who]![asset]!;

function toPostings(w: World, m: Move): Posting[] {
  return [
    { accountId: acct(w, m.from, m.asset), assetId: m.asset, amount: -m.amount },
    { accountId: acct(w, m.to, m.asset), assetId: m.asset, amount: m.amount },
  ];
}

let seq = 0;
const key = () => `k-${Date.now()}-${seq++}-${Math.random().toString(36).slice(2)}`;

function tryTransfer(w: World, postings: Posting[], idemKey = key()) {
  try {
    return w.ledger.transfer({ idemKey, kind: "test", actor: "prop", postings });
  } catch (e) {
    if (e instanceof LedgerError) return e;
    throw e;
  }
}

describe("Ledger properties", () => {
  it("conserves value per asset", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(fc.array(moveArb, { minLength: 1, maxLength: 25 }), (moves) =>
        {
            const w = freshWorld(storage);
          const before = sumByAsset(w);
          for (const m of moves) tryTransfer(w, toPostings(w, m));
          expect(sumByAsset(w)).toEqual(before);
        }),
      { numRuns: RUNS },
      ),
    );
  });

  it("never negative player balance", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(fc.array(moveArb, { minLength: 1, maxLength: 25 }), (moves) =>
        {
            const w = freshWorld(storage);
          for (const m of moves) {
            tryTransfer(w, toPostings(w, m));
            for (const id of w.playerAccounts) expect(w.ledger.balance(id)).toBeGreaterThanOrEqual(0);
          }
        }),
      { numRuns: RUNS },
      ),
    );
  });

  it("rejects overdraft atomically", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 1, max: 10_000 }),
        fc.integer({ min: 1, max: 10_000 }),
        (seedA, seedB, extra) =>
          {
            const w = freshWorld(storage);
            const a = ASSETS[0];
            // fund p1 and p2
            tryTransfer(w, [
              { accountId: w.faucet[a]!, assetId: a, amount: -(seedA + seedB) },
              { accountId: w.player.p1![a]!, assetId: a, amount: seedA },
              { accountId: w.player.p2![a]!, assetId: a, amount: seedB },
            ]);
            const ids = [w.player.p1![a]!, w.player.p2![a]!, w.sink[a]!];
            const before = ids.map((id) => w.ledger.balance(id));
            const jBefore = journalCount(storage);
            // posting 1 fine (p1 pays seedA), posting 2 overdraws p2 by `extra`
            const err = tryTransfer(w, [
              { accountId: w.player.p1![a]!, assetId: a, amount: -seedA },
              { accountId: w.player.p2![a]!, assetId: a, amount: -(seedB + extra) },
              { accountId: w.sink[a]!, assetId: a, amount: seedA + seedB + extra },
            ]);
            expect(err).toBeInstanceOf(LedgerError);
            expect((err as LedgerError).code).toBe("INSUFFICIENT_FUNDS");
            expect(ids.map((id) => w.ledger.balance(id))).toEqual(before);
            expect(journalCount(storage)).toBe(jBefore);
          }),
      { numRuns: RUNS },
      ),
    );
  });

  it("rejects unbalanced postings", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(
        fc
          .tuple(fc.integer({ min: 1, max: 10_000 }), fc.integer({ min: -10_000, max: 10_000 }))
          .filter(([amount, delta]) => delta !== 0 && amount + delta !== 0), // zero postings are INVALID_REQUEST, covered below
        ([amount, delta]) =>
          {
            const w = freshWorld(storage);
            const a = ASSETS[1];
            const jBefore = journalCount(storage);
            const err = tryTransfer(w, [
              { accountId: w.faucet[a]!, assetId: a, amount: -amount },
              { accountId: w.player.p3![a]!, assetId: a, amount: amount + delta },
            ]);
            expect(err).toBeInstanceOf(LedgerError);
            expect((err as LedgerError).code).toBe("UNBALANCED");
            expect(journalCount(storage)).toBe(jBefore);
          }),
      { numRuns: RUNS },
      ),
    );
  });

  it("rejects zero-amount postings as invalid", async () => {
    await inObject((storage) => {
      const w = freshWorld(storage);
      const a = ASSETS[1];
      const err = tryTransfer(w, [
        { accountId: w.faucet[a]!, assetId: a, amount: 0 },
        { accountId: w.player.p3![a]!, assetId: a, amount: 0 },
      ]);
      expect((err as LedgerError).code).toBe("INVALID_REQUEST");
    });
  });

  it("idempotent", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), (amount) =>
        {
            const w = freshWorld(storage);
          const a = ASSETS[0];
          const postings: Posting[] = [
            { accountId: w.faucet[a]!, assetId: a, amount: -amount },
            { accountId: w.player.p1![a]!, assetId: a, amount },
          ];
          const k = key();
          const first = tryTransfer(w, postings, k);
          expect(first).not.toBeInstanceOf(LedgerError);
          const bal = w.ledger.balance(w.player.p1![a]!);
          const second = tryTransfer(w, postings, k);
          expect(second).toEqual({ journalId: (first as { journalId: string }).journalId, applied: false });
          expect(w.ledger.balance(w.player.p1![a]!)).toBe(bal);
          expect(journalCount(storage)).toBe(1);
        }),
      { numRuns: RUNS },
      ),
    );
  });

  it("hash chain", async () => {
    await inObject((storage) =>
      fc.assert(
      fc.property(fc.array(moveArb, { minLength: 1, maxLength: 15 }), (moves) =>
        {
            const w = freshWorld(storage);
          let head = w.ledger.chainHead();
          expect(head).toBe(GENESIS_HASH);
          for (const m of moves) {
            const r = tryTransfer(w, toPostings(w, m));
            if (r instanceof LedgerError) {
              expect(w.ledger.chainHead()).toBe(head);
            } else {
              expect(w.ledger.chainHead()).not.toBe(head);
              head = w.ledger.chainHead();
            }
          }
          // Recompute the whole chain from stored rows.
          let prev = GENESIS_HASH;
          const journals = storage.sql
            .exec<{ seq: number; id: string; kind: string; idem_key: string; actor: string; created_at: number; meta: string; prev_hash: string; hash: string }>(
              "SELECT seq, id, kind, idem_key, actor, created_at, meta, prev_hash, hash FROM journal ORDER BY seq",
            )
            .toArray();
          for (const j of journals) {
            const postings = storage.sql
              .exec<{ account_id: number; asset_id: string; amount: number }>(
                "SELECT p.account_id, a.asset_id, p.amount FROM posting p JOIN account a ON a.id = p.account_id WHERE p.journal_id = ?",
                j.id,
              )
              .toArray()
              .map((p) => ({ accountId: Number(p.account_id), assetId: p.asset_id, amount: Number(p.amount) }));
            expect(j.prev_hash).toBe(prev);
            const h = journalHash(prev, {
              seq: Number(j.seq), id: j.id, kind: j.kind, idemKey: j.idem_key, actor: j.actor,
              createdAt: Number(j.created_at), meta: j.meta, postings,
            });
            expect(j.hash).toBe(h);
            prev = h;
          }
          expect(w.ledger.chainHead()).toBe(prev);
        }),
      { numRuns: RUNS },
      ),
    );
  });
});
