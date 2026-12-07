// The game layer of the Economy DO: one transaction per action, safe replays.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { canonicalJson, LedgerError, type Ledger } from "../economy/ledger";
import { CITIES } from "../feeds/cities";
import { ActionSchema, GameError, type Action, type ActResult, type Json } from "./actions";
import { Book } from "./book";
import type { FeedsSource } from "./feeds-source";
import { playerView, readPlayer, setCity, type PlayerRow } from "./player";
import { craftCollect, craftStart, CRAFT_SCHEMA, flaskStore } from "./craft";
import { claimDraw } from "./draw";
import { applyTarnish } from "./fog";
import { sellSurvey } from "./patrons";
import { SURVEY_SCHEMA } from "./surveys";
import { claimJars, JAR_SCHEMA, requirePlayer } from "./jars";
import { MATERIAL_OF } from "./config";
import { isLive } from "./value";
import { GAME_SCHEMA } from "./schema";
import { HOUR_MS, type WeatherHour } from "./windows";

/** What an action needs from outside the transaction (fetched before it, with await). */
export type Prefetch = { hours: WeatherHour[] | null };
export type Ctx = { uid: string; now: number; player: PlayerRow | null; pre: Prefetch; sql: SqlStorage; book: Book };
type Handler = (ctx: Ctx, action: Action) => unknown;

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);
const ECONOMIC: ReadonlySet<Action["type"]> = new Set(["claim_jars", "claim_draw", "craft_start", "craft_collect", "flask_store", "sell_survey"]);
const err = (status: number, error: string): ActResult => ({ status, body: { error } });

export class Game {
  readonly book: Book;
  private readonly sql: SqlStorage;
  private readonly handlers: Partial<Record<Action["type"], Handler>> = {};

  constructor(private readonly storage: DurableObjectStorage, ledger: Ledger, private feeds: FeedsSource) {
    this.sql = storage.sql;
    this.book = new Book(ledger);
    this.book.bootstrap();
    storage.transactionSync(() => {
      for (const s of [...GAME_SCHEMA, ...JAR_SCHEMA, ...CRAFT_SCHEMA, ...SURVEY_SCHEMA]) this.sql.exec(s);
    });
    this.handlers.set_city = (ctx, a) => {
      const city = (a as Extract<Action, { type: "set_city" }>).city;
      // Moving: harvest the old camp first (same transaction; rolled back if the move is refused).
      const claimed = ctx.player && ctx.player.city !== city ? claimJars(ctx, ctx.player).grants : [];
      const p = setCity(ctx.sql, readPlayer(ctx.sql, ctx.uid), ctx.uid, city, ctx.now);
      return { player: playerView(p), claimed };
    };
    this.handlers.claim_draw = (ctx) => claimDraw(ctx);
    this.handlers.craft_start = (ctx) => craftStart(ctx);
    this.handlers.craft_collect = (ctx, a) => craftCollect(ctx, (a as Extract<Action, { type: "craft_collect" }>).craftId);
    this.handlers.flask_store = (ctx) => flaskStore(ctx);
    this.handlers.sell_survey = (ctx, a) => {
      const x = a as Extract<Action, { type: "sell_survey" }>;
      return sellSurvey(ctx, x.surveyId, x.patron);
    };
    this.handlers.claim_jars = (ctx) => {
      const r = claimJars(ctx, requirePlayer(ctx.player));
      return { grants: r.grants, from: r.from, to: r.to };
    };
  }

  setFeeds(f: FeedsSource): void {
    this.feeds = f;
  }

  /** Registers the handler of an action type (later tasks add theirs). */
  on<T extends Action["type"]>(type: T, h: (ctx: Ctx, action: Extract<Action, { type: T }>) => unknown): void {
    this.handlers[type] = h as Handler;
  }

  async act(uid: string, key: string, body: unknown, now: number): Promise<ActResult> {
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) return err(400, "INVALID_REQUEST");
    const action = parsed.data;
    const handler = this.handlers[action.type];
    if (!handler) return err(400, "INVALID_REQUEST");
    const reqHash = bytesToHex(sha256(utf8ToBytes(canonicalJson(action))));

