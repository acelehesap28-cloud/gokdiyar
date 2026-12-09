import { Hono } from "hono";
import type { JWTVerifyGetKey } from "jose";
import { AuthError, KeysUnavailableError, appCheckJwks, firebaseIdJwks, verifyAppCheck, verifyFirebaseIdToken } from "./auth/verify";
import type { Env } from "./env";
import { deleteAccountHandler, deletePage, privacyPage, webDeleteHandler } from "./routes/account";
import { actHandler } from "./routes/act";
import { modDecideHandler, modQueueHandler } from "./routes/mod";
import { skyHandler } from "./routes/sky";
import { syncHandler } from "./routes/sync";

export { EconomyDO } from "./economy/economy-do";
export { FeedsDO } from "./feeds/feeds-do";

type AppEnv = { Bindings: Env; Variables: { uid: string; appId: string } };
export type AppDeps = { idJwks: JWTVerifyGetKey; appCheckJwks: JWTVerifyGetKey };

/** Builds the API. Tests inject local JWKS; production uses Google's. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.get("/health", (c) => c.json({ ok: true, version: "0.1.0" }));

  // Every /v1 route needs a Firebase ID token AND an App Check token.
  app.use("/v1/*", async (c, next) => {
    const auth = c.req.header("Authorization") ?? "";
    const appCheck = c.req.header("X-Firebase-AppCheck") ?? "";
    const m = /^Bearer ([A-Za-z0-9_\-.]{20,4096})$/.exec(auth);
    if (!m || appCheck.length < 20 || appCheck.length > 4096) return c.json({ error: "unauthorized" }, 401);
    try {
      const [user, app_] = await Promise.all([
        verifyFirebaseIdToken(m[1]!, c.env.FIREBASE_PROJECT_ID, deps.idJwks),
        verifyAppCheck(appCheck, c.env.FIREBASE_PROJECT_NUMBER, deps.appCheckJwks),
      ]);
      // Only our own Android app may call the API (fail closed outside dev).
      const allowed = (c.env.ALLOWED_APP_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (allowed.length === 0 && c.env.ENV !== "dev") return c.json({ error: "misconfigured" }, 503);
      if (allowed.length > 0 && !allowed.includes(app_.appId)) return c.json({ error: "unauthorized" }, 401);
      if (c.env.RL_API && !(await c.env.RL_API.limit({ key: `uid:${user.uid}` })).success) return c.json({ error: "RATE_LIMITED" }, 429);
      c.set("uid", user.uid);
      c.set("appId", app_.appId);
    } catch (e) {
      if (e instanceof AuthError) return c.json({ error: "unauthorized" }, 401);
      if (e instanceof KeysUnavailableError) return c.json({ error: "auth_unavailable" }, 503);
      throw e;
    }
    await next();
  });

  app.post("/v1/sync", syncHandler);
  app.get("/v1/sky", skyHandler);
  app.post("/v1/act", actHandler);
  app.delete("/v1/account", deleteAccountHandler);
  // Founder moderation: the uid must also be in ADMIN_UIDS (checked in the handlers).
  app.post("/v1/mod/queue", modQueueHandler);
  app.post("/v1/mod/decide", modDecideHandler);

  // Public pages (no auth): privacy notice and account deletion without the app.
  app.get("/gizlilik", privacyPage);
  app.get("/hesap-sil", deletePage);
  app.post("/web/hesap-sil", webDeleteHandler);

  // Local debugging only (ENV=dev): classified MET hours for a city. Public weather data, no auth.
  app.get("/debug/weather", async (c) => {
    if (c.env.ENV !== "dev") return c.json({ error: "not_found" }, 404);
    const city = c.req.query("city") ?? "";
    return c.env.FEEDS.get(c.env.FEEDS.idFromName("feeds")).fetch(`https://feeds/weather?city=${encodeURIComponent(city)}`);
  });

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "internal" }, 500);
  });
  return app;
}

const app = createApp({ idJwks: firebaseIdJwks, appCheckJwks });

/** Hourly cron (wrangler.jsonc triggers): refresh every city's weather. The FeedsDO alarm stays as a backup. */
export async function scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
  ctx.waitUntil(env.FEEDS.get(env.FEEDS.idFromName("feeds")).refreshAll());
}

export default { fetch: app.fetch, scheduled } satisfies ExportedHandler<Env>;
