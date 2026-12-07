# Faz 1B — Uygulama kabuğu (ilk kurulabilir oyun) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first build a tester can play: sign in silently, accept the privacy notice, choose a camp city, and over the living scene claim Sky Jars and the Steady Draw, craft and use a Fog Flask, see patrons' quotes, get at most two calm notifications a day, and delete the account in the app or on the web — all against the deployed 1A server.

**Architecture:** The Flutter app gains a thin data layer (`lib/net`: Firebase ID + App Check tokens, `/v1/sync` and `/v1/act` with persisted idempotency keys and an offline queue), hand-written models matching `server/openapi.yaml` (shared JSON fixtures validated by both sides), a Riverpod `GameController`, and screens over the existing `SceneView`. The server gets what clients need (random per-player pseudonyms for the ledger, account deletion in-app and on the web, onboarding grace, activity rule, fail-closed App Check app pinning, rate limits) and is deployed to Cloudflare's free Workers plan by a manual CI workflow.

**Tech Stack:** Flutter 3.50 / Dart 3.13 (CI only); flutter_riverpod ^3, http, uuid, shared_preferences, firebase_core, firebase_auth, firebase_app_check (a version with `AndroidDebugProvider(debugToken:)`), firebase_crashlytics, flutter_local_notifications, timezone, flutter_timezone, flutter_localizations + intl (`any`) with gen-l10n. Server as 1A plus the Workers rate-limit binding; dev deps unchanged.

**Spec:** `docs/design/00-onayli-plan.md` §2.4, §4.1, §4.2, §4.6, §5.1; `content/art/art-bible.md` (UI layer). Roadmap: `docs/superpowers/plans/2026-12-07-faz1-yol-haritasi.md`. Contract: `server/openapi.yaml`. Pre-execution review: workflow `wf_7b9fc8e2-ccb` (all Critical/Important folded in).

## Global Constraints

- Zero cost: Workers Free, Firebase Spark, GitHub Free. Play Integrity needs a Play Console link → deferred to 1F; 1B tester builds use the App Check **debug** provider with one registered token.
- No local Flutter: app tests and builds run in GitHub Actions; device checks over adb when the founder's phone is connected. `flutter create` regenerates `android/` in CI, so every native change goes through `tool/patch_android.py` (idempotent, with a CI grep assertion).
- Client sends intents only; every currency shows "oyun birimi, nakit değeri yok" / "in-game unit, no cash value".
- Notifications (spec §2.4): ≤ 2 per local day, quiet hours 22:00–08:00, no loss/streak/guilt/countdown wording. Şafak is scheduled at **08:00** (07:30 in §2.1 falls inside the §2.4 quiet hours; the hard limit wins — ruling, told to the founder). Kamp Ateşi 20:30. Inexact scheduling only (no exact-alarm permission). Permission is requested only when the user turns notifications on.
- Privacy: only the city id leaves the device; no analytics SDK; Crashlytics collection is **off until the privacy notice is accepted**, never `setUserIdentifier`; the ledger stores a random per-player pseudonym (`pid`), and deleting the `pseudonym` row on account deletion makes the immutable ledger unlinkable (crypto-shredding).
- Secrets only in GitHub Secrets / git-ignored files. The App Check debug token goes **only** into the `TESTER` build job and artifact; the release build must not contain it (CI assertion). If a tester APK leaks, rotate the token in the console.
- Fonts: Fraunces, Manrope, Caveat (SIL OFL) bundled as variable fonts with plain file names; weights via `fontVariations` (`wght`, and `opsz` for Fraunces); provenance recorded.
- TR/EN text via ARB (`package:gokdiyar/l10n/app_localizations.dart`, no synthetic package). Turkish upper/lower case only through `trUpper`/`trLower`.
- Founder-account or publishing steps (Cloudflare token, first deploy, Firebase console changes, font download) stop and ask first.

## Review Focus

1. Network drop or `409 RETRY` mid-claim → the queued intent is retried with the **same** Idempotency-Key and grants once (Task 5 `retry reuses the key`, `RETRY keeps the intent`).
2. App killed with intents queued → they survive restart and flush in order (Task 5 `queue survives restart`).
3. Token expiry / App Check failure → one silent refresh, then a calm offline banner, never a loop or crash (Task 5 `401 refreshes once`).
4. Wrong first city → exactly one free change in 24 h; no extra Steady Draw by hopping time zones (Task 1 tests).
5. Notifications across DST / zone changes → never in quiet hours, ≤ 2 per local day, rescheduled on start/resume in the device zone (Task 9).

