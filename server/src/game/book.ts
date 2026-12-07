// The game's view of the ledger: fixed assets and system accounts, and
// postings built only from server-side decisions (never from client input).
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { LedgerError, type Ledger, type Posting, type TransferResult } from "../economy/ledger";
import { GAME, MATERIAL_IDS, type MaterialId, type PatronId } from "./config";

export type AssetId = MaterialId | "fog_flask" | "sky_sterling" | "academy_euro";
export type Grant = { asset: AssetId; amount: number };
export type FaucetSource = "harvest" | "draw" | "craft";
export type SinkId = "craft" | "tarnish" | "deleted";

/** Fixed-length key part for a uid (raw uids may be 128 chars; idempotency keys max 128). */
export const uidKey = (uid: string): string => bytesToHex(sha256(utf8ToBytes(uid))).slice(0, 32);

const PATRON_ASSET: Record<PatronId, AssetId> = { sterling: "sky_sterling", academy: "academy_euro" };

export class Book {
  constructor(readonly ledger: Ledger) {}

  /** Defines every asset (idempotent). Accounts are created lazily. */
  bootstrap(): void {
    for (const m of MATERIAL_IDS) this.ledger.defineAsset({ id: m, kind: "material", scale: 1000 });
    this.ledger.defineAsset({ id: "fog_flask", kind: "gear", scale: 1 });
    for (const p of Object.values(GAME.patrons)) this.ledger.defineAsset({ id: p.currency, kind: "currency", scale: 100 });
  }

  /** Faucet → player for every non-zero grant, as ONE journal. Null when nothing is left to post. */
  mint(uid: string, grants: readonly Grant[], source: FaucetSource, idemKey: string, kind: string, meta?: Record<string, string | number | boolean | null>): TransferResult | null {
    const postings: Posting[] = [];
    for (const [asset, amount] of merge(grants)) {
      postings.push({ accountId: this.ledger.accountFor("system", source, asset, "faucet"), assetId: asset, amount: -amount });
      postings.push({ accountId: this.ledger.accountFor("player", uid, asset, "player"), assetId: asset, amount });
    }
    return postings.length ? this.ledger.applyTransfer({ idemKey, kind, actor: uid, postings, ...(meta ? { meta } : {}) }) : null;
  }

  /** Player → sink for every non-zero grant, as ONE journal. Null when nothing is left to post. */
  burn(uid: string, grants: readonly Grant[], sink: SinkId, idemKey: string, kind: string, meta?: Record<string, string | number | boolean | null>): TransferResult | null {
    const postings: Posting[] = [];
    for (const [asset, amount] of merge(grants)) {
      postings.push({ accountId: this.ledger.accountFor("player", uid, asset, "player"), assetId: asset, amount: -amount });
      postings.push({ accountId: this.ledger.accountFor("system", `sink_${sink}`, asset, "sink"), assetId: asset, amount });
    }
    return postings.length ? this.ledger.applyTransfer({ idemKey, kind, actor: uid, postings, ...(meta ? { meta } : {}) }) : null;
  }

  /** Patron → player in the patron's currency. */
  pay(uid: string, patron: PatronId, amountMinor: number, idemKey: string, meta?: Record<string, string | number | boolean | null>): TransferResult {
    const asset = PATRON_ASSET[patron];
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new LedgerError("INVALID_REQUEST");
    return this.ledger.applyTransfer({
      idemKey, kind: "patron_sale", actor: uid, ...(meta ? { meta } : {}),
      postings: [
        { accountId: this.ledger.accountFor("system", `patron_${patron}`, asset, "patron"), assetId: asset, amount: -amountMinor },
        { accountId: this.ledger.accountFor("player", uid, asset, "player"), assetId: asset, amount: amountMinor },
      ],
    });
  }

  /** Player balance of an asset; 0 when the player never held it. */
  balance(uid: string, asset: AssetId): number {
    const b = this.ledger.balancesOf(uid).find((x) => x.assetId === asset && x.kind === "player");
    return b ? b.amount : 0;
  }
}

/** Sums grants per asset, drops zeros, rejects negative or non-integer amounts. */
function merge(grants: readonly Grant[]): Map<AssetId, number> {
  const m = new Map<AssetId, number>();
  for (const g of grants) {
    if (!Number.isSafeInteger(g.amount) || g.amount < 0) throw new LedgerError("INVALID_REQUEST");
    if (g.amount > 0) m.set(g.asset, (m.get(g.asset) ?? 0) + g.amount);
  }
  return m;
}
