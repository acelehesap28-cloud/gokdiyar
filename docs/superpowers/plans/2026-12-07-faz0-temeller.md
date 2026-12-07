# Faz 0 — Temeller Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reach gate G0: founder-approved watercolor style samples, a Flutter globe shader running on the founder's phone from a CI-signed APK, a Workers backend with authenticated `/v1/sync`, a property-tested Economy DO ledger, and a MET Norway caching proxy for 3 cities.

**Architecture:** Monorepo. `server/` is one Cloudflare Worker (TypeScript, Hono) with two Durable Objects (`EconomyDO`, `FeedsDO`) and a D1 database. `apps/gokdiyar/` is the Flutter app; `packages/shaders` holds GLSL. `prototypes/style-samples/` is a static WebGL page for the founder to judge the look on the phone before Flutter work. CI runs in GitHub Actions; nothing heavy runs on the laptop.

**Tech Stack:** Node 22 LTS, TypeScript strict, Hono 4, zod, jose, wrangler, vitest + @cloudflare/vitest-pool-workers, fast-check; Flutter 3.50.x / Dart 3.13 (pinned in CI), GLSL fragment shaders; GitHub Actions.

**Spec:** `docs/design/00-onayli-plan.md` (binding) and `docs/design/01-juri-karari.md` (details: security, data model, feeds, economy).

## Global Constraints

- Zero monthly cost: Cloudflare free plan, Firebase Spark, GitHub Free. No paid service, no card-requiring resource (no R2 in Phase 0).
- The laptop (7 GB RAM, no emulator) runs only editors, `wrangler dev`, `vitest`, and `flutter test`; APK builds happen in CI.
- Money amounts are integers in minor units (`INTEGER`/`bigint`-safe numbers ≤ 2^53); no floats in the ledger.
- Every economic mutation runs in one `ctx.storage.transactionSync` with no `await` inside.
- Every worker invocation must stay within 10 ms CPU; external fetches ≤ 40 subrequests per invocation.
- MET Norway: identifying `User-Agent` (`Gokdiyar/0.1 github.com/<org>/gokdiyar`), coordinates ≤ 4 decimals, honour `Expires` / `If-Modified-Since`, attribution "Data from MET Norway".
- Secrets only in `wrangler secret` / GitHub Secrets; `google-services.json`, keystores, `.dev.vars` are git-ignored.
- User-facing text in Turkish and English; Turkish case via locale-aware functions only.
- Line endings LF in the repo (`.gitattributes`).

## Review Focus

1. Same idempotency key sent twice concurrently → exactly one journal, second call returns the first result (Task 3 test `idempotent under concurrent duplicates`).
2. Transfer that would drive a player balance negative → whole transfer rejected, no partial postings (Task 3 test `rejects overdraft atomically`).
3. Expired/forged Firebase token or missing App Check header → 401, never reaches the DO (Task 4 tests).
4. MET returns 304 / 5xx / timeout → proxy serves the last cached forecast and marks it stale instead of failing (Task 5 test `serves stale on upstream error`).
5. Globe on a GPU where the shader fails to compile → app falls back to the Low tier sprite path instead of a black screen (Task 6 test `falls back to low tier when shader load throws`).

---

### Task 1: Style samples and art bible (founder approval)

**Files:**
- Create: `content/art/art-bible.md`
- Create: `prototypes/style-samples/index.html`, `prototypes/style-samples/watercolor.frag.glsl`, `prototypes/style-samples/globe.frag.glsl`
- Create: `content/art/provenance.yaml`

**Interfaces:**
- Produces: `globe.frag.glsl` uniforms `uResolution (vec2)`, `uTime (float)`, `uSunDir (vec3)`, `uAlbedo (sampler2D)`; reused by Task 6 as `packages/shaders/globe.frag`.

- [ ] **Step 1:** Write `art-bible.md`: ≤24-pigment palette (hex values), line weights, wash rules, paper types, typography (OFL fonts with Turkish glyphs ğ ş ı İ ç ö ü), plate composition grammar, "no faces" rule.
- [ ] **Step 2:** Write `globe.frag.glsl`: ray–sphere intersection, procedural painted albedo (noise continents in palette colours), sun from real UTC (solar declination + hour angle computed in JS and passed as `uSunDir`), watercolor finish (edge darkening, granulation noise, paper grain).
- [ ] **Step 3:** Write `index.html`: three panels — rotating globe, a procedural species plate (SVG parts + `watercolor.frag.glsl` post-process), an ink-reveal letter page with Selin's Turkish sample text. Pure WebGL1, no build step, works on mobile Chrome.
- [ ] **Step 4:** Verify: open `index.html` in Chrome on the laptop; all three panels render, no console errors. Record every external asset (fonts, textures) in `provenance.yaml` with licence and URL.
- [ ] **Step 5:** Publish for the founder's phone: deploy the folder to Cloudflare Pages (`npx wrangler pages deploy prototypes/style-samples --project-name gokdiyar-style`) once the founder's Cloudflare account exists; until then the founder opens the file from the laptop.
- [ ] **Step 6:** Founder decision recorded in `content/art/art-bible.md` ("Onay: <tarih>" or requested changes). Iterate until approved — this is part of G0.
- [ ] **Step 7: Commit** `git add content prototypes && git commit -m "art: sanat kitabı ve suluboya stil örnekleri"`