---

### Task 1: Server changes the clients need

**Files:** Modify `server/src/game/book.ts`, `game.ts`, `player.ts`, `draw.ts`, `schema.ts`, `server/src/index.ts`, `server/src/env.ts`, `server/wrangler.jsonc`, `server/openapi.yaml`, `.github/workflows/server.yml`; Create `server/src/game/pseudonym.ts`, `server/src/routes/account.ts`; Test `server/test/game/privacy.test.ts`, `server/test/routes/account.test.ts`, `server/test/game/player.test.ts`, `server/test/game/draw.test.ts`, `server/test/game/patrons.cost.test.ts`, `server/test/auth/verify.test.ts`, `server/test/routes/ratelimit.test.ts`

**Interfaces:**
- `pseudonym(uid TEXT PK, pid TEXT UNIQUE)`; `pidFor(sql, uid): string` (random 128-bit hex, created on first use); `Book` takes the pid as ledger owner/actor and in idem keys (replaces `uidKey`). Game tables keep `uid` only while the account exists. Sold `survey.uid` is rewritten to the pid on deletion.
- `accountCode(pid) = pid.slice(0, 16)` (64 bits) shown in Settings for web deletion.
- `deleteAccount(uid, now)`: one transaction — burns every non-zero player balance to `sink_deleted` with key `delete:${pid}:${crypto.randomUUID()}` (skipped when all zero), deletes `player`, `activity`, `action_log`, `witness`, `fog_lot`, `craft`, unsold `survey`, re-labels sold surveys to the pid, deletes the `pseudonym` row. Idempotent.
- Routes: `DELETE /v1/account` → 204; `POST /web/hesap-sil {code}` (no auth; rate-limited per IP; constant-time lookup by code prefix; 204 whether or not it matched); static `GET /gizlilik`, `GET /hesap-sil` (TR/EN HTML, no external resources).
- Onboarding grace: exactly **one** free city change within 24 h of the first choice (`player.free_change_used`); after that the 30-day rule. Steady Draw also requires ≥ 20 h since `player.last_draw_at` (UTC), so a time-zone hop cannot yield a second draw.
- Activity (demand) only for `claim_jars` that minted, `craft_start`, `craft_collect`, `flask_store`, `sell_survey`.
- App Check pinning: `ALLOWED_APP_IDS` = Firebase `mobilesdk_app_id` values (`1:423665555857:android:…`). Empty → allowed only when `ENV === "dev"`; otherwise `/v1/*` returns `503 {"error":"misconfigured"}` (fail closed).
- Rate limits (Workers `ratelimits` binding, free): `/v1/*` 30 req/min per uid; `/web/hesap-sil` 5/min per IP → `429 {"error":"RATE_LIMITED"}`.
- Remove the unused D1 `DB` binding until a phase needs it (no placeholder id deploys).
- `server.yml` paths += `apps/gokdiyar/test/fixtures/**`.
- [ ] **Step 1: Failing tests** — `privacy.test.ts`: `no raw uid anywhere in ledger tables` (account.owner_id, journal.actor, journal.idem_key); `after deletion nothing links the uid to the ledger`. `account.test.ts`: `delete zeroes balances and removes game rows`; `delete twice → 204`; `play again with the same uid then delete again → 204, balances 0`; `web code deletes the right account; wrong code → 204, nothing deleted`. `player.test.ts`: `one free change within 24 h`; `second change in 24 h → RELOCATION_COOLDOWN`. `draw.test.ts`: `draw in İstanbul, free switch to Singapore, claim again → DRAW_ALREADY_CLAIMED`. `patrons.cost.test.ts`: `claim_draw alone never makes a player active`. `verify.test.ts`: `app id not allowed → 401`; `empty list outside dev → 503 misconfigured`. `ratelimit.test.ts`: `31st request in a minute → 429`.
- [ ] **Step 2:** `npx vitest run` → new tests FAIL. **Step 3:** implement (data is test-only so far: no migration of existing ledger rows needed — ruling). **Step 4:** suite green; `openapi.yaml` updated.
- [ ] **Step 5:** `git commit -m "feat(server): takma adlı defter, hesap silme (uygulama + web), tek ücretsiz şehir değişimi, kapalı-güvenli uygulama kimliği, hız sınırı"`

