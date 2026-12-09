// The game layer of the Economy DO: one transaction per action, safe replays.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { canonicalJson, LedgerError, type Ledger } from "../economy/ledger";
import { CITIES, cityById, type CityId } from "../feeds/cities";
import { MET_ATTRIBUTION } from "../feeds/met";
import type { WeatherType } from "../feeds/weather-type";
import { ActionSchema, GameError, type Action, type ActResult, type Json } from "./actions";
import { Book } from "./book";
import type { FeedsSource } from "./feeds-source";
import { DAY_MS, playerView, readPlayer, setCity, type PlayerRow } from "./player";
import { activeCrafts, craftCollect, craftStart, CRAFT_SCHEMA, flaskStore } from "./craft";
import { canDraw, claimDraw, drawGrants, localDay } from "./draw";
import { utcOffsetMin } from "./localday";
import { accountCode, pidFor, pidOf, PSEUDONYM_SCHEMA, uidByCode } from "./pseudonym";
import { applyTarnish, fogView } from "./fog";
import { patronsView, sellSurvey } from "./patrons";
import { SURVEY_COLUMNS, SURVEY_SCHEMA, unsoldSurveys } from "./surveys";
import { atlasView, discover, discoveryView, DISCOVERY_SCHEMA, fillHandles, mapView, migrateDiscovery, type AtlasEntry, type DiscoveryView, type MapView } from "./discovery";
import { migrateNaming, NAMING_SCHEMA, proposeName, reportTarget } from "./naming";
import { MOD_SCHEMA, ModDecisionSchema, modDecide, modQueue } from "./moderation";
import { APPROVED, CATALOG, type SpeciesDef } from "./species";
import { GAME, type GameConfig, type PatronId, type SurveyCategory } from "./config";
import type { Grant } from "./book";
import { claimJars, JAR_SCHEMA, pendingJars, readWitnesses, requirePlayer } from "./jars";
import { MATERIAL_OF } from "./config";
import { isLive } from "./value";
import { addColumnIfMissing, GAME_SCHEMA } from "./schema";
import { detectWindows, HOUR_MS, type SkyWindow, type WeatherHour } from "./windows";

/** What an action needs from outside the transaction (fetched before it, with await). */
export type Prefetch = { hours: WeatherHour[] | null };
/** uid: the Firebase uid (game tables); pid: the ledger pseudonym (see pseudonym.ts). */
export type Ctx = { uid: string; pid: string; now: number; player: PlayerRow | null; pre: Prefetch; sql: SqlStorage; book: Book };
type Handler = (ctx: Ctx, action: Action) => unknown;

export type SyncResponse = {
  serverTime: number;
  attribution: string;
  cities: { id: CityId; name: string }[];
  player: { city: CityId | null; packingUntil: number | null; relocationAvailableAt: number | null; accountCode: string | null; dayOnPlanet: number | null; campUtcOffsetMin: number | null };
  forecast: WeatherHour[];
  today: { harvested: Grant[]; drew: boolean };
  balances: Record<string, number>;
  jars: { from: number; to: number; grants: Grant[]; witnessedNow: boolean } | null;
  draw: { available: boolean; day: string | null; grants: Grant[] };
  weather: { current: WeatherType | null; windows: SkyWindow[] };
  fog: { protectedMilli: number; tarnishingMilli: number; nextTarnishAt: number | null };
  crafts: { id: string; recipe: "fog_flask"; readyAt: number }[];
  surveys: { id: string; category: SurveyCategory; speciesId: string | null; premiumBp: number }[];
  patrons: { id: PatronId; currency: string; quotes: Record<SurveyCategory, number>; salesLeftToday: number }[];
  discovery: DiscoveryView;
  /** The player's camp map: latest find per tile. No uid or pid. */
  map: MapView;
  /** One entry per approved species, by id. No uid or pid: other finders appear only as an HMAC handle. */
  atlas: AtlasEntry[];
  moderator: boolean;
};

