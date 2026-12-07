# Faz 1A — Gök hasadı ve ekonomi çekirdeği (sunucu) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player picks a camp city; real MET weather at that city fills their Sky Jars hour by hour; they claim jars and a daily Steady Draw into the double-entry ledger, craft a Fog Flask, protect Fog Silver from tarnish, and sell surveys to two patrons (S£, A€) whose prices follow a demand curve — all server-authoritative behind `/v1/sync` and `/v1/act`.

**Architecture:** Everything stays in the existing Worker. `FeedsDO` gains an hourly weather history (`weather_hour`) and a cron trigger. `EconomyDO` gains a game layer (`server/src/game/*`): one config file, pure formula modules, and SQLite tables for player state, fog lots, crafts, surveys and sales. Every game action runs in ONE `transactionSync` that re-reads state, updates game tables and calls the ledger's new no-transaction `applyTransfer`. The Worker talks to both DOs through typed DO RPC; `EconomyDO` reads weather from `FeedsDO` (an injectable `FeedsSource`) before opening its transaction.

**Tech Stack:** as Phase 0 — TypeScript strict, Hono 4, zod 4, Workers + Durable Objects (SQLite), vitest 4 + @cloudflare/vitest-plugin, fast-check 4; new dev deps `yaml`, `@cfworker/json-schema` (contract test).

**Spec:** `docs/design/00-onayli-plan.md` §2.2, §5.1, §7.1–7.2 (binding); numbers from `docs/design/04-oyun-sistemleri.md` §1.2, §2.1–2.4, §2.9–2.10. Roadmap: `docs/superpowers/plans/2026-12-07-faz1-yol-haritasi.md`. Pre-execution review: workflow `wf_5f312fa6-dad` (2 lenses, all Critical/Important folded in below).

## Global Constraints

- Phase 0 constraints all still hold (zero cost, integer amounts, one `transactionSync` per economic mutation with no `await` inside, ≤10 ms CPU, MET rules, secrets never committed).
- Amount scales (ledger `scale` = units per displayed unit): materials `1000` (milli), currencies `100` (minor), `fog_flask` `1`.
- **Live materials in 1A: `fog_silver`, `rain_glass`, `star_salt` only** (§5.1 "sis, yağmur, açık gece canlı"). The other three are defined as assets but yield 0 and never appear in draw/rotation until their sinks (fray) and percentile thresholds land in Phase 2.
- Yield per window-hour = `B_m × clamp((F_ref / F_local)^0.6, 0.5, 4.0) × cityScale`; witness +20 % on the whole witnessed window; jars hold 24 h; `F_local`/`F_ref` per calendar month.
- City value budget: `cityScale(city, month)` makes each city's expected monthly value equal the target (3,000 SVU) → always inside 85–115 %.
- Steady Draw: 2 units each of the city's two (live) signature materials + 1 unit of a weekly rotating live material.
- Fog Silver tarnishes 2 %/day after 7 days unless in a Fog Flask; Flask = 3 Fog Silver + 1 Rain Glass, 30 min, holds 20, protects 30 days.
- Patron price = `base × clamp((target_7d / actual_7d)^0.5, 0.6, 1.5)`, specialty +30 %; S£ base 12.00, A€ base 14.00; ≤15 patron sales/account/UTC day; per-patron daily budget; demand scales with **economically active** players only.
- Relocation once per 30 days, 72 h packing (no harvest).
- Ledger idempotency keys use `uk = sha256(uid).hex.slice(0,32)`, never the raw uid (128-char limit). Postings with amount 0 are never emitted.
- The client sends only intents; the server builds every posting from the verified uid.
- All tunables live in `content/economy/v1.json`, validated by zod; server CI runs on `server/**` **and** `content/economy/**`.
- App Check app-id pinning (4th Phase-0 leftover) moves to 1B, where the Android app is registered in Firebase.

## Review Focus