### Task 2: Firebase for Android (founder-confirmed console steps)

**Files:** Create `docs/runbooks/firebase-android.md`; Modify `docs/runbooks/faz0-kurucu.md`

- [ ] **Step 1 (ask first):** in project `gokdiyar-9b365`: add Android app `com.gokdiyar.gokdiyar` (upload key SHA-256 from the keystore); confirm **Authentication → Anonymous** is enabled; App Check → register the Android app with the debug provider and create **one** debug token; do **not** enforce App Check for Authentication. Play Integrity: deferred to 1F (needs Play Console).
- [ ] **Step 2:** secrets `GOOGLE_SERVICES_JSON_BASE64`, `APPCHECK_DEBUG_TOKEN`; the app's `mobilesdk_app_id` → `ALLOWED_APP_IDS` in `wrangler.jsonc`.
- [ ] **Step 3:** runbook (what each console setting is, how to rotate the debug token). `git commit -m "docs: Firebase Android kurulumu"`

### Task 3: Deploy the server (Cloudflare, free plan)

**Files:** Create `.github/workflows/deploy-server.yml`, `docs/runbooks/sunucu-yayini.md`

- [ ] **Step 1 (ask first):** Cloudflare API token scoped to "Workers Scripts: Edit" on the founder's account → GitHub secret `CLOUDFLARE_API_TOKEN` (missing from `gokdiyar-studio`). The founder creates and pastes it.
- [ ] **Step 2:** `deploy-server.yml`: `workflow_dispatch` only, `if: github.ref == 'refs/heads/faz1' || github.ref == 'refs/heads/main'`, `concurrency: deploy-server`; job runs `tsc` + `vitest`, then `npx wrangler deploy` with the token and account id only in that step's env; prints the `workers.dev` URL.
- [ ] **Step 3 (founder OK — it publishes):** run it after Task 2 (so `ALLOWED_APP_IDS` is set). Check: `/health` 200; `/debug/weather` 404; `/v1/sync` without tokens 401; `/gizlilik` 200.
- [ ] **Step 4:** runbook (deploy, `wrangler rollback`, logs). `git commit -m "ci(server): elle tetiklenen Cloudflare yayını"`

### Task 4: Android build plumbing (patch script, tester job)

**Files:** Rename/extend `apps/gokdiyar/tool/patch_android_signing.py` → `tool/patch_android.py`; Modify `.github/workflows/app.yml`; Test `apps/gokdiyar/tool/test_patch_android.py` (runs in CI with python3)

