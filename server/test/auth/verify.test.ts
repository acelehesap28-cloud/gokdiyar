import { env } from "cloudflare:test";
import type { JWTVerifyGetKey } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/index";
import { AuthError, verifyAppCheck, verifyFirebaseIdToken } from "../../src/auth/verify";
import { PROJECT_ID, PROJECT_NUMBER, appCheckOpts, idTokenOpts, makeKeySet, type KeySet } from "./keys";

let google: KeySet;
let attacker: KeySet;
let appCheck: KeySet;

beforeAll(async () => {
  google = await makeKeySet("google-1");
  attacker = await makeKeySet("google-1"); // same kid, different key → signature must fail
  appCheck = await makeKeySet("appcheck-1");
});

const nowSec = () => Math.floor(Date.now() / 1000);

describe("verifyFirebaseIdToken", () => {
  it("accepts a valid token and returns uid and auth time", async () => {
    const authTime = nowSec() - 60;
    const t = await google.sign({ auth_time: authTime }, idTokenOpts("uid-123"));
    await expect(verifyFirebaseIdToken(t, PROJECT_ID, google.jwks)).resolves.toEqual({ uid: "uid-123", authTime });
  });

  it("rejects an expired token", async () => {
    const t = await google.sign({ auth_time: nowSec() - 7200 }, { ...idTokenOpts(), issuedAt: nowSec() - 7200, expiresIn: nowSec() - 3600 });
    await expect(verifyFirebaseIdToken(t, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });

  it("rejects a wrong issuer", async () => {
    const t = await google.sign({ auth_time: nowSec() }, { ...idTokenOpts(), issuer: "https://securetoken.google.com/other-project" });
    await expect(verifyFirebaseIdToken(t, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });

  it("rejects a wrong audience", async () => {
    const t = await google.sign({ auth_time: nowSec() }, { ...idTokenOpts(), audience: "other-project" });
    await expect(verifyFirebaseIdToken(t, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });

  it("rejects a bad signature", async () => {
    const t = await attacker.sign({ auth_time: nowSec() }, idTokenOpts());
    await expect(verifyFirebaseIdToken(t, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });

  it("rejects a token without subject or with auth_time in the future", async () => {
    const noSub = await google.sign({ auth_time: nowSec() }, { ...idTokenOpts(), subject: "" });
    await expect(verifyFirebaseIdToken(noSub, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
    const future = await google.sign({ auth_time: nowSec() + 3600 }, idTokenOpts());
    await expect(verifyFirebaseIdToken(future, PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });

  it("rejects garbage", async () => {
    await expect(verifyFirebaseIdToken("not-a-jwt", PROJECT_ID, google.jwks)).rejects.toBeInstanceOf(AuthError);
  });
});

describe("verifyAppCheck", () => {
  it("accepts a valid token and returns the app id", async () => {
    const t = await appCheck.sign({}, appCheckOpts());
    await expect(verifyAppCheck(t, PROJECT_NUMBER, appCheck.jwks)).resolves.toEqual({ appId: "1:423665555857:android:abc123" });
  });

  it("rejects expired, wrong issuer, wrong audience and bad signature", async () => {
    const expired = await appCheck.sign({}, { ...appCheckOpts(), issuedAt: nowSec() - 7200, expiresIn: nowSec() - 3600 });
    const issuer = await appCheck.sign({}, { ...appCheckOpts(), issuer: "https://firebaseappcheck.googleapis.com/999" });
    const audience = await appCheck.sign({}, { ...appCheckOpts(), audience: ["projects/999"] });
    const forged = await attacker.sign({}, { ...appCheckOpts(), kid: "appcheck-1" });
    for (const t of [expired, issuer, audience, forged]) {
      await expect(verifyAppCheck(t, PROJECT_NUMBER, appCheck.jwks)).rejects.toBeInstanceOf(AuthError);
    }
  });
});

describe("auth middleware when Google keys are unreachable", () => {
  const req = async (idJwks: JWTVerifyGetKey, kidSet: KeySet) => {
    const app = createApp({ idJwks, appCheckJwks: appCheck.jwks });
    return app.fetch(
      new Request("https://api.gokdiyar.test/v1/sync", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + (await kidSet.sign({ auth_time: nowSec() }, idTokenOpts("uid-x"))),
          "X-Firebase-AppCheck": await appCheck.sign({}, appCheckOpts()),
        },
      }),
      env,
    );
  };

  it("jwks fetch failure → 503 auth_unavailable", async () => {
    const down: JWTVerifyGetKey = async () => {
      throw new TypeError("network connection lost");
    };
    const res = await req(down, google);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "auth_unavailable" });
  });

  it("unknown kid still 401", async () => {
    const other = await makeKeySet("rotated-away");
    const res = await req(google.jwks, other);
    expect(res.status).toBe(401);
  });
});

describe("App Check app pinning", () => {
  const call = async (envOverride: Record<string, unknown>) => {
    const app = createApp({ idJwks: google.jwks, appCheckJwks: appCheck.jwks });
    return app.fetch(
      new Request("https://api.gokdiyar.test/v1/sync", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + (await google.sign({ auth_time: nowSec() }, idTokenOpts("uid-pin"))),
          "X-Firebase-AppCheck": await appCheck.sign({}, appCheckOpts()),
        },
      }),
      { ...env, ...envOverride },
    );
  };
  it("app id not allowed → 401", async () => {
    const res = await call({ ALLOWED_APP_IDS: "1:423665555857:android:other", ENV: "" });
    expect(res.status).toBe(401);
  });
  it("empty list outside dev → 503 misconfigured", async () => {
    const res = await call({ ALLOWED_APP_IDS: "", ENV: "" });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "misconfigured" });
  });
  it("allowed app id → 200", async () => {
    const res = await call({ ALLOWED_APP_IDS: "1:423665555857:android:abc123", ENV: "" });
    expect(res.status).toBe(200);
  });
});