### Task 2: Monorepo skeleton, server project, CI for server

**Files:**
- Create: `.gitattributes` (`* text=auto eol=lf`, `*.png binary`)
- Create: `server/package.json`, `server/tsconfig.json`, `server/wrangler.jsonc`, `server/vitest.config.ts`, `server/src/index.ts`, `server/test/health.test.ts`
- Create: `.github/workflows/server.yml`
- Create: `docs/runbooks/faz0-kurucu.md` (Turkish founder checklist, see last section)

**Interfaces:**
- Produces: `app: Hono<{ Bindings: Env }>` exported default from `server/src/index.ts`; `Env` type in `server/src/env.ts` with `ECONOMY: DurableObjectNamespace`, `FEEDS: DurableObjectNamespace`, `DB: D1Database`, `FIREBASE_PROJECT_ID: string`, `FIREBASE_PROJECT_NUMBER: string`.

- [ ] **Step 1:** Write `test/health.test.ts`: `GET /health` returns 200 with JSON `{ ok: true, version: "0.1.0" }`.
- [ ] **Step 2:** Run `cd server && npx vitest run` → FAIL (no route).
- [ ] **Step 3:** Implement the Hono app with `/health`; `wrangler.jsonc` declares DO bindings `ECONOMY` → class `EconomyDO`, `FEEDS` → class `FeedsDO` (both SQLite: `new_sqlite_classes`), D1 binding `DB`, compatibility date 2026-12-01.
- [ ] **Step 4:** Run `npx vitest run` → PASS; `npx tsc --noEmit` → no errors.
- [ ] **Step 5:** Write `server.yml`: on push/PR touching `server/**`, Node 22, `npm ci`, `tsc --noEmit`, `vitest run`, plus `gitleaks` and `osv-scanner` steps.
- [ ] **Step 6: Commit** `git commit -m "chore: monorepo iskeleti, sunucu projesi ve CI"`

### Task 3: Economy DO ledger core (property-tested)

**Files:**
- Create: `server/src/economy/schema.ts`, `server/src/economy/ledger.ts`, `server/src/economy/economy-do.ts`
- Test: `server/test/economy/ledger.property.test.ts`, `server/test/economy/economy-do.test.ts`

**Interfaces:**
- Consumes: `Env` (Task 2).
- Produces:
  - `type Posting = { accountId: number; assetId: string; amount: number }`
  - `type TransferRequest = { idemKey: string; kind: string; actor: string; postings: Posting[] }`
  - `type TransferResult = { journalId: string; applied: boolean }`
  - `class Ledger { constructor(sql: SqlStorage); migrate(): void; openAccount(ownerType: 'player'|'system', ownerId: string, assetId: string, kind: 'player'|'faucet'|'sink'|'fee'|'escrow'): number; transfer(req: TransferRequest): TransferResult; balance(accountId: number): number; chainHead(): string }`
  - `EconomyDO.fetch` routes: `POST /transfer` (body `TransferRequest`), `GET /balances?owner=<uid>`.

- [ ] **Step 1: Write the failing tests** (`ledger.property.test.ts`, fast-check, ≥200 runs each):
  - `conserves value per asset`: for random valid transfer sequences, the sum of all balances per asset (system + player) is unchanged.
  - `never negative player balance`: random transfers including overdrafts; every player balance stays ≥ 0 after each call.
  - `rejects overdraft atomically`: a 3-posting transfer whose second posting overdraws throws `LedgerError('INSUFFICIENT_FUNDS')` and leaves all three balances and the journal count unchanged.
  - `rejects unbalanced postings`: postings summing ≠ 0 per asset throw `LedgerError('UNBALANCED')`.
  - `idempotent`: same `idemKey` twice → second returns `{ journalId: <first>, applied: false }`, balances unchanged.
  - `hash chain`: `chainHead()` changes after each applied transfer and equals SHA-256(prevHash || canonical JSON of journal+postings).
