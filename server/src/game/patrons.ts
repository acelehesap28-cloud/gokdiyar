// Patrons buy surveys; prices follow demand, faucets follow real players (spec 04 §2.4, §2.10).
import { GameError } from "./actions";
import { GAME, SURVEY_CATEGORIES, type PatronId, type SurveyCategory } from "./config";
import type { Ctx } from "./game";
import { DAY_MS } from "./player";

const utcDayStr = (t: number) => new Date(t).toISOString().slice(0, 10);
const startOfUtcDay = (t: number) => Math.floor(t / DAY_MS) * DAY_MS;

/**
 * Players who count for demand: accounts older than 7 days with economic
 * activity on ≥ 2 distinct UTC days in the trailing 7. Sync alone never counts. Min 1.
 */
/**
 * Players who count for demand, cached per UTC hour (sync quotes 8 prices; the
 * scan runs once an hour, not per request). Never below the launch floor, so a
 * young world is not starved of patron budget.
 */
export function activePlayers7d(sql: SqlStorage, now: number): number {
  const hour = Math.floor(now / 3_600_000) * 3_600_000;
  const hit = sql.exec<{ active: number }>("SELECT active FROM demand_cache WHERE hour = ?", hour).toArray()[0];
  if (hit) return Number(hit.active);
  const active = Math.max(GAME.demand.minActivePlayers, countActivePlayers7d(sql, now));
  sql.exec("DELETE FROM demand_cache WHERE hour < ?", hour - 24 * 3_600_000);
  sql.exec("DELETE FROM activity WHERE day < ?", utcDayStr(now - 7 * DAY_MS)); // only the trailing week is ever read
  sql.exec("INSERT OR REPLACE INTO demand_cache (hour, active) VALUES (?, ?)", hour, active);
  return active;
}

/** Uncached count (see countsAsActive). */
export function countActivePlayers7d(sql: SqlStorage, now: number): number {
  const rows = sql
    .exec<{ uid: string; created_at: number; day: string }>(
      "SELECT p.uid, p.created_at, a.day FROM player p JOIN activity a ON a.uid = p.uid WHERE a.day >= ? AND a.day <= ?",
      utcDayStr(now - 6 * DAY_MS), utcDayStr(now),
    )
    .toArray();
  const byUid = new Map<string, { createdAt: number; days: string[] }>();
  for (const r of rows) {
    const e = byUid.get(r.uid) ?? { createdAt: Number(r.created_at), days: [] };
    e.days.push(r.day);
    byUid.set(r.uid, e);
  }
  let n = 0;
  for (const e of byUid.values()) if (countsAsActive(e.createdAt, e.days, now)) n++;
  return n;
}

/** Pure rule behind activePlayers7d (shared with the economy simulation). */
export function countsAsActive(createdAt: number, activityDays: readonly string[], now: number): boolean {
  const d = GAME.demand;
  if (createdAt > now - d.activeMinAgeDays * DAY_MS) return false;
  const from = utcDayStr(now - 6 * DAY_MS), to = utcDayStr(now);
  return new Set(activityDays.filter((x) => x >= from && x <= to)).size >= d.activeMinDays;
}

export const demandTarget = (sql: SqlStorage, now: number) => GAME.demand.targetPerActivePlayerWeek * activePlayers7d(sql, now);

export function demandFactor(target: number, actual: number): number {
  const d = GAME.demand;
  return Math.min(d.max, Math.max(d.min, Math.pow(target / Math.max(actual, 1), d.exponent)));
}

/** Price in minor units for a survey: base × demand × specialty premium, rounded down. */
export function priceFor(baseMinor: number, target: number, actual: number, specialty: boolean): number {
  return Math.floor(baseMinor * demandFactor(target, actual) * (specialty ? 1 + GAME.specialtyPremium : 1));
}

const salesLast7d = (sql: SqlStorage, patron: PatronId, now: number) =>
  Number(sql.exec<{ n: number }>("SELECT COUNT(*) n FROM survey WHERE sold_to = ? AND sold_at > ?", patron, now - 7 * DAY_MS).one().n);

export function quote(sql: SqlStorage, patron: PatronId, category: SurveyCategory, now: number): number {
  const p = GAME.patrons[patron];
  return priceFor(p.baseMinor, demandTarget(sql, now), salesLast7d(sql, patron, now), p.specialty.includes(category));
}

export function dailyBudget(sql: SqlStorage, patron: PatronId, now: number): number {
  return Math.floor((GAME.patrons[patron].baseMinor * GAME.demand.dailyBudgetFactor * demandTarget(sql, now)) / 7);
}

const spentToday = (sql: SqlStorage, patron: PatronId, now: number) =>
  Number(sql.exec<{ n: number }>("SELECT COALESCE(SUM(price_minor), 0) n FROM survey WHERE sold_to = ? AND sold_at >= ?", patron, startOfUtcDay(now)).one().n);

export const salesToday = (sql: SqlStorage, uid: string, now: number) =>
  Number(sql.exec<{ n: number }>("SELECT COUNT(*) n FROM survey WHERE uid = ? AND sold_to IS NOT NULL AND sold_at >= ?", uid, startOfUtcDay(now)).one().n);

export function sellSurvey(ctx: Ctx, surveyId: string, patron: PatronId): { priceMinor: number; currency: string } {
  const s = ctx.sql
    .exec<{ category: SurveyCategory; sold_to: string | null; species_id: string | null; premium_bp: number }>(
      "SELECT category, sold_to, species_id, premium_bp FROM survey WHERE id = ? AND uid = ?", surveyId, ctx.uid)
    .toArray()[0];
  if (!s) throw new GameError("SURVEY_NOT_FOUND", 404);
  if (s.sold_to !== null) throw new GameError("SURVEY_ALREADY_SOLD", 409);
  if (salesToday(ctx.sql, ctx.uid, ctx.now) >= GAME.limits.dailyPatronSales) throw new GameError("DAILY_SALE_CAP", 409);
  // A discovery survey carries its first-finder premium (D7), applied after the quote.
  const price = Math.floor((quote(ctx.sql, patron, s.category, ctx.now) * (10000 + Number(s.premium_bp))) / 10000);
  if (spentToday(ctx.sql, patron, ctx.now) + price > dailyBudget(ctx.sql, patron, ctx.now)) throw new GameError("PATRON_BUDGET_EXHAUSTED", 409);
  ctx.book.pay(ctx.pid, patron, price, `sale:${surveyId}`, { patron, category: s.category, speciesId: s.species_id });
  ctx.sql.exec("UPDATE survey SET sold_to = ?, sold_at = ?, price_minor = ? WHERE id = ?", patron, ctx.now, price, surveyId);
  return { priceMinor: price, currency: GAME.patrons[patron].currency };
}

export function patronsView(sql: SqlStorage, uid: string, now: number) {
  const left = Math.max(0, GAME.limits.dailyPatronSales - salesToday(sql, uid, now));
  return (Object.keys(GAME.patrons) as PatronId[]).map((id) => ({
    id,
    currency: GAME.patrons[id].currency,
    quotes: Object.fromEntries(SURVEY_CATEGORIES.map((c) => [c, quote(sql, id, c, now)])) as Record<SurveyCategory, number>,
    salesLeftToday: left,
  }));
}
