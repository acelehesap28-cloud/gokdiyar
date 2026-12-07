// Players appear in the (immutable, hash-chained) ledger only under a random
// pseudonym. Deleting the pseudonym row on account deletion leaves the ledger
// with nothing that links back to the person (crypto-shredding).
export const PSEUDONYM_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS pseudonym (uid TEXT PRIMARY KEY, pid TEXT NOT NULL UNIQUE)`,
];

const randomHex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The player's pseudonym, or null if they never acted. */
export function pidOf(sql: SqlStorage, uid: string): string | null {
  return sql.exec<{ pid: string }>("SELECT pid FROM pseudonym WHERE uid = ?", uid).toArray()[0]?.pid ?? null;
}

/** The player's pseudonym, created on first use (128 random bits, 32 hex chars). */
export function pidFor(sql: SqlStorage, uid: string): string {
  const have = pidOf(sql, uid);
  if (have) return have;
  const pid = randomHex(16);
  sql.exec("INSERT INTO pseudonym (uid, pid) VALUES (?, ?)", uid, pid);
  return pid;
}

/** Code the player can type on the web deletion page (64 bits of the pseudonym). */
export const accountCode = (pid: string) => pid.slice(0, 16);

export function uidByCode(sql: SqlStorage, code: string): string | null {
  if (!/^[0-9a-f]{16}$/.test(code)) return null;
  return sql.exec<{ uid: string }>("SELECT uid FROM pseudonym WHERE substr(pid, 1, 16) = ?", code).toArray()[0]?.uid ?? null;
}
