import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import type { ActResult } from "../game/actions";
import { feedsFromEnv, type FeedsSource } from "../game/feeds-source";
import { Game } from "../game/game";
import { isModerator } from "../game/moderation";
import { Ledger, LedgerError, type LedgerErrorCode, type TransferRequest } from "./ledger";

const MAX_BODY_BYTES = 64 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const STATUS: Record<LedgerErrorCode, number> = {
  INVALID_REQUEST: 400,
  UNBALANCED: 400,
  UNKNOWN_ACCOUNT: 400,
  UNKNOWN_ASSET: 400,
  ASSET_MISMATCH: 400,
  AMOUNT_OVERFLOW: 400,
  NON_TRANSFERABLE: 409,
  INSUFFICIENT_FUNDS: 409,
  IDEMPOTENCY_CONFLICT: 409,
};

/**
 * Single-writer economy. Internal only: the public Worker authenticates the
 * player and forwards intents here; this object never trusts the client.
 */
export class EconomyDO extends DurableObject<Env> {
  private readonly ledger: Ledger;
  private readonly game: Game;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ledger = new Ledger(ctx.storage);
    this.ledger.migrate();
    this.game = new Game(ctx.storage, this.ledger, feedsFromEnv(env));
  }

  /** RPC: one player intent (see Game.act). `now` is injectable for tests only. */
  async act(uid: string, key: string, body: unknown, now: number = Date.now()): Promise<ActResult> {
    return this.game.act(uid, key, body, now);
  }

  /** RPC: the player's state for the app. */
  async sync(uid: string, now: number = Date.now()) {
    return this.game.sync(uid, now, { moderator: isModerator(this.env, uid), atlasSalt: this.env.ATLAS_SALT });
  }

  /** RPC: delete the player's account (in-app). */
  async deleteAccount(uid: string, now: number = Date.now()): Promise<void> {
    this.game.deleteAccount(uid, now);
  }

  /** RPC: delete by the account code shown in Settings (web page). */
  async deleteByCode(code: string, now: number = Date.now()): Promise<void> {
    this.game.deleteByCode(code, now);
  }

  /** RPC: the founder's moderation queue. Refused unless `uid` is in ADMIN_UIDS. */
  async modQueue(uid: string, now: number = Date.now()): Promise<ActResult> {
    if (!isModerator(this.env, uid)) return { status: 403, body: { error: "FORBIDDEN" } };
    return this.game.modQueue(now);
  }

  /** RPC: one founder decision. Refused unless `uid` is in ADMIN_UIDS. */
  async modDecide(uid: string, body: unknown, now: number = Date.now()): Promise<ActResult> {
    if (!isModerator(this.env, uid)) return { status: 403, body: { error: "FORBIDDEN" } };
    return this.game.modDecide(body, now);
  }

  /** The *ForTest RPCs exist for the test pool only (ENV=dev); anywhere else they refuse. */
  private devOnly(): void {
    if (this.env.ENV !== "dev") throw new Error("test-only RPC: dev only");
  }

  /** Tests only: the species treated as approved. */
  setCatalogForTest(approvedIds: string[]): void {
    this.devOnly();
    this.game.setApprovedForTest(approvedIds);
  }

  /** Tests only: override naming config fields. */
  setNamingForTest(patch: { enabled?: boolean }): void {
    this.devOnly();
    this.game.setNamingForTest(patch);
  }

  /** Tests only: replace the weather source. */
  setFeedsSourceForTest(f: FeedsSource): void {
    this.devOnly();
    this.game.setFeeds(f);
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/transfer") {
      const len = Number(request.headers.get("content-length") ?? "0");
      if (len > MAX_BODY_BYTES) return json({ error: "PAYLOAD_TOO_LARGE" }, 413);
      let body: unknown;
      try {
        const buf = await request.arrayBuffer();
        if (buf.byteLength > MAX_BODY_BYTES) return json({ error: "PAYLOAD_TOO_LARGE" }, 413);
        body = JSON.parse(new TextDecoder().decode(buf));
      } catch {
        return json({ error: "INVALID_REQUEST" }, 400);
      }
      try {
        return json(this.ledger.transfer(body as TransferRequest));
      } catch (e) {
        if (e instanceof LedgerError) return json({ error: e.code }, STATUS[e.code]);
        throw e;
      }
    }
    if (request.method === "GET" && url.pathname === "/balances") {
      const owner = url.searchParams.get("owner") ?? "";
      if (owner.length < 1 || owner.length > 128) return json({ error: "INVALID_REQUEST" }, 400);
      return json({ balances: this.ledger.balancesOf(owner) });
    }
    return json({ error: "not_found" }, 404);
  }
}