- [ ] **Step 2:** Run `npx vitest run test/economy` → FAIL.
- [ ] **Step 3:** Implement `schema.ts` (tables `asset`, `account`, `balance` with `CHECK (is_system = 1 OR amount >= 0)`, `journal` with `idem_key UNIQUE`, `posting`, `audit_log`, as in `01-juri-karari.md` data model) and `ledger.ts`. `transfer` runs inside `ctx.storage.transactionSync`; validates with zod; hash via a synchronous SHA-256 (e.g. `@noble/hashes/sha256`), no `await`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Write `economy-do.test.ts` (vitest-pool-workers, real DO): `idempotent under concurrent duplicates` — 50 parallel `POST /transfer` with the same `idemKey` → exactly 1 journal row, all responses share one `journalId`. Run → FAIL, implement `EconomyDO` routing, run → PASS.
- [ ] **Step 6: Commit** `git commit -m "feat(economy): çift taraflı defter çekirdeği ve özellik testleri"`

### Task 4: Authenticated `/v1/sync`

**Files:**
- Create: `server/src/auth/verify.ts`, `server/src/routes/sync.ts`, `server/openapi.yaml`
- Modify: `server/src/index.ts`
- Test: `server/test/auth/verify.test.ts`, `server/test/routes/sync.test.ts`

**Interfaces:**
- Consumes: `Env`, `EconomyDO GET /balances` (Task 3).
- Produces:
  - `verifyFirebaseIdToken(token: string, projectId: string, jwks: JWTVerifyGetKey, now?: number): Promise<{ uid: string; authTime: number }>` — issuer `https://securetoken.google.com/<projectId>`, audience `<projectId>`.
  - `verifyAppCheck(token: string, projectNumber: string, jwks: JWTVerifyGetKey): Promise<{ appId: string }>` — issuer `https://firebaseappcheck.googleapis.com/<projectNumber>`, audience contains `projects/<projectNumber>`.
  - `POST /v1/sync` → `{ serverTime: number; balances: Record<string, number>; feeds: { cities: string[] } }` (shape grows in later phases; defined in `openapi.yaml`, created here).
- [ ] **Step 1: Write failing tests** with locally generated RS256 keys and `createLocalJWKSet`: valid tokens pass; expired, wrong issuer, wrong audience, bad signature each throw; `/v1/sync` without `Authorization` → 401; without `X-Firebase-AppCheck` → 401; with both valid → 200 and the uid's balances.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with `jose.jwtVerify`; production JWKS via `createRemoteJWKSet` for `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com` and `https://firebaseappcheck.googleapis.com/v1/jwks`, module-level cached. Write `server/openapi.yaml` for `/health` and `/v1/sync`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(api): Firebase Auth ve App Check doğrulamalı /v1/sync"`

### Task 5: MET Norway caching proxy (FeedsDO, 3 cities)

**Files:**
- Create: `server/src/feeds/cities.ts`, `server/src/feeds/met.ts`, `server/src/feeds/feeds-do.ts`, `server/src/feeds/weather-type.ts`
- Test: `server/test/feeds/weather-type.test.ts`, `server/test/feeds/met.test.ts`

**Interfaces:**
- Produces:
  - `CITIES: { id: 'ist'|'brg'|'dxb'; name: string; lat: number; lon: number }[]` — İstanbul (41.0082, 28.9784), Bergen (60.3913, 5.3221), Dubai (25.2048, 55.2708).
  - `classifyHour(h: MetHour): 'fog'|'rain'|'heat'|'frost'|'wind'|'clear_night'|'none'` using the plan's triggers (fog: fog symbol or humidity ≥95% with low cloud; rain ≥0.5 mm/h; heat ≥24°C (city percentile later); frost: snow/sleet/hail or ≤ −2°C; wind ≥10 m/s gust; clear night: cloud ≤20% at night).
  - `FeedsDO` alarm every 60 min: for each city fetch `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=..&lon=..` with `If-Modified-Since`; store body + `expires` + `lastModified` + `stale` flag in DO SQLite; `GET /weather?city=ist` returns `{ city, fetchedAt, stale, hours: {time, type}[] }`.
- [ ] **Step 1: Write failing tests:** `classifyHour` table test (one fixture per type, plus `none`); `met.test.ts` with mocked `fetch`: sends the exact `User-Agent` and 4-decimal coordinates; on 304 keeps cached body; `serves stale on upstream error` — 500/timeout returns last body with `stale: true`; never fetches before `expires`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; save a real MET response as `server/test/fixtures/met-istanbul.json` for the parser test.
- [ ] **Step 4:** Run → PASS. Manual check: `npx wrangler dev`, `curl localhost:8787/v1/debug/weather?city=brg` (debug route only when `ENV=dev`) shows classified hours.
- [ ] **Step 5: Commit** `git commit -m "feat(feeds): MET Norway önbellek vekili ve hava türü sınıflandırması"`

### Task 6: Flutter app skeleton + globe shader spike

