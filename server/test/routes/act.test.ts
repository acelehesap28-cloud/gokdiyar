import { env, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { createApp } from "../../src/index";
import { appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "../auth/keys";
import { DAY, T0, freshEconomy, key } from "../game/helpers";

let id: KeySet;
let ac: KeySet;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  id = await makeKeySet("id-act");
  ac = await makeKeySet("ac-act");
  app = createApp({ idJwks: id.jwks, appCheckJwks: ac.jwks });
});
const nowSec = () => Math.floor(Date.now() / 1000);
const post = async (uid: string, body: string, k?: string) => {
  const headers: Record<string, string> = {
    Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts(uid))),
    "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
    "content-type": "application/json",
  };
  if (k) headers["Idempotency-Key"] = k;
  return app.fetch(new Request("https://api.gokdiyar.test/v1/act", { method: "POST", headers, body }), env);
};

describe("POST /v1/act", () => {
  it("missing Idempotency-Key → 400", async () => {
    const res = await post("act-u1", JSON.stringify({ type: "set_city", city: "ist" }));
    expect(res.status).toBe(400);
  });
  it("body over 4 KB → 413", async () => {
    const res = await post("act-u2", JSON.stringify({ type: "set_city", city: "ist", pad: "x".repeat(5000) }), key());
    expect(res.status).toBe(413);
  });
  it("unknown action → 400", async () => {
    const res = await post("act-u3", JSON.stringify({ type: "mint_money" }), key());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "INVALID_REQUEST" });
  });
  it("valid set_city through HTTP → 200", async () => {
    const res = await post("act-u4", JSON.stringify({ type: "set_city", city: "ank" }), key());
    expect(res.status).toBe(200);
  });
});

describe("EconomyDO.act idempotency", () => {
  it("replays stored response", async () => {
    const { stub, rpc } = await freshEconomy();
    const k = key();
    const a = await rpc.act("i1", k, { type: "set_city", city: "ist" }, T0);
    const b = await rpc.act("i1", k, { type: "set_city", city: "ist" }, T0 + 5_000);
    expect(b).toEqual(a);
    const rows = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec("SELECT * FROM action_log WHERE uid = 'i1'").toArray().length);
    expect(rows).toBe(1);
  });
  it("same key different body → 409", async () => {
    const { stub, rpc } = await freshEconomy();
    const k = key();
    await rpc.act("i2", k, { type: "set_city", city: "ist" }, T0);
    expect(await rpc.act("i2", k, { type: "set_city", city: "ank" }, T0)).toEqual({ status: 409, body: { error: "IDEMPOTENCY_CONFLICT" } });
  });
  it("replayed 409 returns same body with no state change", async () => {
    const { stub, rpc } = await freshEconomy();
    await rpc.act("i3", key(), { type: "set_city", city: "ist" }, T0);
    const k = key();
    const first = await rpc.act("i3", k, { type: "set_city", city: "brg" }, T0 + DAY);
    // 40 days later the same request would succeed — but a replay must return the stored 409.
    const replay = await rpc.act("i3", k, { type: "set_city", city: "brg" }, T0 + 40 * DAY);
    expect(first).toEqual({ status: 409, body: { error: "RELOCATION_COOLDOWN" } });
    expect(replay).toEqual(first);
    const city = await runInDurableObject(stub, (_i: EconomyDO, s) => s.storage.sql.exec<{ city: string }>("SELECT city FROM player WHERE uid = 'i3'").one().city);
    expect(city).toBe("ist");
  });
});
