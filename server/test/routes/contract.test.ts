import { runInDurableObject } from "cloudflare:test";
import { Validator, type Schema } from "@cfworker/json-schema";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import spec from "../../openapi.yaml?raw";
import appEstablished from "../../../apps/gokdiyar/test/fixtures/sync_established.json?raw";
import appNew from "../../../apps/gokdiyar/test/fixtures/sync_new.json?raw";
import type { EconomyDO } from "../../src/economy/economy-do";
import { grantSurvey } from "../../src/game/surveys";
import { DAY, H, T0, freshEconomy, key } from "../game/helpers";

const doc = parse(spec) as { components: { schemas: Record<string, Schema> } };
/** Validates `value` against components.schemas[name] (refs resolved inside the document). */
function check(name: string, value: unknown) {
  const v = new Validator({ $ref: `#/components/schemas/${name}`, components: doc.components } as Schema, "2020-12", false);
  const r = v.validate(value);
  expect(r.errors, `${name}: ${JSON.stringify(r.errors.slice(0, 3))}`).toEqual([]);
}

describe("responses match openapi.yaml", () => {
  it("every action, every error, and sync for new and established players", async () => {
    const { stub, rpc, feeds } = await freshEconomy();
    check("SyncResponse", await rpc.sync("k", T0 - 24 * H));
    check("ActSetCity", (await rpc.act("k", key(), { type: "set_city", city: "ist" }, T0 - 23 * H)).body);
    feeds.set("ist", T0 - 23 * H, [...Array(14).fill("fog"), ...Array(9).fill("rain")]);
    check("SyncResponse", await rpc.sync("k", T0));
    check("ActClaimJars", (await rpc.act("k", key(), { type: "claim_jars" }, T0)).body);
    check("ActClaimDraw", (await rpc.act("k", key(), { type: "claim_draw" }, T0)).body);
    const start = await rpc.act("k", key(), { type: "craft_start", recipe: "fog_flask" }, T0);
    check("ActCraftStart", start.body);
    const craftId = (start.body as { craftId: string }).craftId;
    check("ActCraftCollect", (await rpc.act("k", key(), { type: "craft_collect", craftId }, T0 + H)).body);
    check("ActFlaskStore", (await rpc.act("k", key(), { type: "flask_store" }, T0 + H)).body);
    const sid = await runInDurableObject(stub, (_i: EconomyDO, s) => grantSurvey(s.storage.sql, "k", "map", T0));
    check("ActSellSurvey", (await rpc.act("k", key(), { type: "sell_survey", surveyId: sid, patron: "sterling" }, T0 + H)).body);
    check("SyncResponse", await rpc.sync("k", T0 + 2 * H));

    const errors = [
      await rpc.act("k", key(), { type: "nope" }, T0),
      await rpc.act("k", key(), { type: "set_city", city: "brg" }, T0 + DAY),
      await rpc.act("x", key(), { type: "claim_jars" }, T0),
      await rpc.act("k", key(), { type: "claim_draw" }, T0 + H),
      await rpc.act("k", key(), { type: "craft_collect", craftId }, T0 + 2 * H),
      await rpc.act("k", key(), { type: "flask_store" }, T0 + 2 * H),
      await rpc.act("k", key(), { type: "sell_survey", surveyId: sid, patron: "academy" }, T0 + 2 * H),
    ];
    const codes = errors.map((e) => (e.body as { error: string }).error);
    expect(codes).toEqual(["INVALID_REQUEST", "RELOCATION_COOLDOWN", "CITY_NOT_SET", "DRAW_ALREADY_CLAIMED", "UNKNOWN_CRAFT", "NO_FLASK", "SURVEY_ALREADY_SOLD"]);
    for (const e of errors) check("Error", e.body);
    const documented = (doc.components.schemas.ErrorCode as { enum: string[] }).enum;
    for (const c of codes) expect(documented).toContain(c);
  });

  it("the app's test fixtures match SyncResponse", () => {
    check("SyncResponse", JSON.parse(appEstablished));
    check("SyncResponse", JSON.parse(appNew));
  });
});
