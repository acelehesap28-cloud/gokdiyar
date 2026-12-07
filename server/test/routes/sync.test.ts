import { env, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { EconomyDO } from "../../src/economy/economy-do";
import { CITIES } from "../../src/feeds/cities";
import { Ledger } from "../../src/economy/ledger";
import { createApp } from "../../src/index";
import { appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "../auth/keys";

let id: KeySet;
let ac: KeySet;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  id = await makeKeySet("id-1");
  ac = await makeKeySet("ac-1");
  app = createApp({ idJwks: id.jwks, appCheckJwks: ac.jwks });
  // Seed the global economy with a balance for uid-sync.
  const stub = env.ECONOMY.get(env.ECONOMY.idFromName("global"));
  await runInDurableObject(stub, (_i: EconomyDO, state) => {
    const l = new Ledger(state.storage);
    l.defineAsset({ id: "sis_gumusu", kind: "material", scale: 1000 });
    const f = l.openAccount("system", "faucet", "sis_gumusu", "faucet");
    // Ledger owners are pseudonyms (Faz 1B): map uid-sync to one.
    state.storage.sql.exec("CREATE TABLE IF NOT EXISTS pseudonym (uid TEXT PRIMARY KEY, pid TEXT NOT NULL UNIQUE)");
    state.storage.sql.exec("INSERT OR IGNORE INTO pseudonym (uid, pid) VALUES ('uid-sync', '00000000000000000000000000005eed')");
    const p = l.openAccount("player", "00000000000000000000000000005eed", "sis_gumusu", "player");
    l.transfer({ idemKey: "sync-seed-01", kind: "claim", actor: "uid-sync", postings: [
      { accountId: f, assetId: "sis_gumusu", amount: -2500 }, { accountId: p, assetId: "sis_gumusu", amount: 2500 }] });
  });
});

const nowSec = () => Math.floor(Date.now() / 1000);
const call = (headers: Record<string, string>) =>
  app.fetch(new Request("https://api.gokdiyar.test/v1/sync", { method: "POST", headers }), env);

describe("POST /v1/sync", () => {
  it("401 without Authorization", async () => {
    const res = await call({ "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()) });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("401 without X-Firebase-AppCheck", async () => {
    const res = await call({ Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-sync"))) });
    expect(res.status).toBe(401);
  });

  it("401 with a forged App Check token", async () => {
    const res = await call({
      Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-sync"))),
      "X-Firebase-AppCheck": await id.sign({}, appCheckOpts()), // signed with the wrong key set
    });
    expect(res.status).toBe(401);
  });

  it("200 with both valid tokens and the uid's balances", async () => {
    const res = await call({
      Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-sync"))),
      "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { serverTime: number; balances: Record<string, number>; cities: { id: string }[] };
    expect(body.balances).toEqual({ sis_gumusu: 2500 });
    expect(body.cities.map((c) => c.id)).toEqual(CITIES.map((c) => c.id));
    expect(Math.abs(body.serverTime - Date.now())).toBeLessThan(60_000);
  });

  it("returns empty balances for a new player", async () => {
    const res = await call({
      Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-new"))),
      "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { balances: object }).balances).toEqual({});
  });
});
