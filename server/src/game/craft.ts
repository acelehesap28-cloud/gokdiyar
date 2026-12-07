// Fog Flask: 3 Fog Silver + 1 Rain Glass, ready after 30 minutes (spec 04 §2.3).
import { GameError } from "./actions";
import { uidKey, type Grant } from "./book";
import { GAME, type MaterialId } from "./config";
import { protectFog, spendFog, unprotectedFog } from "./fog";
import type { Ctx } from "./game";
import { DAY_MS } from "./player";

export const CRAFT_SCHEMA: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS craft (id TEXT PRIMARY KEY, uid TEXT NOT NULL, recipe TEXT NOT NULL, ready_at INTEGER NOT NULL, collected INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS craft_uid ON craft (uid, collected)`,
];

export function craftStart(ctx: Ctx): { craftId: string; readyAt: number } {
  const active = Number(ctx.sql.exec<{ n: number }>("SELECT COUNT(*) n FROM craft WHERE uid = ? AND collected = 0", ctx.uid).one().n);
  if (active >= GAME.flask.maxActiveCrafts) throw new GameError("CRAFT_QUEUE_FULL", 409);
  const craftId = crypto.randomUUID();
  const inputs: Grant[] = Object.entries(GAME.flask.inputs).map(([asset, amount]) => ({ asset: asset as MaterialId, amount: amount! }));
  ctx.book.burn(ctx.uid, inputs, "craft", `craft:${craftId}`, "craft_start", { recipe: "fog_flask" });
  const fog = GAME.flask.inputs.fog_silver ?? 0;
  if (fog > 0) spendFog(ctx.sql, ctx.uid, fog, ctx.now);
  const readyAt = ctx.now + GAME.flask.craftMinutes * 60_000;
  ctx.sql.exec("INSERT INTO craft (id, uid, recipe, ready_at) VALUES (?, ?, 'fog_flask', ?)", craftId, ctx.uid, readyAt);
  return { craftId, readyAt };
}

export function craftCollect(ctx: Ctx, craftId: string): { grants: Grant[] } {
  const r = ctx.sql.exec<{ ready_at: number; collected: number }>("SELECT ready_at, collected FROM craft WHERE id = ? AND uid = ?", craftId, ctx.uid).toArray()[0];
  if (!r || Number(r.collected) === 1) throw new GameError("UNKNOWN_CRAFT", 404);
  if (ctx.now < Number(r.ready_at)) throw new GameError("CRAFT_NOT_READY", 409);
  const grants: Grant[] = [{ asset: "fog_flask", amount: 1 }];
  ctx.book.mint(ctx.uid, grants, "craft", `craft_out:${craftId}`, "craft_collect", { recipe: "fog_flask" });
  ctx.sql.exec("UPDATE craft SET collected = 1 WHERE id = ?", craftId);
  return { grants };
}

export function flaskStore(ctx: Ctx): { protectedMilli: number; until: number } {
  if (ctx.book.balance(ctx.uid, "fog_flask") < 1) throw new GameError("NO_FLASK", 409);
  if (unprotectedFog(ctx.sql, ctx.uid, ctx.now) <= 0) throw new GameError("NOTHING_TO_PROTECT", 409);
  ctx.book.burn(ctx.uid, [{ asset: "fog_flask", amount: 1 }], "craft", `flask:${uidKey(ctx.uid)}:${crypto.randomUUID()}`, "flask_store");
  const until = ctx.now + GAME.flask.protectDays * DAY_MS;
  return { protectedMilli: protectFog(ctx.sql, ctx.uid, GAME.flask.capacityMilli, until, ctx.now), until };
}

export const activeCrafts = (sql: SqlStorage, uid: string) =>
  sql
    .exec<{ id: string; ready_at: number }>("SELECT id, ready_at FROM craft WHERE uid = ? AND collected = 0 ORDER BY ready_at", uid)
    .toArray()
    .map((r) => ({ id: r.id, recipe: "fog_flask" as const, readyAt: Number(r.ready_at) }));