/** What sync needs from the Worker env (the Game has no env of its own). */
export type SyncOpts = { moderator?: boolean; atlasSalt?: string | undefined };

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);
/** Actions that count as economic activity for patron demand: only ones that move value by effort. */
const VALUE_MOVING: ReadonlySet<Action["type"]> = new Set(["craft_start", "craft_collect", "flask_store", "sell_survey", "discover"]);
const countsAsActivity = (type: Action["type"], out: unknown) =>
  VALUE_MOVING.has(type) || (type === "claim_jars" && ((out as { grants?: unknown[] }).grants?.length ?? 0) > 0);
const err = (status: number, error: string): ActResult => ({ status, body: { error } });
/**
 * Refusals that clear on their own (weather, newly approved plates, a craft timer, the naming
 * switch): not stored under the idempotency key, so a retry with the same key can succeed later.
 * Day-scoped refusals (DISCOVERY_DONE_TODAY, DRAW_ALREADY_CLAIMED, …) stay stored.
 */
const TRANSIENT: ReadonlySet<string> = new Set(["DISCOVERY_UNAVAILABLE", "CRAFT_NOT_READY", "NAMING_PAUSED"]);

export class Game {
  readonly book: Book;
  private readonly sql: SqlStorage;
  private readonly handlers: Partial<Record<Action["type"], Handler>> = {};
  private approved: readonly SpeciesDef[] = APPROVED;
  private naming: GameConfig["naming"] = GAME.naming;

  constructor(private readonly storage: DurableObjectStorage, ledger: Ledger, private feeds: FeedsSource) {
    this.sql = storage.sql;
    this.book = new Book(ledger);
    this.book.bootstrap();
    storage.transactionSync(() => {
      for (const s of [...GAME_SCHEMA, ...JAR_SCHEMA, ...CRAFT_SCHEMA, ...SURVEY_SCHEMA, ...PSEUDONYM_SCHEMA, ...DISCOVERY_SCHEMA, ...NAMING_SCHEMA, ...MOD_SCHEMA]) this.sql.exec(s);
      for (const [column, ddl] of SURVEY_COLUMNS) addColumnIfMissing(this.sql, "survey", column, ddl);
      migrateDiscovery(this.sql);
      migrateNaming(this.sql);
    });
    this.handlers.set_city = (ctx, a) => {
      const city = (a as Extract<Action, { type: "set_city" }>).city;
      // Moving: harvest the old camp first (same transaction; rolled back if the move is refused).
      const claimed = ctx.player && ctx.player.city !== city ? claimJars(ctx, ctx.player).grants : [];
      const p = setCity(ctx.sql, readPlayer(ctx.sql, ctx.uid), ctx.uid, city, ctx.now);
      return { player: playerView(p, accountCode(ctx.pid)), claimed };
    };
    this.handlers.claim_draw = (ctx) => claimDraw(ctx);
    this.handlers.craft_start = (ctx) => craftStart(ctx);
    this.handlers.craft_collect = (ctx, a) => craftCollect(ctx, (a as Extract<Action, { type: "craft_collect" }>).craftId);
    this.handlers.flask_store = (ctx) => flaskStore(ctx);
    this.handlers.sell_survey = (ctx, a) => {
      const x = a as Extract<Action, { type: "sell_survey" }>;
      return sellSurvey(ctx, x.surveyId, x.patron);
    };
    this.handlers.discover = (ctx) => discover(ctx, this.approved);
    // Naming and reports move no value: not in VALUE_MOVING.
    this.handlers.name_species = (ctx, a) => {
      const x = a as Extract<Action, { type: "name_species" }>;
      return proposeName(ctx, x.speciesId, x.guided ? { guided: x.guided } : { free: x.free! }, this.approved, this.naming);
    };
    this.handlers.report = (ctx, a) => {
      const x = a as Extract<Action, { type: "report" }>;
      return reportTarget(ctx, x.target, x.speciesId, this.approved, this.naming);
    };
    this.handlers.claim_jars = (ctx) => {
      const r = claimJars(ctx, requirePlayer(ctx.player));
      return { grants: r.grants, from: r.from, to: r.to };
    };
  }

  setFeeds(f: FeedsSource): void {
    this.feeds = f;
  }