1. Parallel requests: 50 same-key `claim_jars` + 10 different-key claims → one grant, one `action_log` row, fog lots == ledger (Task 5/6 `act.concurrency.test.ts`).
2. FeedsDO unreachable during a claim → `503 FEEDS_UNAVAILABLE`, nothing granted, state unchanged; during sync → 200 with `jars: null` (Tasks 6, 10).
3. Relocation with full jars / across time zones → old jars claimed first, packing yields nothing, no second draw for an already-claimed local day (Tasks 6, 7).
4. Fog lots drifting from the ledger, or active players escaping tarnish by syncing often (Task 8 property + `6-hourly sync burns same as one sync`).
5. Sybil/idle accounts inflating patron prices or budget; budget overspend under many sellers (Task 9).

---

### Task 1: Phase 0 leftovers — JWKS 503, MET empty-cache backoff, hourly cron, typed RPC

**Files:**
- Modify: `server/src/env.ts`, `server/src/index.ts`, `server/src/auth/verify.ts`, `server/src/feeds/met.ts`, `server/src/feeds/feeds-do.ts`, `server/wrangler.jsonc`, `.github/workflows/server.yml`
- Test: `server/test/auth/verify.test.ts`, `server/test/feeds/met.test.ts`, `server/test/feeds/feeds-do.test.ts`

**Interfaces:**
- Produces:
  - `Env.ECONOMY: DurableObjectNamespace<EconomyDO>`, `Env.FEEDS: DurableObjectNamespace<FeedsDO>` (type-only imports); RPC args/returns are plain objects
  - `class KeysUnavailableError extends Error` (auth); middleware maps it to `503 {"error":"auth_unavailable"}`
  - `met_cache.body` nullable (`body TEXT`, no deployed data exists yet) + `CacheEntry.body: string | null`; a `null` body is a backoff placeholder; `read()`, `weather()` return `null` for it
  - `export default { fetch, scheduled }`; `scheduled` calls `FEEDS.get(idFromName("feeds")).refreshAll()` (no args)

- [ ] **Step 1: Failing tests**
  - `verify.test.ts` › `jwks fetch failure → 503` (injected `idJwks` rejects with `TypeError("network")` → `POST /v1/sync` 503 `auth_unavailable`); › `unknown kid still 401` (jose `JWKSNoMatchingKey` stays 401).
  - `feeds-do.test.ts` › `empty cache + MET down backs off (persisted)`: through `FeedsDO.refresh` with a failing fetch at `t`, then again at `t + 1 min` → exactly **1** fetch total, `weather()` returns `null`; at `t + 6 min` a second fetch happens.
  - `feeds-do.test.ts` › `scheduled handler refreshes all cities`.
- [ ] **Step 2:** `npx vitest run test/auth test/feeds` → new tests FAIL.
- [ ] **Step 3: Implement.** In both verify functions wrap the injected key getter: errors other than `JWKSNoMatchingKey`/signature failures → `KeysUnavailableError`; rethrow it before the generic `catch → AuthError`. `wrangler.jsonc`: `"triggers": { "crons": ["2 * * * *"] }` (alarm stays as backup). `server.yml` paths add `content/economy/**`.
- [ ] **Step 4:** `npx tsc --noEmit && npx vitest run` → all PASS.
- [ ] **Step 5:** `git commit -m "fix(server): JWKS kesintisinde 503, boş önbellekte MET bekleme, saatlik cron, tipli RPC"`

### Task 2: Economy config and the city list

**Files:**
- Create: `content/economy/v1.json`, `server/src/game/config.ts`, `server/src/game/value.ts`
- Modify: `server/src/feeds/cities.ts`, `server/test/feeds/met.test.ts`, `server/test/routes/sync.test.ts`, `server/test/feeds/feeds-do.test.ts` (derive expectations from `CITIES`, no hard-coded 3)
- Test: `server/test/game/config.test.ts`

