import type { Context } from "hono";
import type { Env } from "../env";
import { economyStub } from "./sync";

const MAX_BODY = 4096;
const KEY = /^[0-9a-f-]{36}$/i;

/** POST /v1/act: one intent with an Idempotency-Key (UUID). */
export async function actHandler(c: Context<{ Bindings: Env; Variables: { uid: string } }>): Promise<Response> {
  const key = c.req.header("Idempotency-Key") ?? "";
  if (!KEY.test(key)) return c.json({ error: "INVALID_REQUEST" }, 400);
  if (Number(c.req.header("content-length") ?? "0") > MAX_BODY) return c.json({ error: "PAYLOAD_TOO_LARGE" }, 413);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_BODY) return c.json({ error: "PAYLOAD_TOO_LARGE" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return c.json({ error: "INVALID_REQUEST" }, 400);
  }
  const r = await economyStub(c.env).act(c.get("uid"), key.toLowerCase(), body);
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json; charset=utf-8" } });
}
