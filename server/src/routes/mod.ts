import type { Context } from "hono";
import type { Env } from "../env";
import type { ActResult } from "../game/actions";
import { isModerator } from "../game/moderation";
import { economyStub } from "./sync";

type C = Context<{ Bindings: Env; Variables: { uid: string } }>;
const MAX_BODY = 4096;
/** The two moderation RPCs with plain types (workerd's inferred stub types get too deep for tsc here). */
type ModRpc = { modQueue(uid: string): Promise<ActResult>; modDecide(uid: string, body: unknown): Promise<ActResult> };
const mod = (env: Env) => economyStub(env) as unknown as ModRpc;

const forward = (r: ActResult) => new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json; charset=utf-8" } });

/** POST /v1/mod/queue — the founder's moderation queue (ADMIN_UIDS only). */
export async function modQueueHandler(c: C): Promise<Response> {
  if (!isModerator(c.env, c.get("uid"))) return c.json({ error: "FORBIDDEN" }, 403);
  return forward(await mod(c.env).modQueue(c.get("uid")));
}

/** POST /v1/mod/decide — one reasoned decision (ADMIN_UIDS only). The DO validates the body. */
export async function modDecideHandler(c: C): Promise<Response> {
  if (!isModerator(c.env, c.get("uid"))) return c.json({ error: "FORBIDDEN" }, 403);
  if (Number(c.req.header("content-length") ?? "0") > MAX_BODY) return c.json({ error: "PAYLOAD_TOO_LARGE" }, 413);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_BODY) return c.json({ error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return c.json({ error: "INVALID_REQUEST" }, 400);
  }
  return forward(await mod(c.env).modDecide(c.get("uid"), body));
}
