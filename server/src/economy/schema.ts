// Economy Durable Object schema (SQLite). Amounts are INTEGER minor units.
// Data model: docs/design/01-juri-karari.md § Data model.
export const SCHEMA_VERSION = 1;

export const SCHEMA_V1: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS asset (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL CHECK (kind IN ('currency','material','gear','survey','ai_credit')),
     scale INTEGER NOT NULL CHECK (scale > 0),
     transferable INTEGER NOT NULL DEFAULT 1 CHECK (transferable IN (0,1)),
     decay_bp_per_day INTEGER NOT NULL DEFAULT 0 CHECK (decay_bp_per_day >= 0),
     decay_grace_days INTEGER NOT NULL DEFAULT 0 CHECK (decay_grace_days >= 0)
   )`,
  `CREATE TABLE IF NOT EXISTS account (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     owner_type TEXT NOT NULL CHECK (owner_type IN ('player','system')),
     owner_id TEXT NOT NULL,
     asset_id TEXT NOT NULL REFERENCES asset(id),
     kind TEXT NOT NULL CHECK (kind IN ('player','escrow','faucet','sink','fee','house','patron','rounding')),
     UNIQUE (owner_type, owner_id, asset_id, kind)
   )`,
  `CREATE TABLE IF NOT EXISTS balance (
     account_id INTEGER PRIMARY KEY REFERENCES account(id),
     amount INTEGER NOT NULL DEFAULT 0,
     is_system INTEGER NOT NULL CHECK (is_system IN (0,1)),
     CHECK (is_system = 1 OR amount >= 0)
   )`,
  `CREATE TABLE IF NOT EXISTS journal (
     seq INTEGER PRIMARY KEY AUTOINCREMENT,
     id TEXT NOT NULL UNIQUE,
     kind TEXT NOT NULL,
     idem_key TEXT NOT NULL UNIQUE,
     req_hash TEXT NOT NULL,
     actor TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     meta TEXT NOT NULL DEFAULT '{}',
     prev_hash TEXT NOT NULL,
     hash TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS posting (
     journal_id TEXT NOT NULL REFERENCES journal(id),
     account_id INTEGER NOT NULL REFERENCES account(id),
     amount INTEGER NOT NULL CHECK (amount <> 0)
   )`,
  `CREATE INDEX IF NOT EXISTS posting_journal ON posting(journal_id)`,
  `CREATE INDEX IF NOT EXISTS posting_account ON posting(account_id)`,
  `CREATE TABLE IF NOT EXISTS audit_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     at INTEGER NOT NULL,
     actor TEXT NOT NULL,
     action TEXT NOT NULL,
     target TEXT,
     reason TEXT,
     meta TEXT
   )`,
];
