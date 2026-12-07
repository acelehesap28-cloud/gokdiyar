// Fog Silver lots: tarnish after 7 days unless stored in a Fog Flask (spec 04 §2.1).
// Invariant: Σ fog_lot.amount for a player == their ledger fog_silver balance.
import { LedgerError } from "../economy/ledger";
import { uidKey, type Book } from "./book";
import { GAME } from "./config";
import { DAY_MS } from "./player";

export type Lot = { id: number; acquired_at: number; amount: number; protected_until: number; decayed_through: number };

const readLots = (sql: SqlStorage, uid: string): Lot[] =>
  sql
    .exec<Lot>("SELECT id, acquired_at, amount, protected_until, decayed_through FROM fog_lot WHERE uid = ? AND amount > 0 ORDER BY acquired_at, id", uid)
    .toArray()
    .map((r) => ({ id: Number(r.id), acquired_at: Number(r.acquired_at), amount: Number(r.amount), protected_until: Number(r.protected_until), decayed_through: Number(r.decayed_through) }));

/** Whole days of tarnish due for a lot at `now`, and when its clock starts. */
export function tarnishDue(l: Lot, now: number): { start: number; days: number } {
  const start = Math.max(l.acquired_at + GAME.tarnish.graceDays * DAY_MS, l.protected_until, l.decayed_through);
  if (now < l.protected_until || now < start) return { start, days: 0 };
  return { start, days: Math.floor((now - start) / DAY_MS) };
}

/** What `amount` milli-units keep after `days` whole days of tarnish (integer, per day). */
export function decay(amount: number, days: number): number {
  let amt = amount;
  for (let d = 0; d < days && amt > 0; d++) amt = Math.floor((amt * GAME.tarnish.keepBasisPoints) / 10000);
  return amt;
}

/** Applies all due tarnish (integer, per whole day) and burns it in one journal. Returns milli burned. */
export function applyTarnish(sql: SqlStorage, book: Book, uid: string, now: number, owner: string = uid): number {
  let burned = 0;
  for (const l of readLots(sql, uid)) {
    const { start, days } = tarnishDue(l, now);
    if (days < 1) continue;
    const amt = decay(l.amount, days);
    burned += l.amount - amt;
    sql.exec("UPDATE fog_lot SET amount = ?, decayed_through = ? WHERE id = ?", amt, start + days * DAY_MS, l.id);
  }
  if (burned > 0) book.burn(owner, [{ asset: "fog_silver", amount: burned }], "tarnish", `tarnish:${uidKey(owner)}:${crypto.randomUUID()}`, "tarnish");
  sql.exec("DELETE FROM fog_lot WHERE uid = ? AND amount = 0", uid);
  return burned;
}

/** Takes `amount` out of the lots: unprotected oldest first, then protected oldest. */
export function spendFog(sql: SqlStorage, uid: string, amount: number, now: number): void {
  const lots = readLots(sql, uid).sort((a, b) => Number(a.protected_until > now) - Number(b.protected_until > now) || a.acquired_at - b.acquired_at || a.id - b.id);
  let left = amount;
  for (const l of lots) {
    if (left <= 0) break;
    const take = Math.min(left, l.amount);
    sql.exec("UPDATE fog_lot SET amount = amount - ? WHERE id = ?", take, l.id);
    left -= take;
  }
  if (left > 0) throw new LedgerError("INSUFFICIENT_FUNDS");
  sql.exec("DELETE FROM fog_lot WHERE uid = ? AND amount = 0", uid);
}

export function unprotectedFog(sql: SqlStorage, uid: string, now: number): number {
  return readLots(sql, uid).filter((l) => l.protected_until <= now).reduce((s, l) => s + l.amount, 0);
}

/** Protects up to `capacity` milli of the oldest unprotected fog until `until` (splits a lot if needed). */
export function protectFog(sql: SqlStorage, uid: string, capacity: number, until: number, now: number): number {
  let left = capacity;
  for (const l of readLots(sql, uid).filter((x) => x.protected_until <= now)) {
    if (left <= 0) break;
    if (l.amount <= left) {
      sql.exec("UPDATE fog_lot SET protected_until = ? WHERE id = ?", until, l.id);
      left -= l.amount;
    } else {
      sql.exec("UPDATE fog_lot SET amount = amount - ? WHERE id = ?", left, l.id);
      sql.exec(
        "INSERT INTO fog_lot (uid, acquired_at, amount, protected_until, decayed_through) VALUES (?, ?, ?, ?, ?)",
        uid, l.acquired_at, left, until, l.decayed_through,
      );
      left = 0;
    }
  }
  return capacity - left;
}

/** Summary for the app. */
export function fogView(sql: SqlStorage, uid: string, now: number) {
  const lots = readLots(sql, uid);
  let next: number | null = null;
  for (const l of lots) {
    if (l.protected_until > now) continue;
    const { start, days } = tarnishDue(l, now);
    const at = start + (days + 1) * DAY_MS;
    next = next === null ? at : Math.min(next, at);
  }
  return {
    protectedMilli: lots.filter((l) => l.protected_until > now).reduce((s, l) => s + l.amount, 0),
    tarnishingMilli: lots.filter((l) => l.protected_until <= now && l.acquired_at + GAME.tarnish.graceDays * DAY_MS <= now).reduce((s, l) => s + l.amount, 0),
    nextTarnishAt: next,
  };
}