**Interfaces:**
- Produces:
  - `type MaterialId = "fog_silver" | "rain_glass" | "sun_amber" | "frost_quartz" | "wind_thread" | "star_salt"`; `LIVE_MATERIALS = ["fog_silver","rain_glass","star_salt"]`
  - `MATERIAL_OF: Record<Exclude<WeatherType,"none">, MaterialId>` — fog→fog_silver, rain→rain_glass, heat→sun_amber, frost→frost_quartz, wind→wind_thread, clear_night→star_salt
  - `type City = { id: CityId; name: string; lat: number; lon: number; tz: string; signature: [MaterialId, MaterialId]; priorHours: Record<MaterialId, number[]> /* 12 months */ }`
  - `GAME: GameConfig`, `type PatronId = "sterling" | "academy"`, `type SurveyCategory = "species" | "map" | "route" | "botanical"`
  - `value.ts`: `fRef(material, month): number` (median of `priorHours[m][month]` over cities), `rarityFactor(fRef, fLocal)` = `clamp((fRef/fLocal)^0.6, 0.5, 4.0)`, `fLocal = 0` → `4.0`, `expectedSvu(city, month): number` = Σ_live `priorHours×baseMilliPerHour/1000×rarity×svuPerUnit` + 30 × draw units × `svuPerUnit`, `cityScale(city, month) = targetMonthlySvu / expectedSvu` (yield part only: draw is fixed, so solve `scale` for the harvest share)
