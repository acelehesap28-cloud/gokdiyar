import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { quote } from "../../src/game/patrons";
import { grantSurvey, unsoldSurveys } from "../../src/game/surveys";
import { DAY, T0, freshEconomy, key } from "./helpers";

type Stub = DurableObjectStub<EconomyDO>;
const inDO = <T>(stub: Stub, fn: (sql: SqlStorage) => T) => runInDurableObject(stub, (_i: EconomyDO, s) => fn(s.storage.sql));

/**
 * Neutral demand: with the launch floor (20 active) the weekly target is 200 sales,
 * so 200 sales in the trailing week make the demand factor exactly 1.
 */
const neutral = (sql: SqlStorage, patron: string) => {
  for (let i = 0; i < 200; i++) {
    sql.exec("INSERT INTO survey (id, uid, category, created_at, sold_to, sold_at, price_minor) VALUES (?, 'old', 'species', ?, ?, ?, 100)", crypto.randomUUID(), T0 - 3 * DAY, patron, T0 - 3 * DAY);
  }
};

describe("selling a discovery survey with its premium", () => {
  it("botanical, premium 5000, to the academy: floor(1400·1.3·1.5)", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => {
      neutral(sql, "academy");
      return grantSurvey(sql, "s", "botanical", T0, "fog-veil-drifter", 5000);
    });
    expect(await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "academy" }, T0)).toEqual({
      status: 200,
      body: { priceMinor: Math.floor(1400 * 1.3 * 1.5), currency: "academy_euro" },
    });
    const meta = await inDO(stub, (sql) => sql.exec<{ meta: string }>("SELECT meta FROM journal WHERE idem_key = ?", `sale:${id}`).toArray().map((r) => JSON.parse(r.meta)));
    expect(meta[0]).toMatchObject({ patron: "academy", category: "botanical", speciesId: "fog-veil-drifter" });
  });

  it("the same survey to sterling: floor(1200·1.5)", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => {
      neutral(sql, "sterling");
      return grantSurvey(sql, "s", "botanical", T0, "fog-veil-drifter", 5000);
    });
    const r = await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "sterling" }, T0);
    expect(r).toEqual({ status: 200, body: { priceMinor: 1800, currency: "sky_sterling" } });
  });

  it("premium 0 pays today's quote exactly", async () => {
    const { stub, rpc } = await freshEconomy();
    const { id, q } = await inDO(stub, (sql) => ({ id: grantSurvey(sql, "s", "botanical", T0, "fog-veil-drifter", 0), q: quote(sql, "academy", "botanical", T0) }));
    expect(await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "academy" }, T0)).toEqual({ status: 200, body: { priceMinor: q, currency: "academy_euro" } });
  });

  it("a premium survey sells once", async () => {
    const { stub, rpc } = await freshEconomy();
    const id = await inDO(stub, (sql) => grantSurvey(sql, "s", "species", T0, "fog-choir-bell", 2500));
    expect((await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "sterling" }, T0)).status).toBe(200);
    expect(await rpc.act("s", key(), { type: "sell_survey", surveyId: id, patron: "academy" }, T0)).toEqual({ status: 409, body: { error: "SURVEY_ALREADY_SOLD" } });
  });

  it("unsoldSurveys carries speciesId and premiumBp", async () => {
    const { stub } = await freshEconomy();
    const list = await inDO(stub, (sql) => {
      const a = grantSurvey(sql, "s", "map", T0);
      const b = grantSurvey(sql, "s", "species", T0 + 1, "fog-choir-bell", 1666);
      return { a, b, list: unsoldSurveys(sql, "s") };
    });
    expect(list.list).toEqual([
      { id: list.a, category: "map", speciesId: null, premiumBp: 0 },
      { id: list.b, category: "species", speciesId: "fog-choir-bell", premiumBp: 1666 },
    ]);
  });
});
