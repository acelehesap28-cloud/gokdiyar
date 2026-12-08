// Surveys: data a player can sell once, to one patron (spec 04 §2.4). Discovery creates them (Phase 1D).
import type { SurveyCategory } from "./config";

export const SURVEY_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS survey (
     id TEXT PRIMARY KEY, uid TEXT NOT NULL, category TEXT NOT NULL, created_at INTEGER NOT NULL,
     sold_to TEXT, sold_at INTEGER, price_minor INTEGER)`,
  `CREATE INDEX IF NOT EXISTS survey_uid ON survey (uid, sold_to)`,
  `CREATE INDEX IF NOT EXISTS survey_sold ON survey (sold_to, sold_at)`,
];

/** 1D columns on the 1A table (added by the guarded migration in the Game constructor). */
export const SURVEY_COLUMNS: readonly (readonly [column: string, ddl: string])[] = [
  ["species_id", "species_id TEXT"],
  ["premium_bp", "premium_bp INTEGER NOT NULL DEFAULT 0"],
];

/** Internal only: gives a player an unsold survey. Returns its id. */
export function grantSurvey(sql: SqlStorage, uid: string, category: SurveyCategory, now: number, speciesId: string | null = null, premiumBp = 0): string {
  const id = crypto.randomUUID();
  sql.exec("INSERT INTO survey (id, uid, category, created_at, species_id, premium_bp) VALUES (?, ?, ?, ?, ?, ?)", id, uid, category, now, speciesId, premiumBp);
  return id;
}

export const unsoldSurveys = (sql: SqlStorage, uid: string) =>
  sql
    .exec<{ id: string; category: SurveyCategory; species_id: string | null; premium_bp: number }>(
      "SELECT id, category, species_id, premium_bp FROM survey WHERE uid = ? AND sold_to IS NULL ORDER BY created_at, id", uid)
    .toArray()
    .map((r) => ({ id: r.id, category: r.category, speciesId: r.species_id, premiumBp: Number(r.premium_bp) }));