- `patch_android.py` (idempotent): signing config (existing); `settings.gradle.kts` plugins `com.google.gms.google-services` and `com.google.firebase.crashlytics` with pinned versions `apply false`, applied in `app/build.gradle.kts`; `isCoreLibraryDesugaringEnabled = true` + `coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")`; manifest: `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, the plugin's `ScheduledNotificationReceiver` and `ScheduledNotificationBootReceiver`, `<meta-data android:name="firebase_crashlytics_collection_enabled" android:value="false"/>`; keep rules for flutter_local_notifications.
- `app.yml`: write `google-services.json` from the secret; `apk` job (release, no debug define) and `apk-tester` job (`--dart-define=APPCHECK_DEBUG_TOKEN=${{ secrets.APPCHECK_DEBUG_TOKEN }} --dart-define=API_BASE=<worker url>`), artifact `gokdiyar-TESTER-<n>`; assertion: release APK's `libapp.so` does not contain the token string.
- [ ] **Step 1: Failing test:** `test_patch_android.py` runs the script twice on a fixture copy of a fresh `flutter create` android/ tree → every insertion present exactly once.
- [ ] **Step 2–4:** RED in CI → implement → CI green (both APK jobs). **Step 5:** `git commit -m "ci(app): Android yaması (Firebase, bildirimler), test sürümü işi"`

### Task 5: Data layer — tokens, sync/act client, offline queue, models

**Files:** Create `apps/gokdiyar/lib/net/api.dart`, `lib/net/auth.dart`, `lib/net/queue.dart`, `lib/model/sync.dart`, `test/fixtures/sync_established.json`, `test/fixtures/sync_new.json`; Test `test/net_test.dart`, `test/model_test.dart`; Modify `server/test/routes/contract.test.ts`

**Interfaces:**
- `abstract class TokenSource { Future<String> idToken({bool refresh = false}); Future<String> appCheckToken({bool refresh = false}); }` (`FirebaseTokenSource`, test fake)
- `class Api { Api(Uri base, TokenSource t, http.Client c, {Duration timeout = const Duration(seconds: 15)}); Future<SyncState> sync(); Future<ActOutcome> act(Intent i); Future<void> deleteAccount(); }` — 401 → refresh both tokens once and retry; transport errors (`SocketException`, `http.ClientException`, `TimeoutException`), 5xx and 429 → `ApiUnavailable`
- `sealed class ActOutcome` = `ActOk(Map body)` | `ActRefused(String code, int status)` | `ActRetry()` (409 `RETRY`)
- `class Intent { final String key; final Map<String, dynamic> body; }` (uuid v4 created once)
- `class IntentQueue { IntentQueue(SharedPreferences p, Api a); Future<void> enqueue(Map body); Future<List<ActOutcome>> flush(); }` — FIFO, persisted; `ActOk`/`ActRefused` remove; `ActRetry`/`ApiUnavailable` keep with the same key
- `SyncState.fromJson` + typed parts; unknown fields ignored
- Server contract test imports each fixture explicitly: `import est from "../../../apps/gokdiyar/test/fixtures/sync_established.json?raw"` (same for `sync_new`); add `server.fs.allow` in `vitest.config.ts` if needed
- [ ] **Step 1: Failing tests** — model: both fixtures parse, unknown fields ignored. net (`MockClient`, `SharedPreferences.setMockInitialValues({})`): `sends both token headers and Idempotency-Key`; `401 refreshes once`; each transport error → `ApiUnavailable`; `retry reuses the key`; `RETRY keeps the intent`; `queue survives restart`; `refused intent leaves the queue`. Server: fixtures validate against `SyncResponse`.
- [ ] **Step 2–4:** RED (CI) → implement → CI green (app + server). **Step 5:** `git commit -m "feat(app): sunucu istemcisi, belirteçler, çevrimdışı kuyruk"`

### Task 6: Start-up, GameController, fonts, l10n, casing

**Files:** Create `lib/app/bootstrap.dart`, `lib/app/providers.dart`, `lib/app/game_controller.dart`, `lib/format/casing.dart`, `lib/l10n/app_tr.arb`, `lib/l10n/app_en.arb`, `l10n.yaml`, `assets/fonts/{Fraunces,Manrope,Caveat}-Variable.ttf`; Modify `pubspec.yaml` (`flutter: generate: true`), `lib/main.dart`, `content/art/provenance.yaml`; Test `test/game_controller_test.dart`, `test/casing_test.dart`

**Interfaces:** `bootstrap()` — Firebase init; anonymous sign-in if signed out (failure → offline state, no crash); App Check with `AndroidDebugProvider(debugToken: String.fromEnvironment('APPCHECK_DEBUG_TOKEN'))` when that define is non-empty; Crashlytics handlers installed but collection stays off until the notice is accepted. `apiProvider`, `queueProvider` (overridable); `gameProvider = AsyncNotifierProvider<GameController, SyncState>` with `retry: (_, __) => null`; `trUpper(String, Locale)`, `trLower`.
- [ ] **Step 1 (ask first):** download the three variable fonts from `github.com/google/fonts` (OFL folder), rename to plain names, record originals + licence in `provenance.yaml`.
- [ ] **Step 2: Failing tests:** `refresh loads state`; `act then refresh`; `offline act stays queued and shows the offline banner`; `resume syncs at most once per 30 s`; `no automatic retry loop when offline`; `trUpper('istanbul ılık', tr) == 'İSTANBUL ILIK'`, `trLower('İZMİR', tr) == 'izmir'`.
- [ ] **Step 3–4:** implement (TR and EN ARB written separately) → CI green. **Step 5:** `git commit -m "feat(app): açılış, oyun durumu, fontlar, TR/EN metinler"`

### Task 7: Onboarding — privacy notice and camp city

**Files:** Create `lib/screens/onboarding.dart`, `lib/screens/privacy.dart`; Test `test/onboarding_test.dart`

- Notice (versioned): what is stored (anonymous account id, chosen city, game actions), processors and places (Firebase Auth & Crashlytics — Google, Cloudflare Workers), crash reports only after acceptance, no location / ads / analytics, MET attribution, how to delete (app + web page + account code). Accept → stored locally → Crashlytics collection on. City list from `SyncState.cities` grouped Türkiye / Dünya → confirm sheet ("İlk 24 saatte bir kez ücretsiz değiştirebilirsin, sonra 30 günde bir") → `set_city`.
- [ ] **Step 1: Failing tests:** `notice shown once per version`; `Crashlytics stays off until accepted`; `city confirm sends set_city with the id only`; `back from confirm sends nothing`; `Turkish letters in city names render`.
- [ ] **Step 2–4:** RED → implement → CI green. **Step 5:** `git commit -m "feat(app): gizlilik bildirimi ve kamp şehri seçimi"`

### Task 8: Camp screen — jars, draw, fog, flask, patrons

**Files:** Create `lib/screens/camp.dart`, `lib/widgets/{jar_card,fog_card,patron_card}.dart`, `lib/format/units.dart`; Modify `lib/main.dart` (scene weather follows `SyncState.weather.current`; Phase-0 chips behind a debug flag); Test `test/units_test.dart`, `test/camp_test.dart`

- `formatMilli(int, Locale)`, `formatMinor(int, String currency, Locale)` with the "oyun birimi" footnote; names from ARB. Jar card (pending grants, "Topla" disabled when empty, witness badge); draw button with local day; fog card (protected / tarnishing, next tarnish in plain words); craft → progress → "Al"; "Şişeye koy" when a flask is owned; patron quotes and sales left; empty survey list "Keşifler yakında". Every ErrorCode → calm TR/EN sentence.
- [ ] **Step 1: Failing tests:** units in tr/en; `double tap sends claim_jars once`; `every ErrorCode in openapi.yaml has TR and EN text` (list mirrored in a test constant); `currency footnote wherever a currency shows`.
- [ ] **Step 2–4:** RED → implement → CI green. **Step 5:** `git commit -m "feat(app): kamp ekranı"`

### Task 9: Calm notifications, settings, account deletion

**Files:** Create `lib/notify/policy.dart`, `lib/notify/scheduler.dart`, `lib/screens/settings.dart`; Test `test/notify_policy_test.dart`, `test/notify_text_test.dart`, `test/settings_test.dart`

- `plannedNotifications(TZDateTime now, Location loc, NotifyPrefs p) → List<TZDateTime>`: next 7 days, Şafak 08:00 and Kamp Ateşi 20:30 local, each togglable, nothing in 22:00–08:00, ≤ 2 per local day. Scheduler: on start and resume, read the device zone with flutter_timezone (fallback `Europe/Istanbul`), `cancelAll`, schedule with `inexactAllowWhileIdle`; permission asked only when a toggle is turned on (denied → toggle off).
- Settings: toggles, language, privacy notice, attributions (MET, fonts), account code, "Hesabımı sil" (two-step confirm → `DELETE /v1/account` → try `currentUser.delete()`, on any error `signOut()` → clear prefs, cancel notifications → `signInAnonymously()` → onboarding).
- [ ] **Step 1: Failing tests:** property (200 random times/zones incl. DST days): `never in quiet hours`, `≤ 2 per local day`; `scheduler uses the device zone`; `notification texts contain no banned words (TR/EN: kaybet, seri, son şans, acele, kaldı, lose, streak, last chance, hurry)`; `delete continues when Firebase delete throws`; `cancel leaves everything`.
- [ ] **Step 2–4:** RED → implement → CI green. **Step 5:** `git commit -m "feat(app): sakin bildirimler, ayarlar, hesap silme"`

### Task 10: First playable build on the phone + review

- [ ] **Step 1:** TESTER APK → `adb install` when the phone is connected; fresh install → notice → city → `/v1/sync` 200 against the deployed Worker; screenshots. If not connected, record it and continue.
- [ ] **Step 2:** independent review of the 1B diff (security/privacy lens on Task 1 + data layer; Android/UX lens on screens and notifications). Fix Critical/Important with RED→GREEN tests.
- [ ] **Step 3:** tester install guide updated; deferred to 1F recorded: Play Integrity provider, limited-use App Check tokens for value actions (spec §4.6), web deletion form styling for the store listing. `git commit -m "docs: ilk oynanabilir sürüm"`
