// Game tables in the Economy DO (beside the ledger tables). Idempotent DDL.
export const GAME_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS player (
     uid TEXT PRIMARY KEY, created_at INTEGER NOT NULL, city TEXT NOT NULL, city_set_at INTEGER NOT NULL,
     packing_until INTEGER NOT NULL DEFAULT 0, last_claim_hour INTEGER NOT NULL,
     last_draw_day TEXT, last_draw_tz TEXT, last_seen_day TEXT,
     free_change_used INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS activity (uid TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (uid, day))`,
  `CREATE INDEX IF NOT EXISTS activity_day ON activity (day)`,
  `CREATE TABLE IF NOT EXISTS demand_cache (hour INTEGER PRIMARY KEY, active INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS action_log (
     uid TEXT NOT NULL, key TEXT NOT NULL, req_hash TEXT NOT NULL, status INTEGER NOT NULL, response TEXT NOT NULL,
     created_at INTEGER NOT NULL, PRIMARY KEY (uid, key))`,
];
