// Surveys: data a player can sell once, to one patron (spec 04 §2.4). Discovery creates them (Phase 1D).
import type { SurveyCategory } from "./config";

export const SURVEY_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS survey (
     id TEXT PRIMARY KEY, uid TEXT NOT NULL, category TEXT NOT NULL, created_at INTEGER NOT NULL,
     sold_to TEXT, sold_at INTEGER, price_minor INTEGER)`,
  `CREATE INDEX IF NOT EXISTS survey_uid ON survey (uid, sold_to)`,
  `CREATE INDEX IF NOT EXISTS survey_sold ON survey (sold_to, sold_at)`,
];

/** Internal only: gives a player an unsold survey. Returns its id. */
export function grantSurvey(sql: SqlStorage, uid: string, category: SurveyCategory, now: number): string {
  const id = crypto.randomUUID();
  sql.exec("INSERT INTO survey (id, uid, category, created_at) VALUES (?, ?, ?, ?)", id, uid, category, now);
  return id;
}

export const unsoldSurveys = (sql: SqlStorage, uid: string) =>
  sql
    .exec<{ id: string; category: SurveyCategory }>("SELECT id, category FROM survey WHERE uid = ? AND sold_to IS NULL ORDER BY created_at, id", uid)
    .toArray()
    .map((r) => ({ id: r.id, category: r.category }));
