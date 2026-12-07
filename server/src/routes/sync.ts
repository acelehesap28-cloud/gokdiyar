import type { Context } from "hono";
import type { Env } from "../env";
import type { SyncResponse } from "../game/game";

export type { SyncResponse } from "../game/game";

/** The single global economy object (single writer). */
export const economyStub = (env: Env) => env.ECONOMY.get(env.ECONOMY.idFromName("global"));

export async function syncHandler(c: Context<{ Bindings: Env; Variables: { uid: string } }>): Promise<Response> {
  const uid = c.get("uid");
  const body = (await economyStub(c.env).sync(uid)) as SyncResponse;
  return c.json(body);
}
