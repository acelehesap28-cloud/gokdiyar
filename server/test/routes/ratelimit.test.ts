import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/index";
import { appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "../auth/keys";

let id: KeySet;
let ac: KeySet;
beforeAll(async () => {
  id = await makeKeySet("id-rl");
  ac = await makeKeySet("ac-rl");
});

describe("rate limits", () => {
  it("31st request in a minute → 429", async () => {
    const app = createApp({ idJwks: id.jwks, appCheckJwks: ac.jwks });
    const headers = {
      Authorization: "Bearer " + (await id.sign({ auth_time: Math.floor(Date.now() / 1000) }, idTokenOpts("uid-rl"))),
      "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
    };
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await app.fetch(new Request("https://api.gokdiyar.test/v1/sync", { method: "POST", headers }), env)).status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