  /** Tests only: treat exactly these catalog species as approved. */
  setApprovedForTest(ids: readonly string[]): void {
    const want = new Set(ids);
    this.approved = CATALOG.filter((s) => want.has(s.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  /** Tests only: override naming config fields (e.g. the kill switch). */
  setNamingForTest(patch: Partial<GameConfig["naming"]>): void {
    this.naming = { ...this.naming, ...patch };
  }

  /** Founder moderation queue (the caller has checked the moderator). */
  modQueue(now: number): ActResult {
    return { status: 200, body: modQueue(this.sql, now) };
  }

  /** One founder decision, atomic. Bad bodies: 400; unknown targets: 404. */
  modDecide(body: unknown, now: number): ActResult {
    const d = ModDecisionSchema.safeParse(body);
    if (!d.success) return err(400, "INVALID_REQUEST");
    try {
      return { status: 200, body: this.storage.transactionSync(() => modDecide(this.sql, now, d.data)) };
    } catch (e) {
      const biz = business(e);
      if (!biz) throw e;
      return biz;
    }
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
        const pid = pidFor(this.sql, uid);
        applyTarnish(this.sql, this.book, uid, now, pid);
        const out = handler({ uid, pid, now, player, pre, sql: this.sql, book: this.book }, action);
        const res: ActResult = { status: 200, body: out as Json };
        this.writeLog(uid, key, reqHash, res, now);
        if (countsAsActivity(action.type, out)) {
          this.sql.exec("INSERT OR IGNORE INTO activity (uid, day) VALUES (?, ?)", uid, utcDay(now));
        }
        return res;
      });
    } catch (e) {
      const biz = business(e);
      if (!biz) throw e;
      if (TRANSIENT.has((biz.body as { error: string }).error)) return biz;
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

  /**
   * Everything the app shows, in one call: applies tarnish, records a witness
   * during a live window and the day the player was seen. Weather failures
   * degrade (jars: null) instead of failing.
   */
  async sync(uid: string, now: number, opts: SyncOpts = {}): Promise<SyncResponse> {
    const before = readPlayer(this.sql, uid);
    const nowHour = Math.floor(now / HOUR_MS) * HOUR_MS;
    let hours: WeatherHour[] | null = null;
    let cur: WeatherType | null = null;
    let forecast: WeatherHour[] = [];
    if (before) {
      try {
        [hours, cur, forecast] = await Promise.all([
          this.feeds.hours(before.city, nowHour - 26 * HOUR_MS, nowHour + HOUR_MS),
          this.feeds.currentType(before.city, now),
          this.feeds.forecast(before.city, now),
        ]);
      } catch {
        hours = null;
        cur = null;
        forecast = [];
      }
    }
    const pid = pidOf(this.sql, uid);
    const p = this.storage.transactionSync(() => {
      if (pid) applyTarnish(this.sql, this.book, uid, now, pid);
      const q = readPlayer(this.sql, uid);
      if (q && q.city === before?.city) {
        if (cur && cur !== "none" && isLive(MATERIAL_OF[cur]) && now >= q.packing_until) {
          this.sql.exec("INSERT OR IGNORE INTO witness (uid, hour, type) VALUES (?, ?, ?)", uid, nowHour, cur);
        }
        if (q.last_seen_day !== utcDay(now)) this.sql.exec("UPDATE player SET last_seen_day = ? WHERE uid = ?", utcDay(now), uid);
      }
      return q;
    });

    const balances: Record<string, number> = {};
    if (pid) for (const b of this.book.ledger.balancesOf(pid)) if (b.kind === "player") balances[b.assetId] = b.amount;
    let jars: SyncResponse["jars"] = null;
    let draw: SyncResponse["draw"] = { available: false, day: null, grants: [] };
    let today: SyncResponse["today"] = { harvested: [], drew: false };
    let dayOnPlanet: number | null = null;
    let campUtcOffsetMin: number | null = null;
    if (p) {
      const city = cityById(p.city);
      const day = localDay(city.tz, now);
      campUtcOffsetMin = utcOffsetMin(city.tz, now);
      dayOnPlanet = Math.round((Date.parse(day) - Date.parse(localDay(city.tz, p.created_at))) / DAY_MS) + 1;
      today = {
        harvested: this.sql
          .exec<{ asset: Grant["asset"]; amount: number }>("SELECT asset, amount FROM harvest_log WHERE uid = ? AND day = ? ORDER BY asset", uid, day)
          .toArray()
          .map((r) => ({ asset: r.asset, amount: Number(r.amount) })),
        drew: p.last_draw_day === day,
      };
      draw = { available: canDraw(p, day, now), day, grants: drawGrants(city, now) };
      if (hours && p.city === before?.city) {
        const witnesses = readWitnesses(this.sql, uid, nowHour - 48 * HOUR_MS);
        const pend = pendingJars(p, hours, witnesses, now);
        jars = { from: pend.from, to: pend.to, grants: pend.grants, witnessedNow: witnesses.some((w) => w.hour === nowHour) };
      }
    }
    // Every read is synchronous and happens before the one await (hashing the finder handles).
    const atlasRows = atlasView(this.sql, uid, pid, this.approved, this.naming);
    const out: SyncResponse = {
      serverTime: now,
      attribution: MET_ATTRIBUTION,
      cities: CITIES.map((c) => ({ id: c.id, name: c.name })),
      player: { ...playerView(p, p && pid ? accountCode(pid) : null), dayOnPlanet, campUtcOffsetMin },
      forecast,
      today,
      balances,
      jars,
      draw,
      weather: { current: cur, windows: hours ? detectWindows(hours.filter((h) => h.start >= nowHour - 24 * HOUR_MS)) : [] },
      fog: fogView(this.sql, uid, now),
      crafts: activeCrafts(this.sql, uid),
      surveys: unsoldSurveys(this.sql, uid),
      patrons: patronsView(this.sql, uid, now),
      discovery: discoveryView(this.sql, uid, pid, p, now, this.approved),
      map: mapView(this.sql, uid),
      atlas: [],
      moderator: opts.moderator === true,
    };
    out.atlas = await fillHandles(atlasRows, opts.atlasSalt);
    return out;
  }

  /**
   * Deletes everything that links the account to the person: balances are
   * burned to sink_deleted (the hash-chained journal stays, under a pseudonym
   * that no longer resolves), game rows go, sold surveys keep only the pseudonym.
   */
  deleteAccount(uid: string, now: number): void {
    this.storage.transactionSync(() => {
      const pid = pidOf(this.sql, uid);
      if (pid) {
        const grants = this.book.ledger
          .balancesOf(pid)
          .filter((b) => b.kind === "player" && b.amount > 0)
          .map((b) => ({ asset: b.assetId as Grant["asset"], amount: b.amount }));
        if (grants.length) this.book.burn(pid, grants, "deleted", `delete:${pid}:${crypto.randomUUID()}`, "account_delete", { at: now });
        this.sql.exec("UPDATE survey SET uid = ? WHERE uid = ? AND sold_to IS NOT NULL", pid, uid);
        // 1D (D10): approved names stay, unlinked ("eski bir kâşif"); pending/rejected names and reports go.
        this.sql.exec("DELETE FROM report WHERE reporter_pid = ?", pid);
        this.sql.exec("DELETE FROM report WHERE target_type = 'name' AND target_id IN (SELECT id FROM species_name WHERE proposer_pid = ? AND status != 'approved')", pid);
        this.sql.exec("UPDATE species_claim SET name_id = NULL WHERE name_id IN (SELECT id FROM species_name WHERE proposer_pid = ? AND status != 'approved')", pid);
        this.sql.exec("DELETE FROM species_name WHERE proposer_pid = ? AND status != 'approved'", pid);
        this.sql.exec("UPDATE species_name SET proposer_pid = NULL WHERE proposer_pid = ?", pid);
        this.sql.exec("UPDATE species_claim SET first_pid = NULL WHERE first_pid = ?", pid);
      }
      for (const t of ["player", "activity", "action_log", "witness", "fog_lot", "craft", "survey", "harvest_log", "field_find", "pseudonym"]) this.sql.exec(`DELETE FROM ${t} WHERE uid = ?`, uid);
    });
  }

  /** Web deletion: the 16-hex account code from Settings. Unknown codes do nothing. */
  deleteByCode(code: string, now: number): void {
    const uid = uidByCode(this.sql, code);
    if (uid) this.deleteAccount(uid, now);
  }
}

function business(e: unknown): ActResult | null {
  if (e instanceof GameError) return err(e.status, e.code);
  if (e instanceof LedgerError && e.code === "INSUFFICIENT_FUNDS") return err(409, "INSUFFICIENT_FUNDS");
  return null;
}
