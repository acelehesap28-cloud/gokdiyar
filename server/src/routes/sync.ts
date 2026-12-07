import type { Context } from "hono";
import type { Env } from "../env";

export type SyncResponse = {
  serverTime: number;
  balances: Record<string, number>;
  feeds: { cities: string[] };
};

/** Cities with live MET Norway weather in Phase 0 (Task 5 serves them). */
export const PHASE0_CITIES = ["istanbul", "bergen", "dubai"] as const;

/** The single global economy object (single writer). */
export const economyStub = (env: Env) => env.ECONOMY.get(env.ECONOMY.idFromName("global"));

export async function syncHandler(c: Context<{ Bindings: Env; Variables: { uid: string } }>): Promise<Response> {
  const uid = c.get("uid");
  const res = await economyStub(c.env).fetch(`https://economy/balances?owner=${encodeURIComponent(uid)}`);
  if (!res.ok) return c.json({ error: "unavailable" }, 503);
  const { balances } = (await res.json()) as { balances: { assetId: string; kind: string; amount: number }[] };
  const out: Record<string, number> = {};
  for (const b of balances) if (b.kind === "player") out[b.assetId] = b.amount;
  const body: SyncResponse = { serverTime: Date.now(), balances: out, feeds: { cities: [...PHASE0_CITIES] } };
  return c.json(body);
}
