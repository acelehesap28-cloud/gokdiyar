import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { grantSurvey } from "../../src/game/surveys";
import { H, T0, freshEconomy, key } from "./helpers";

const UID = "firebase-uid-AbC123xyz";

async function played() {
  const eco = await freshEconomy();
  await eco.rpc.act(UID, key(), { type: "set_city", city: "ist" }, T0 - 20 * H);
  eco.feeds.set("ist", T0 - 20 * H, [...Array(12).fill("fog"), ...Array(8).fill("rain")]);
  await eco.rpc.act(UID, key(), { type: "claim_jars" }, T0);
  await eco.rpc.act(UID, key(), { type: "claim_draw" }, T0);
  await eco.rpc.act(UID, key(), { type: "craft_start", recipe: "fog_flask" }, T0);
  const sid = await runInDurableObject(eco.stub, (_i: EconomyDO, s) => grantSurvey(s.storage.sql, UID, "map", T0));
  await eco.rpc.act(UID, key(), { type: "sell_survey", surveyId: sid, patron: "sterling" }, T0);
  return eco;
}

const ledgerText = (stub: DurableObjectStub<EconomyDO>) =>
  runInDurableObject(stub, (_i: EconomyDO, s) =>
    [
      ...s.storage.sql.exec<{ v: string }>("SELECT owner_id v FROM account").toArray(),
      ...s.storage.sql.exec<{ v: string }>("SELECT actor || ' ' || idem_key || ' ' || meta v FROM journal").toArray(),
    ].map((r) => r.v).join("\n"));

describe("ledger pseudonyms", () => {
  it("no raw uid anywhere in ledger tables", async () => {
    const { stub } = await played();
    expect(await ledgerText(stub)).not.toContain(UID);
  });

  it("after deletion nothing links the uid to the ledger", async () => {
    const { stub, rpc } = await played();
    await rpc.deleteAccount(UID, T0 + H);
    const left = await runInDurableObject(stub, (_i: EconomyDO, s) => {
      const tables = ["pseudonym", "player", "activity", "action_log", "witness", "fog_lot", "craft", "survey"];
      return tables.map((t) => s.storage.sql.exec(`SELECT 1 FROM ${t} WHERE uid = ?`, UID).toArray().length).reduce((a, b) => a + b, 0);
    });
    expect(left).toBe(0);
  });
});