- [ ] **Step 1: Failing tests** (`config.test.ts`): `v1.json parses`; `every tz valid for Intl`; `signatures are distinct live materials`; `ids unique, /^[a-z]{3}$/`; `≤4 decimal coordinates`; `priorHours has 12 months per material`; `every city and month: scaled expected value within 85–115 % of 3000 SVU` (after `cityScale`, recomputed with integer per-hour yields).
- [ ] **Step 2:** `npx vitest run test/game/config.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `v1.json`:
  - `materials`: each `{ "weather", "baseMilliPerHour": 1000, "svuPerUnit": 10 }`; `"live": ["fog_silver","rain_glass","star_salt"]`
  - `yield`: `{ "alpha": 0.6, "min": 0.5, "max": 4.0, "witnessBonus": 0.2, "jarHours": 24, "targetMonthlySvu": 3000 }`
  - `steadyDraw`: `{ "perSignatureMilli": 2000, "rotatingMilli": 1000 }` (rotation = live list)
  - `tarnish`: `{ "graceDays": 7, "keepBasisPoints": 9800 }`
  - `flask`: `{ "inputs": { "fog_silver": 3000, "rain_glass": 1000 }, "craftMinutes": 30, "capacityMilli": 20000, "protectDays": 30, "maxActiveCrafts": 3 }`
  - `patrons`: `sterling { currency: "sky_sterling", baseMinor: 1200, specialty: ["map","route"] }`, `academy { currency: "academy_euro", baseMinor: 1400, specialty: ["botanical"] }`, `"specialtyPremium": 0.3`
  - `demand`: `{ "exponent": 0.5, "min": 0.6, "max": 1.5, "targetPerActivePlayerWeek": 10, "dailyBudgetFactor": 1.5, "activeMinDays": 2, "activeMinAgeDays": 7 }`
  - `limits`: `{ "dailyPatronSales": 15 }`, `relocation`: `{ "cooldownDays": 30, "packingHours": 72 }`
  - 13 cities: `ist` İstanbul, `ank` Ankara, `izm` İzmir, `ant` Antalya, `brs` Bursa, `trb` Trabzon, `erz` Erzurum, `dyb` Diyarbakır, `kny` Konya (`Europe/Istanbul`); `brg` Bergen (`Europe/Oslo`), `dxb` Dubai (`Asia/Dubai`), `lon` London (`Europe/London`), `sin` Singapore (`Asia/Singapore`). Signatures from live materials by climate (e.g. İstanbul rain+fog, Bergen rain+fog, Dubai star+fog, Erzurum star+fog, Antalya rain+star). `priorHours` are hand-authored monthly priors — ledger note: replaced by measured 90-day `F_local` in Phase 2.
  - Import JSON relatively from `server/src/game/config.ts` (`../../../content/economy/v1.json`); if vitest refuses the path, add `server.fs.allow: [".."]` to `vitest.config.ts`.
- [ ] **Step 4:** Run → PASS; full suite green (updated old tests).
- [ ] **Step 5:** `git commit -m "feat(game): ekonomi yapılandırması v1, 13 şehir, şehir değer bütçesi"`

### Task 3: Weather hour history and windows (FeedsDO)

**Files:**
- Create: `server/src/game/windows.ts`
- Modify: `server/src/feeds/feeds-do.ts`
- Test: `server/test/game/windows.test.ts`, `server/test/feeds/feeds-do.test.ts`

**Interfaces:**
- Produces:
  - `type WeatherHour = { start: number; type: WeatherType }`
  - `detectWindows(hours: WeatherHour[]): { type: Exclude<WeatherType,"none">; start: number; end: number }[]` — maximal runs of one non-`none` type over consecutive hours
  - `FeedsDO.hours(city, from, to): WeatherHour[]` (RPC, ascending, `from ≤ start < to`); `FeedsDO.currentType(city, now): WeatherType | null` — single `weather_hour` lookup for `floor(now/1h)`, never parses MET
  - Table `weather_hour(city, start, type, PRIMARY KEY(city,start))`, pruned after 8 days
- [ ] **Step 1: Failing tests**
  - `windows.test.ts`: `groups consecutive same type`; `missing hour splits a run`; `none never forms a window`.
  - `feeds-do.test.ts` (fixture starts `2026-12-07T13:00Z`): `pass records the current hour` (now `13:20Z` → `hours(ist, 13:00, 14:00)` has one row); `records even when cache is unexpired and no fetch happens`; `records from stale cache during MET outage`; `placeholder cache records nothing`; `later pass in the same hour overwrites`; `rows older than 8 days pruned`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** On every `refreshAll` pass (cron and alarm), after each `refresh`, take the cached body (fresh or stale, not placeholder), classify the step with time `floor(now/1h)` and upsert.
- [ ] **Step 4:** Run → PASS. **Step 5:** `git commit -m "feat(feeds): saatlik hava geçmişi ve pencere tespiti"`

### Task 4: Ledger inside game transactions + the game book

**Files:**
- Modify: `server/src/economy/ledger.ts`
- Create: `server/src/game/book.ts`
- Test: `server/test/economy/ledger.tx.test.ts`, `server/test/game/book.test.ts`

**Interfaces:**
- Produces:
  - `Ledger.applyTransfer(req): TransferResult` (caller's transaction; `transfer` = `transactionSync(() => applyTransfer(req))`); `Ledger.accountFor(ownerType, ownerId, assetId, kind): number` (no transaction; `openAccount` wraps it)
  - `uidKey(uid): string` = first 32 hex chars of sha256(uid)
  - `type Grant = { asset: AssetId; amount: number }`
  - `class Book { bootstrap(): void; mint(uid, grants: Grant[], source: "harvest"|"draw"|"craft", idemKey, kind, meta?): TransferResult | null; burn(uid, grants: Grant[], sink: "craft"|"tarnish", idemKey, kind, meta?): TransferResult | null; pay(uid, patron: PatronId, amountMinor, idemKey, meta?): TransferResult; balance(uid, asset): number }` — **one journal per call** with a posting pair per asset; zero-amount grants dropped; returns `null` when nothing is left to post
  - Assets: six materials (`material`, scale 1000), `fog_flask` (`gear`, 1), `sky_sterling`, `academy_euro` (`currency`, 100). System owners: `harvest`, `draw`, `craft` (faucet), `sink_craft`, `sink_tarnish` (sink), `patron_sterling`, `patron_academy` (patron)
- [ ] **Step 1: Failing tests**
  - `ledger.tx.test.ts`: `applyTransfer rolls back with the caller`; existing 6 property tests untouched and green.
  - `book.test.ts`: `bootstrap idempotent`; `multi-asset mint under one key is one journal, replay returns applied:false`; `zero grants are dropped, all-zero returns null`; `burn beyond balance → INSUFFICIENT_FUNDS`; `pay moves currency from the patron`; `128-char uid works` (keys stay ≤128).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** `git commit -m "refactor(economy): işlem içi defter kaydı ve çok varlıklı hesap defteri"`

### Task 5: Player state, `/v1/act` with safe idempotency, city selection

**Files:**
- Create: `server/src/game/schema.ts`, `server/src/game/actions.ts`, `server/src/game/player.ts`, `server/src/game/feeds-source.ts`, `server/src/routes/act.ts`
- Modify: `server/src/economy/economy-do.ts`, `server/src/index.ts`, `server/src/routes/sync.ts`
- Test: `server/test/game/player.test.ts`, `server/test/routes/act.test.ts`, `server/test/game/act.concurrency.test.ts`

**Interfaces:**
- Consumes: `Book`, `CITIES`, `GAME`, `FeedsDO.hours/currentType`.
- Produces:
  - Tables: `player(uid PK, created_at, city, city_set_at, packing_until, last_claim_hour, last_draw_day, last_seen_day)`, `activity(uid, day, PRIMARY KEY(uid,day))` (written by every successful economic action), `action_log(uid, key, req_hash, status, response, PRIMARY KEY(uid,key))`
  - `ActionSchema` (zod discriminated union on `type`): `set_city {city}`, `claim_jars {}`, `claim_draw {}`, `craft_start {recipe:"fog_flask"}`, `craft_collect {craftId}`, `flask_store {}`, `sell_survey {surveyId, patron}`; handlers not yet implemented → `400 INVALID_REQUEST`
  - `class GameError extends Error { code; status }` — business outcomes
  - `type FeedsSource = { hours(city, from, to): Promise<WeatherHour[]>; currentType(city, now): Promise<WeatherType | null> }`; default = FeedsDO RPC; `EconomyDO.setFeedsSourceForTest(src)`
  - `EconomyDO.act(uid, key, body, now = Date.now()): Promise<{ status: number; body: unknown }>`
  - `POST /v1/act`: `Idempotency-Key` `/^[0-9a-f-]{36}$/i`, body ≤ 4 KB
  - Errors `{ "error": CODE }`: `INVALID_REQUEST` 400, `CITY_NOT_SET` 409, `RELOCATION_COOLDOWN` 409, `IDEMPOTENCY_CONFLICT` 409, `RETRY` 409, `FEEDS_UNAVAILABLE` 503
- **The act algorithm (binding):**
  1. Validate body; `reqHash = sha256(canonicalJson(body))`.
  2. Read `action_log`: hit with same hash → replay stored `{status, response}`; different hash → 409 `IDEMPOTENCY_CONFLICT`.
  3. Read player city as a *hint*; `await` the FeedsSource for what the action needs (hours for the hint city and, for relocation, the old city).
  4. `transactionSync`: re-check `action_log` (step 2 rules); re-read `player`; if its city ≠ hint city → 409 `RETRY` (not logged); run `applyTarnish` + handler using only re-read state; side effects that depend on a mint (fog lots, `last_claim_hour`) happen only when the mint returned `applied: true`; insert `action_log` (2xx); insert `activity`.
  5. If the handler threw `GameError`/`LedgerError`: the transaction rolled back; open a second `transactionSync` that re-checks `action_log` and stores the 409/404 response, then return it.
- [ ] **Step 1: Failing tests**
  - `act.test.ts`: `missing Idempotency-Key → 400`; `body over 4 KB → 413`; `unknown action → 400`; `replays stored response`; `same key different body → 409`; `replayed 409 returns same body with no state change` (use `RELOCATION_COOLDOWN`).
  - `player.test.ts`: `first set_city starts harvest now` (`last_claim_hour = floor(now)`, `created_at` set); `relocation inside 30 days → RELOCATION_COOLDOWN`; `relocation after 30 days sets packing_until = now + 72 h`; `unknown city → 400`.
  - `act.concurrency.test.ts`: `50 parallel same-key set_city → one effect, one action_log row, all 50 bodies equal` (claim variant added in Task 6).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; `/v1/sync` calls `EconomyDO.sync(uid)` over RPC (Phase-0 body shape until Task 10).
- [ ] **Step 4:** Run → PASS; full suite green.
- [ ] **Step 5:** `git commit -m "feat(game): oyuncu durumu, güvenli /v1/act, şehir seçimi ve taşınma"`

### Task 6: Sky Jars — yield, witness bonus, claim

**Files:**
- Create: `server/src/game/yield.ts`, `server/src/game/jars.ts`
- Modify: `server/src/game/actions.ts`, `server/src/economy/economy-do.ts`, `server/test/game/act.concurrency.test.ts`
- Test: `server/test/game/yield.test.ts`, `server/test/game/jars.test.ts`

**Interfaces:**
- Produces:
  - uses `rarityFactor`, `fRef`, `cityScale` from `value.ts` (Task 2): `rarityFactor = clamp((fRef/fLocal)^0.6, 0.5, 4.0)`, `fLocal = 0` → `4.0`
  - `hourYieldMilli(city, type, startMs, witnessed): number` = `floor(baseMilliPerHour × rarity(month) × cityScale(city, month) × (witnessed ? 1.2 : 1))`; `0` for `none` and non-live materials; month from the hour start in the city tz
  - Table `witness(uid, hour, type, PRIMARY KEY(uid,hour))`; `EconomyDO.sync` inserts `(uid, floor(now), type)` when `currentType` ≠ `none`, the material is live and the player is not packing
  - `pendingJars(player, hours, witnesses, now) → { from, to, grants: Grant[] }` — `from = max(last_claim_hour, packing_until, to − 24 h)`; `to = min(floor(now), latestRecordedHourStart + 1h)` (a late-written hour is never skipped); counts hours in `[from, to)`; a window (from `detectWindows`) pays 1.2× on **all** its hours if any of them is witnessed with the same type
  - Action `claim_jars` → `{ grants, from, to }`; one `Book.mint` keyed `jar:{uk}:{to}`; sets `last_claim_hour = to` only if applied; fog grant → `addFog` (Task 8 table created here)
  - `set_city` on relocation claims the old city's pending jars inside the same transaction (old-city hours fetched in act step 3)
- [ ] **Step 1: Failing tests**
  - `yield.test.ts`: `rarity clamps` (`(10,1)=4.0`, `(1,100)=0.5`, `(10,10)=1`); `inside the clamp, 10× frequency gives 10^0.4× output` (fLocal `0.2·fRef` vs `2·fRef`, ratio within 1 %); `beyond the clamp a 10× city gets exactly 5×`; `non-live material yields 0`.
  - `jars.test.ts`: `only completed hours count`; `jar caps at 24 h`; `second claim in same hour grants nothing`; `fog and rain hours in one claim → one journal, both balances`; `witnessed 3-hour fog window pays 1.2× on all 3 hours`; `packing hours yield nothing`; `missing late hour is claimed next time`; `feeds down leaves state untouched` (503); `relocation claims old jars first`.
  - `act.concurrency.test.ts` += `50 same-key + 10 different-key parallel claim_jars → one grant, lots == ledger`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** `git commit -m "feat(game): gök kavanozları, iklim dengeleme ve tanık bonusu"`

### Task 7: Steady Draw

**Files:** Create `server/src/game/draw.ts`; Modify `server/src/game/actions.ts`; Test `server/test/game/draw.test.ts`

**Interfaces:**
- Produces: `localDay(tz, now): string` (`en-CA` `YYYY-MM-DD`); `rotatingMaterial(now, signature): MaterialId` — `live[weekIndex % live.length]`, `weekIndex = floor((utcDayNumber + 3) / 7)`, skipping signature materials (with 3 live materials and 2 signatures the rotation is the remaining one — documented ruling: rotation becomes meaningful when all six are live); `drawGrants(city): Grant[]`; action `claim_draw` → `{ grants, day }`; allowed only when `localDay > last_draw_day` (string compare), else `409 DRAW_ALREADY_CLAIMED`; key `draw:{uk}:{day}`
- [ ] **Step 1: Failing tests**: `grants 2+2 signature + 1 rotating, all three balances`; `second claim same local day → 409`; `Istanbul new day at 21:00Z allows a claim`; `missed days do not accumulate`; `relocating Istanbul → London near midnight gives no second draw for the same day`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** `git commit -m "feat(game): sabit çekim"`

### Task 8: Fog lots, tarnish, Fog Flask craft and storage

**Files:** Create `server/src/game/fog.ts`, `server/src/game/craft.ts`; Modify `server/src/game/actions.ts`, `jars.ts`, `draw.ts`; Test `server/test/game/fog.test.ts`, `fog.property.test.ts`, `craft.test.ts`

**Interfaces:**
- Produces:
  - `fog_lot(id INTEGER PK, uid, acquired_at, amount, protected_until DEFAULT 0, decayed_through DEFAULT 0)`; `craft(id TEXT PK, uid, recipe, ready_at, collected DEFAULT 0)`
  - `addFog(uid, amount, now)`; `spendFog(uid, amount)` (unprotected oldest first, then protected oldest; splits lots)
  - `applyTarnish(uid, now): number` — per lot: `start = max(acquired_at + 7 d, protected_until, decayed_through)`; skip if `now < protected_until`; `days = floor((now − start) / 1 d)`; if `days ≥ 1`: repeat `days` times `amount = floor(amount × 9800 / 10000)` (integers), `decayed_through = start + days × 1 d`; days = 0 → unchanged. Total burned → one `Book.burn(..., "tarnish")` with key `tarnish:{uk}:{crypto.randomUUID()}` (request idempotency comes from `action_log`; sync-time tarnish is deterministic state, so a lost burn is recomputed next time); burned 0 → no journal
  - Actions: `craft_start {recipe:"fog_flask"}` → one `burn` of fog 3000 + rain 1000 (fog via `spendFog`), craft row `ready_at = now + 30 min` → `{ craftId, readyAt }`; `409 CRAFT_QUEUE_FULL` at 3 uncollected; `409 INSUFFICIENT_FUNDS`. `craft_collect {craftId}` → mint 1 `fog_flask`; `409 CRAFT_NOT_READY`; `404 UNKNOWN_CRAFT` (also for another player's). `flask_store {}` → burn 1 flask, protect up to 20 000 milli of the oldest unprotected fog until `now + 30 d` → `{ protectedMilli, until }`; `409 NO_FLASK`; `409 NOTHING_TO_PROTECT`
- [ ] **Step 1: Failing tests**
  - `fog.test.ts`: `no tarnish in first 7 days`; `day 9 lot keeps floor(floor(x·0.98)·0.98)`; `6-hourly sync for 10 days burns the same as one sync at day 10`; `protected lot does not tarnish, resumes right after 30 days`; `spend takes unprotected oldest first`.
  - `fog.property.test.ts` › `lots equal ledger` (200 runs: random add/spend/tarnish-at-time/flask_store → `Σ fog_lot.amount == ledger fog_silver`, no negative lot).
  - `craft.test.ts`: `burns 3 fog + 1 rain in one journal, collect after 30 min`; `early collect → CRAFT_NOT_READY`; `fourth concurrent craft → CRAFT_QUEUE_FULL`; `another player's craft → UNKNOWN_CRAFT`; `flask_store protects at most 20 units`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** `git commit -m "feat(game): sis gümüşü kararması, sis şişesi zanaati ve saklama"`

