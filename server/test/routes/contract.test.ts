import { runInDurableObject } from "cloudflare:test";
import { Validator, type Schema } from "@cfworker/json-schema";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import spec from "../../openapi.yaml?raw";
import appEstablished from "../../../apps/gokdiyar/test/fixtures/sync_established.json?raw";
import appNew from "../../../apps/gokdiyar/test/fixtures/sync_new.json?raw";
import type { EconomyDO } from "../../src/economy/economy-do";
import { CITIES } from "../../src/feeds/cities";
import { grantSurvey } from "../../src/game/surveys";
import { CATALOG } from "../../src/game/species";
import { DAY, H, T0, freshEconomy, key, withCatalog, withNaming } from "../game/helpers";

// Common species: found on a calm day, without any witness.
const COMMONS = CATALOG.filter((s) => s.rarity === "common").map((s) => s.id);
const ONE = COMMONS[0]!;
const TWO = COMMONS[1]!;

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

  it("1D: discovery, naming, reports, moderation and the atlas in sync", async () => {
    const act = async (e: Awaited<ReturnType<typeof freshEconomy>>, uid: string, body: unknown, at = T0) => (await e.rpc.act(uid, key(), body, at)).body;
    // Economy 1: one species; A is first, B second.
    const e1 = await freshEconomy();
    await withCatalog(e1.stub, [ONE]);
    for (const u of ["A", "B", "C"]) await act(e1, u, { type: "set_city", city: "ist" }, T0 - H);
    check("SyncResponse", await e1.rpc.sync("A", T0));
    check("ActDiscover", await act(e1, "A", { type: "discover" }));
    check("ActDiscover", await act(e1, "B", { type: "discover" }));
    check("ActDiscover", await act(e1, "C", { type: "discover" }));
    const guided = await act(e1, "A", { type: "name_species", speciesId: ONE, guided: { epithet: 2 } });
    check("ActNameSpecies", guided);
    check("ActReport", await act(e1, "B", { type: "report", target: "name", speciesId: ONE }));
    check("ActReport", await act(e1, "C", { type: "report", target: "plate", speciesId: ONE }));
    check("SyncResponse", await e1.rpc.sync("A", T0 + H));
    check("SyncResponse", await e1.rpc.sync("B", T0 + H));
    check("SyncResponse", await e1.rpc.sync("uid-admin", T0 + H));

    // Economy 2: two species found on two days by X; free names.
    const e2 = await freshEconomy();
    await withCatalog(e2.stub, [ONE, TWO]);
    await act(e2, "X", { type: "set_city", city: "ist" }, T0 - H);
    const d1 = (await act(e2, "X", { type: "discover" })) as { speciesId: string };
    const d2 = (await act(e2, "X", { type: "discover" }, T0 + DAY)) as { speciesId: string };
    const free = await act(e2, "X", { type: "name_species", speciesId: d1.speciesId, free: { text: "Gece Feneri", acceptTerms: true } }, T0 + DAY);
    check("ActNameSpecies", free);
    const freeId = (free as { nameId: string }).nameId;

    // Moderation routes' bodies.
    check("ModQueue", (await e2.rpc.modQueue("uid-admin", T0 + DAY)).body);
    check("Error", (await e2.rpc.modQueue("uid-x", T0 + DAY)).body);
    check("Ok", (await e2.rpc.modDecide("uid-admin", { nameId: freeId, decision: "reject", reason: "profanity" }, T0 + DAY)).body);

    const e3 = await freshEconomy();
    await withCatalog(e3.stub, []);
    await act(e3, "Z", { type: "set_city", city: "ist" }, T0 - H);
    await withNaming(e3.stub, { enabled: false });

    const errors = [
      await act(e1, "A", { type: "discover" }, T0 + H),
      await act(e3, "Z", { type: "discover" }),
      await act(e3, "Z", { type: "name_species", speciesId: ONE, guided: { epithet: 0 } }),
      await act(e1, "A", { type: "name_species", speciesId: "nope", guided: { epithet: 0 } }),
      await act(e1, "B", { type: "name_species", speciesId: ONE, guided: { epithet: 0 } }),
      await act(e1, "A", { type: "name_species", speciesId: ONE, guided: { epithet: 1 } }),
      await act(e2, "X", { type: "name_species", speciesId: d2.speciesId, free: { text: "ab", acceptTerms: true } }, T0 + DAY),
      await act(e2, "X", { type: "name_species", speciesId: d2.speciesId, free: { text: "Ş1K", acceptTerms: true } }, T0 + DAY),
      await act(e2, "X", { type: "name_species", speciesId: d1.speciesId, free: { text: "Sis Feneri", acceptTerms: true } }, T0 + DAY),
      await act(e2, "X", { type: "report", target: "name", speciesId: d2.speciesId }, T0 + DAY),
      await act(e1, "D", { type: "report", target: "name", speciesId: ONE }),
      await act(e1, "B", { type: "report", target: "name", speciesId: ONE }),
      await act(e1, "A", { type: "report", target: "name", speciesId: ONE }),
      (await e2.rpc.modDecide("uid-admin", { nameId: freeId, decision: "approve", reason: "ok" }, T0 + DAY)).body,
      (await e2.rpc.modDecide("uid-x", { nameId: freeId, decision: "approve", reason: "ok" }, T0 + DAY)).body,
    ];
    // The re-proposal after the rejection is "Sis Feneri"; once approved, the second species cannot reuse it.
    const reproposed = (errors[8] as { nameId: string }).nameId;
    check("Ok", (await e2.rpc.modDecide("uid-admin", { nameId: reproposed, decision: "approve", reason: "ok" }, T0 + DAY)).body);
    const taken = await act(e2, "X", { type: "name_species", speciesId: d2.speciesId, free: { text: "Sis Feneri", acceptTerms: true } }, T0 + DAY);
    errors.splice(9, 0, taken);
    const codes = errors.map((e) => (e as { error: string }).error);
    expect(codes).toEqual([
      "DISCOVERY_DONE_TODAY", "DISCOVERY_UNAVAILABLE", "NAMING_PAUSED", "UNKNOWN_SPECIES", "NOT_FIRST_DISCOVERER", "NAME_LOCKED",
      "NAME_INVALID", "NAME_BLOCKED", undefined, "NAME_TAKEN", "UNKNOWN_NAME", "NOT_FOUND_BY_YOU", "ALREADY_REPORTED", "CANNOT_REPORT_OWN", "NAME_DECIDED", "FORBIDDEN",
    ]);
    const documented = (doc.components.schemas.ErrorCode as { enum: string[] }).enum;
    for (const e of errors) if ((e as { error?: string }).error) check("Error", e);
    // TERMS_REQUIRED is a defence behind zod (acceptTerms must be the literal true), documented but unreachable here.
    for (const c of [...codes.filter(Boolean), "TERMS_REQUIRED"]) expect(documented).toContain(c);
  });

  it("ModDecision pairs reasons with decisions like the server does", () => {
    const v = new Validator({ $ref: "#/components/schemas/ModDecision", components: doc.components } as Schema, "2020-12", false);
    const ok = (b: unknown) => v.validate(b).valid;
    expect(ok({ nameId: "n", decision: "approve", reason: "ok" })).toBe(true);
    expect(ok({ nameId: "n", decision: "reject", reason: "profanity" })).toBe(true);
    expect(ok({ speciesId: "s", decision: "dismiss", reason: "ok" })).toBe(true);
    expect(ok({ nameId: "n", decision: "approve", reason: "brand" })).toBe(false);
    expect(ok({ nameId: "n", decision: "reject", reason: "ok" })).toBe(false);
    expect(ok({ speciesId: "s", decision: "dismiss", reason: "sexual" })).toBe(false);
    expect((parse(spec) as { info: { version: string } }).info.version).toBe("0.4.0");
  });

  it("1E: the discovery result carries a tile, sync carries the map, /v1/sky matches its schema", async () => {
    const e = await freshEconomy();
    await withCatalog(e.stub, [ONE]);
    await e.rpc.act("M", key(), { type: "set_city", city: "ist" }, T0 - H);
    const found = (await e.rpc.act("M", key(), { type: "discover" }, T0)).body as { tile: number };
    check("ActDiscover", found);
    const sync = await e.rpc.sync("M", T0 + H);
    check("SyncResponse", sync);
    expect(sync.map.finds).toEqual([expect.objectContaining({ tile: found.tile })]);
    const cities = CITIES.map((c, i) => ({ id: c.id, lat: c.lat, lon: c.lon, type: i % 2 ? null : "fog" }));
    check("SkyResponse", { at: T0, cities });
  });

  it("the app's test fixtures match SyncResponse", () => {
    check("SyncResponse", JSON.parse(appEstablished));
    check("SyncResponse", JSON.parse(appNew));
  });
});