    const logged = this.readLog(uid, key, reqHash);
    if (logged) return logged;

    // Everything that needs `await` happens here, against a hint of the player state.
    const hint = readPlayer(this.sql, uid);
    let pre: Prefetch;
    try {
      pre = await this.prefetch(action, hint, now);
    } catch {
      return err(503, "FEEDS_UNAVAILABLE");
    }

    try {
      return this.storage.transactionSync((): ActResult => {
        const again = this.readLog(uid, key, reqHash);
        if (again) return again;
        const player = readPlayer(this.sql, uid);
        if ((player?.city ?? null) !== (hint?.city ?? null)) return err(409, "RETRY");
        applyTarnish(this.sql, this.book, uid, now);
        const out = handler({ uid, now, player, pre, sql: this.sql, book: this.book }, action);
        const res: ActResult = { status: 200, body: out as Json };
        this.writeLog(uid, key, reqHash, res, now);
        if (ECONOMIC.has(action.type)) this.sql.exec("INSERT OR IGNORE INTO activity (uid, day) VALUES (?, ?)", uid, utcDay(now));
        return res;
      });
    } catch (e) {
      const biz = business(e);
      if (!biz) throw e;
      // The handler's writes rolled back; store the outcome so a replay returns it.
      return this.storage.transactionSync((): ActResult => {
        const again = this.readLog(uid, key, reqHash);
        if (again) return again;
        this.writeLog(uid, key, reqHash, biz, now);
        return biz;
      });
    }
  }

  private async prefetch(action: Action, hint: PlayerRow | null, now: number): Promise<Prefetch> {
    const needsHours = hint !== null && (action.type === "claim_jars" || (action.type === "set_city" && action.city !== hint.city));
    if (!needsHours) return { hours: null };
    const to = Math.floor(now / HOUR_MS) * HOUR_MS + HOUR_MS;
    return { hours: await this.feeds.hours(hint.city, to - 26 * HOUR_MS, to) };
  }

  private readLog(uid: string, key: string, reqHash: string): ActResult | null {
    const r = this.sql.exec<{ req_hash: string; status: number; response: string }>("SELECT req_hash, status, response FROM action_log WHERE uid = ? AND key = ?", uid, key).toArray()[0];
    if (!r) return null;
    if (r.req_hash !== reqHash) return err(409, "IDEMPOTENCY_CONFLICT");
    return { status: Number(r.status), body: JSON.parse(r.response) as Json };
  }

  private writeLog(uid: string, key: string, reqHash: string, res: ActResult, now: number): void {
    this.sql.exec("INSERT INTO action_log (uid, key, req_hash, status, response, created_at) VALUES (?, ?, ?, ?, ?, ?)", uid, key, reqHash, res.status, JSON.stringify(res.body), now);
  }

  /** Phase-0 shaped sync (Task 10 fills in the full state). Records a witness during a live window. */
  async sync(uid: string, now: number) {
    this.storage.transactionSync(() => applyTarnish(this.sql, this.book, uid, now));
    const p = readPlayer(this.sql, uid);
    if (p && now >= p.packing_until) {
      let cur = null;
      try {
        cur = await this.feeds.currentType(p.city, now);
      } catch {
        cur = null;
      }
      if (cur && cur !== "none" && isLive(MATERIAL_OF[cur])) {
        this.sql.exec("INSERT OR IGNORE INTO witness (uid, hour, type) VALUES (?, ?, ?)", uid, Math.floor(now / HOUR_MS) * HOUR_MS, cur);
      }
    }
    const balances: Record<string, number> = {};
    for (const b of this.book.ledger.balancesOf(uid)) if (b.kind === "player") balances[b.assetId] = b.amount;
    return { serverTime: now, balances, feeds: { cities: CITIES.map((c) => c.id) } };
  }
}

function business(e: unknown): ActResult | null {
  if (e instanceof GameError) return err(e.status, e.code);
  if (e instanceof LedgerError && e.code === "INSUFFICIENT_FUNDS") return err(409, "INSUFFICIENT_FUNDS");
  return null;
}
