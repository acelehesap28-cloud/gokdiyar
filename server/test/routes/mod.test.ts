import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/index";
import { CATALOG } from "../../src/game/species";
import { appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "../auth/keys";

let id: KeySet;
let ac: KeySet;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  id = await makeKeySet("id-1");
  ac = await makeKeySet("ac-1");
  app = createApp({ idJwks: id.jwks, appCheckJwks: ac.jwks });
});

const nowSec = () => Math.floor(Date.now() / 1000);
async function call(path: string, uid: string, body: unknown, e: typeof env = env) {
  return app.fetch(
    new Request(`https://api.gokdiyar.test${path}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts(uid))),
        "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
        "content-type": "application/json",
      },
      body: body === undefined ? null : JSON.stringify(body),
    }),
    e,
  );
}
const dismiss = { speciesId: CATALOG[0]!.id, decision: "dismiss", reason: "ok" };

describe("/v1/mod/*", () => {
  it("401 without tokens", async () => {
    const res = await app.fetch(new Request("https://api.gokdiyar.test/v1/mod/queue", { method: "POST" }), env);
    expect(res.status).toBe(401);
  });

  it("a non-moderator gets 403 on both routes", async () => {
    for (const [path, body] of [["/v1/mod/queue", undefined], ["/v1/mod/decide", dismiss]] as const) {
      const res = await call(path, "uid-x", body);
      expect(res.status, path).toBe(403);
      expect(await res.json()).toEqual({ error: "FORBIDDEN" });
    }
  });

  it("ADMIN_UIDS empty: even uid-admin gets 403 (fails closed)", async () => {
    const off = { ...env, ADMIN_UIDS: "" };
    for (const [path, body] of [["/v1/mod/queue", undefined], ["/v1/mod/decide", dismiss]] as const) {
      expect((await call(path, "uid-admin", body, off)).status, path).toBe(403);
    }
  });

  it("uid-admin gets 200", async () => {
    const q = await call("/v1/mod/queue", "uid-admin", undefined);
    expect(q.status).toBe(200);
    const body = (await q.json()) as { names: unknown[]; plates: unknown[] };
    expect(Array.isArray(body.names) && Array.isArray(body.plates)).toBe(true);
    const d = await call("/v1/mod/decide", "uid-admin", dismiss);
    expect(d.status).toBe(200);
    expect(await d.json()).toEqual({ ok: true });
  });

  it("decide: bad JSON or bad shape → 400", async () => {
    expect((await call("/v1/mod/decide", "uid-admin", { decision: "approve" })).status).toBe(400);
    const res = await app.fetch(
      new Request("https://api.gokdiyar.test/v1/mod/decide", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + (await id.sign({ auth_time: nowSec() }, idTokenOpts("uid-admin"))),
          "X-Firebase-AppCheck": await ac.sign({}, appCheckOpts()),
        },
        body: "{not json",
      }),
      env,
    );
    expect(res.status).toBe(400);
  });
});