### Task 9: Surveys and the two patrons

**Files:** Create `server/src/game/patrons.ts`, `server/src/game/surveys.ts`; Modify `server/src/game/actions.ts`; Test `server/test/game/patrons.test.ts`, `patrons.property.test.ts`

**Interfaces:**
- Produces:
  - `survey(id TEXT PK, uid, category, created_at, sold_to NULL, sold_at NULL, price_minor NULL)`; `grantSurvey(uid, category, now): string` (internal; discovery calls it in 1D)
  - `activePlayers7d(now)` = players with `created_at ≤ now − 7 d` and `activity` rows on ≥ 2 distinct days in the trailing 7 days; min 1. Sync alone never counts.
  - `demandFactor(target, actual) = clamp((target / max(actual,1))^0.5, 0.6, 1.5)`; `target = 10 × activePlayers7d`; `actual` = this patron's sales in trailing 7 days
  - `quote(patron, category, now) = floor(baseMinor × demandFactor × (specialty ? 1.3 : 1))`
  - Daily budget (UTC day) = `floor(baseMinor × 1.5 × target / 7)`
  - Action `sell_survey {surveyId, patron}` → `{ priceMinor, currency }`; `pay` key `sale:{surveyId}`; checks in order: `404 SURVEY_NOT_FOUND` (missing or another player's), `409 SURVEY_ALREADY_SOLD`, `409 DAILY_SALE_CAP` (15/UTC day), `409 PATRON_BUDGET_EXHAUSTED`
- [ ] **Step 1: Failing tests** (seed tables directly to isolate rules): `academy pays +30 % for botanical`; `flooded patron quotes floor(0.6·base)` (seed 50 sold rows in trailing 7 d, assert `quote` only); `a survey sells once`; `16th sale in a day → DAILY_SALE_CAP` (seed ≥ 10 active players so budget covers it); `budget never overspent` (1 active player, many surveys → Σ today's payouts ≤ budget, then `PATRON_BUDGET_EXHAUSTED`); `100 sync-only accounts change neither quote nor budget`; property `price bounded` (200 runs → `0.6·base ≤ price ≤ 1.5·1.3·base`).
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** `git commit -m "feat(game): anketler ve iki patron (talep eğrisi, günlük bütçe, satış sınırı)"`

### Task 10: Full `/v1/sync`, OpenAPI contract

**Files:** Modify `server/src/routes/sync.ts`, `server/src/economy/economy-do.ts`, `server/openapi.yaml`, `docs/g0-sonuclari.md`; Test `server/test/routes/sync.test.ts`, `server/test/routes/contract.test.ts`

**Interfaces:**
- Produces `SyncResponse`:
  ```ts
  type SyncResponse = {
    serverTime: number;
    attribution: "Data from MET Norway";
    cities: { id: CityId; name: string }[];
    player: { city: CityId | null; packingUntil: number | null; relocationAvailableAt: number | null };
    balances: Record<string, number>;
    jars: { from: number; to: number; grants: Grant[]; witnessedNow: boolean } | null;
    draw: { available: boolean; day: string | null; grants: Grant[] };
    weather: { current: WeatherType | null; windows: { type: string; start: number; end: number }[] };
    fog: { protectedMilli: number; tarnishingMilli: number; nextTarnishAt: number | null };
    crafts: { id: string; recipe: "fog_flask"; readyAt: number }[];
    surveys: { id: string; category: SurveyCategory }[];
    patrons: { id: PatronId; currency: string; quotes: Record<SurveyCategory, number>; salesLeftToday: number }[];
  };
  ```
  Sync applies tarnish, records a witness, updates `last_seen_day`; feeds failure → `jars: null`, `weather.current: null`, still 200.
- [ ] **Step 1: Failing tests**: `sync.test.ts` › `new player sees 13 cities and null city`; `pending jar after a fog hour`; `witness recorded once per hour`; `feeds down → 200 with jars null`. `contract.test.ts` › fixed scenario list (sync for new/established player, every action success, every error code) validated against `openapi.yaml` loaded with `import spec from "../../openapi.yaml?raw"`, parsed by `yaml`, checked by `@cfworker/json-schema`.
- [ ] **Step 2–4:** FAIL → implement → `npx tsc --noEmit && npx vitest run` PASS. Add to `docs/g0-sonuclari.md`: "Kurucu kararı (7 Ara 2026): telefon ve Test Lab ölçümleri ertelendi; 1B'nin ilk kurulabilir yapısıyla yapılacak."
- [ ] **Step 5:** `git commit -m "feat(api): tam /v1/sync, OpenAPI sözleşmesi"`

### Task 11: Minimal economy simulation gate + review

**Files:** Create `server/src/sim/sim.ts`, `server/test/sim/economy.sim.test.ts`

**Interfaces:**
- Consumes the same pure functions (`hourYieldMilli`, `drawGrants`, `quote`, `demandFactor`, tarnish step) — no copies.
- Produces `simulate({ days: 90, seed }): { perCityMonthlySvu: Record<CityId, number[]>; fogSinkRatio: number; patronMinorPerActivePerWeek: Record<PatronId, number> }` — deterministic hourly weather from `priorHours` (seeded PRNG), agents: regular (claims twice a day, sells all surveys, crafts flasks when fog > 20), hoarder (never spends fog), sync-only Sybil swarm (×100).
- [ ] **Step 1: Failing test** `economy.sim.test.ts` (seed 1..3): `every city month within 85–115 % of 3000 SVU` (harvest + draw, ±sampling noise tolerance 5 %); `hoarder loses ≥ 20 % of 90-day fog to tarnish`; `Sybil swarm changes patron income per active player by < 1 %`; runtime < 20 s.
- [ ] **Step 2–4:** FAIL → implement → PASS (runs in normal CI; CI already triggers on `content/economy/**`).
- [ ] **Step 5:** `git commit -m "test(econ): asgari ekonomi simülasyonu kapısı"`; push `faz1`, CI green.
- [ ] **Step 6: Independent review** of the whole `faz1` diff — economy + security lenses (plan §7.6). Fix Critical/Important with RED→GREEN tests; minors to the ledger.