**Files:**
- Create: `apps/gokdiyar/` (via `flutter create --org com.gokdiyar --platforms android,web gokdiyar`), `packages/shaders/globe.frag` (from Task 1), `apps/gokdiyar/lib/globe/globe_view.dart`, `apps/gokdiyar/lib/globe/sun.dart`, `apps/gokdiyar/lib/diagnostics/overlay.dart`, `apps/gokdiyar/lib/quality/tier.dart`
- Test: `apps/gokdiyar/test/sun_test.dart`, `apps/gokdiyar/test/tier_test.dart`, `apps/gokdiyar/test/globe_view_test.dart`

**Interfaces:**
- Consumes: shader uniforms from Task 1.
- Produces:
  - `Vector3 sunDirection(DateTime utc)` in `sun.dart`.
  - `enum QualityTier { low, medium, high }`; `QualityTier pickTier(List<Duration> frameTimes)` (median ≤ 12 ms → high, ≤ 20 ms → medium, else low).
  - `GlobeView({required QualityTier tier})` widget; on `FragmentProgram.fromAsset` failure it renders `LowTierGlobe` (sprite/static painted image).
- [ ] **Step 1: Write failing tests:** `sunDirection` at 2026-12-21 12:00 UTC has declination ≈ −23.44° (±0.5°) and points to longitude ≈ 0°; at 2026-06-21 ≈ +23.44°. `pickTier` thresholds. `falls back to low tier when shader load throws` (inject a loader that throws → finds `LowTierGlobe`).
- [ ] **Step 2:** Run `flutter test` → FAIL.
- [ ] **Step 3:** Implement; register `packages/shaders/globe.frag` under `flutter: shaders:` in `pubspec.yaml`; Medium/High render at 0.6/0.8 scale; diagnostics overlay shows fps, renderer guess, tier.
- [ ] **Step 4:** Run `flutter test` → PASS; `flutter run -d chrome` on the laptop shows the rotating globe.
- [ ] **Step 5: Commit** `git commit -m "feat(app): Flutter iskeleti ve küre gölgelendirici denemesi"`

### Task 7: Android CI build, signing, and delivery to the phone

**Files:**
- Create: `.github/workflows/app.yml`, `apps/gokdiyar/android/app/build.gradle.kts` signing config (reads env vars)
- Create: `docs/runbooks/apk-telefona-kurulum.md` (Turkish, step by step)

**Interfaces:**
- Consumes: Task 6 app.
- Produces: a downloadable signed `app-release.apk` artifact per push to `main`.

- [ ] **Step 1:** `app.yml`: on push/PR touching `apps/**` or `packages/**`: setup Flutter (pinned 3.50.x), `flutter analyze`, `flutter test`, then on `main` decode `ANDROID_KEYSTORE_BASE64` and build `flutter build apk --release --split-per-abi`; check 16 KB page alignment with `zipalign -c -P 16 -v 4`; upload artifact.
- [ ] **Step 2:** Generate the upload keystore once in CI-free way (`keytool` from a JDK on the laptop, or a one-off workflow_dispatch job that prints nothing secret and stores output as an artifact for the founder to save offline); add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` to GitHub Secrets (founder does it following the runbook).
- [ ] **Step 3:** Verify: workflow green; founder installs the APK on the phone (runbook), the globe renders; diagnostics overlay fps written into `docs/g0-sonuclari.md`.
- [ ] **Step 4:** Firebase Test Lab low-end run (Robo test on a ≈3 GB Android 9–10 device) via the Firebase console; record fps/screenshot in `docs/g0-sonuclari.md`.
- [ ] **Step 5: Commit** `git commit -m "ci: Android derleme, imzalama ve 16 KB hizalama kontrolü"`

### Task 8: Gate G0 review

**Files:**
- Create: `docs/g0-sonuclari.md`

- [ ] **Step 1:** Fill the checklist: founder style approval (Task 1); globe High ≥60 / Medium ≥50 fps on the founder's phone; Low ≥30 fps on the Test Lab low-end device; signed APK installed from CI; ledger property tests green in CI.
- [ ] **Step 2:** If the shader fails the fps bar after fixes, record it and trigger the Godot re-evaluation defined in the plan §3.
- [ ] **Step 3:** Run an independent review of the economy and auth code (`/security-review` + one reviewer agent on Opus).
- [ ] **Step 4: Commit** `git commit -m "docs: G0 kapı sonuçları"`

---

## Founder tasks in parallel (Turkish runbook lives in `docs/runbooks/faz0-kurucu.md`, written in Task 2)

Play Console personal account ($25, non-prepaid card, identity + device verification, "not a trader"); Firebase project on Spark (enable Auth: Anonymous + Google; App Check with Play Integrity); free Cloudflare account; GitHub account with a private repo `gokdiyar` and push access; accept MET Norway terms; list of 20–25 Android testers; free trademark searches (TÜRKPATENT, EUIPO, WIPO) for "Gökdiyar".
