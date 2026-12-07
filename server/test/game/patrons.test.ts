import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { activePlayers7d, dailyBudget, quote } from "../../src/game/patrons";
import { grantSurvey } from "../../src/game/surveys";
import { utcDay } from "../../src/game/game";
import { DAY, H, T0, freshEconomy, key } from "./helpers";

type Stub = DurableObjectStub<EconomyDO>;
const inDO = <T>(stub: Stub, fn: (sql: SqlStorage) => T) => runInDurableObject(stub, (_i: EconomyDO, s) => fn(s.storage.sql));

/** n long-standing players who acted on 2 distinct days this week. */
const seedActive = (sql: SqlStorage, n: number, now: number, prefix = "a") => {
  for (let i = 0; i < n; i++) {
    const uid = `${prefix}${i}`;
    sql.exec("INSERT INTO player (uid, created_at, city, city_set_at, last_claim_hour) VALUES (?, ?, 'ist', ?, 0)", uid, now - 30 * DAY, now - 30 * DAY);
    sql.exec("INSERT INTO activity (uid, day) VALUES (?, ?), (?, ?)", uid, utcDay(now), uid, utcDay(now - DAY));
  }
};
const seedSales = (sql: SqlStorage, patron: string, n: number, now: number) => {
  for (let i = 0; i < n; i++) {
    sql.exec("INSERT INTO survey (id, uid, category, created_at, sold_to, sold_at, price_minor) VALUES (?, 'old', 'species', ?, ?, ?, 100)", crypto.randomUUID(), now - 3 * DAY, patron, now - 3 * DAY);
  }
};

describe("patrons", () => {
  it("academy pays +30 % for botanical", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => grantSurvey(sql, "s", "botanical", T0));
    const expected = await inDO(stub, (sql) => ({ bot: quote(sql, "academy", "botanical", T0), sp: quote(sql, "academy", "species", T0) }));
    expect(expected.bot).toBe(Math.floor(1400 * 1.5 * 1.3));
    expect(expected.sp).toBe(Math.floor(1400 * 1.5));
    const r = await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "academy" }, T0);
    expect(r).toEqual({ status: 200, body: { priceMinor: expected.bot, currency: "academy_euro" } });
  });

  it("flooded patron quotes floor(0.6·base)", async () => {
    const { stub } = await freshEconomy();
    const q = await inDO(stub, (sql) => {
      seedSales(sql, "academy", 600, T0); // target = 10 × launch floor 20 = 200; 600 sold → (1/3)^0.5 < 0.6
      return quote(sql, "academy", "species", T0);
    });
    expect(q).toBe(Math.floor(0.6 * 1400));
  });

  it("a survey sells once", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => grantSurvey(sql, "s", "map", T0));
    expect((await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "sterling" }, T0)).status).toBe(200);
    expect(await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "academy" }, T0)).toEqual({ status: 409, body: { error: "SURVEY_ALREADY_SOLD" } });
  });

  it("someone else's survey → SURVEY_NOT_FOUND", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => grantSurvey(sql, "owner", "map", T0));
    expect(await rpc.act("thief", key(), { type: "sell_survey", surveyId: id, patron: "sterling" }, T0)).toEqual({ status: 404, body: { error: "SURVEY_NOT_FOUND" } });
  });

  it("16th sale in a day → DAILY_SALE_CAP", async () => {
    const { stub, rpc } = await freshEconomy();
    const ids = await inDO(stub, (sql) => {
      seedActive(sql, 20, T0);
      return Array.from({ length: 16 }, () => grantSurvey(sql, "s", "species", T0));
    });
    for (let i = 0; i < 15; i++) expect((await rpc.act("s", key(), { type: "sell_survey", surveyId: ids[i]!, patron: "sterling" }, T0)).status).toBe(200);
    expect(await rpc.act("s", key(), { type: "sell_survey", surveyId: ids[15]!, patron: "sterling" }, T0)).toEqual({ status: 409, body: { error: "DAILY_SALE_CAP" } });
  });

  it("budget never overspent", async () => {
    const { stub, rpc } = await freshEconomy();
    const sellers = ["s1", "s2", "s3"];
    const ids = await inDO(stub, (sql) => sellers.flatMap((u) => Array.from({ length: 15 }, () => [u, grantSurvey(sql, u, "species", T0)] as const)));
    const results = [];
    for (const [u, id] of ids) results.push(await rpc.act(u, key(), { type: "sell_survey", surveyId: id, patron: "sterling" }, T0));
    const paid = results.filter((r) => r.status === 200).reduce((s, r) => s + (r.body as { priceMinor: number }).priceMinor, 0);
    const budget = await inDO(stub, (sql) => dailyBudget(sql, "sterling", T0));
    expect(budget).toBe(Math.floor((1200 * 1.5 * 10 * 20) / 7)); // launch floor: 20 active players
    expect(paid).toBeLessThanOrEqual(budget);
    expect(results.at(-1)).toEqual({ status: 409, body: { error: "PATRON_BUDGET_EXHAUSTED" } });
  });

  it("100 sync-only accounts change neither quote nor budget", async () => {
    const { stub, rpc } = await freshEconomy();
    const before = await inDO(stub, (sql) => {
      seedActive(sql, 25, T0); // above the launch floor, so the count is visible
      return { q: quote(sql, "sterling", "species", T0), b: dailyBudget(sql, "sterling", T0), n: activePlayers7d(sql, T0) };
    });
    for (let i = 0; i < 100; i++) {
      await rpc.act(`bot${i}`, key(), { type: "set_city", city: "ist" }, T0 - 20 * DAY);
      await rpc.sync(`bot${i}`, T0 - DAY);
      await rpc.sync(`bot${i}`, T0);
    }
    // A new hour: the cache is recomputed, bots included in the scan.
    const after = await inDO(stub, (sql) => ({ q: quote(sql, "sterling", "species", T0 + H), b: dailyBudget(sql, "sterling", T0 + H), n: activePlayers7d(sql, T0 + H) }));
    expect(after).toEqual(before);
    expect(before.n).toBe(25);
  });
});
