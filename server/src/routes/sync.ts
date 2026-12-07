import type { Context } from "hono";
import type { Env } from "../env";
import { CITIES } from "../feeds/cities";

export type SyncResponse = {
  serverTime: number;
  balances: Record<string, number>;
  feeds: { cities: string[] };
};


/** The single global economy object (single writer). */
export const economyStub = (env: Env) => env.ECONOMY.get(env.ECONOMY.idFromName("global"));

export async function syncHandler(c: Context<{ Bindings: Env; Variables: { uid: string } }>): Promise<Response> {
  const uid = c.get("uid");
  const body: SyncResponse = await economyStub(c.env).sync(uid);
  return c.json(body);
}
