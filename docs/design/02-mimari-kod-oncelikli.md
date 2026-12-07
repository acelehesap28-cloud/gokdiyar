> Kaynak: tasarım workflow'u wf_a0acc293-ed5 (7 Aralık 2026). Ham tasarım belgesi; bağlayıcı olan onaylı plandır (00-onayli-plan.md) ve jüri kararıdır (01-juri-karari.md).

# Gokdiyar: code-first technical design on a zero budget

Date: 2026-12-07. This is a read-only design document. Every claim that decides an outcome is marked **(V)** if I checked it against a source this session, or **(U)** if it is unverified or my own estimate. Sources are listed at the end.

---

## 0. Decisions in brief

| Area | Decision | Main reason |
|---|---|---|
| Client | **Flutter 3.50.x (Dart 3.13) with Impeller.** GLSL fragment shaders do the painted look, Flame is used only for the expedition-map scene, and Rive is optional and comes later. | On Android, Compose shaders (AGSL `RuntimeShader`) need API 33 or newer. Roughly 1 in 5 Turkish Android devices are Android 11–12 alone (V). Flutter shaders run on Impeller's Vulkan **and** OpenGL ES backends, with minSdk 24, and the same shader files work on iOS later. |
| Backend | **TypeScript on Cloudflare Workers (Hono).** D1 holds the economy ledger. Durable Objects with SQLite run world regions, the market auction, and feed schedulers. Static Assets serve content packs. | The free plan needs no card, has no cold-start servers, and D1 includes point-in-time recovery for 7 days (V). The whole stack is text-driven and Claude Code can operate it with `wrangler`. |
| Market design | **Uniform-price batch auctions every 15 minutes** instead of a continuous order book. | It is cheaper (one alarm per tick), bots gain nothing from speed, and the anonymous counterparty makes it hard to use the market for real-money trading. |
| Content | **All AI work happens at build time.** Claude Code authors the world bible, storylets, grammars with Turkish morphology, fragments, and species-part code. The client assembles letters and plates deterministically at zero marginal cost. **Encrypted chapter packs** keep the mystery from leaking until the world unlocks it. | Runtime AI cost per free user is zero. |
| Runtime AI | **Premium only, after revenue exists.** Opus 5.5 (the default) costs about **$1.00–2.11 per subscriber per month** at the proposed caps. That fits a ~$4.99 global tier but not a ~$2.50 Turkish tier. Sonnet 5.5 roughly halves the cost and Haiku 5.5 brings it to about $0.05. **Choosing a cheaper model is the founder's decision; I have not made it.** | See section 7. |
| Free-tier capacity | **About 2,000 DAU with a naive design, about 4,000–5,000 DAU with the optimizations below.** The first limit hit is D1 rows written (100k/day) or Worker requests (100k/day). | See section 8. |
| First paid upgrade | **Cloudflare Workers Paid at $5/month (V)**, which carries about 20–25k DAU (U, estimate). It needs a payment method: a Turkish bank debit card is enough. | Break-even is about 3 Turkish subscribers. |
| Unavoidable costs | Google Play registration **$25** (U, from a third-party page; check in Play Console). A debit card that works online. Later: Apple Developer Program for iOS (U, about $99/year). Optional domain, about $10/year (U). | |

---

## 1. Verified facts that decide outcomes

| Fact | Status | Consequence |
|---|---|---|
| Personal Play accounts created after 13 Nov 2023 need a closed test with **at least 12 testers opted in continuously for at least 14 days** before applying for production. | V (Google help page) | Budget about 3 weeks. Recruit 12 real testers from friends, family, and reciprocal Turkish dev communities. Do not use paid tester services, which is a policy risk. |
| `RuntimeShader`/AGSL is **API 33+**, and Google says no backport is possible. | V | Compose cannot run custom shaders on Android 11/12 devices. |
| Turkey, StatCounter, June 2026: Android 11 at 11.5%, Android 12 at 9.6% (Android 16 18.1%, 13 17.7%). The September 2026 snapshot gives 9.0% and 7.9%. | V (the snapshots conflict) | At least 17–21% of devices are below API 33 before counting Android 10 and older. |
| Flutter falls back to Impeller on OpenGL ES when Vulkan is broken. Flutter 3.44.2 changed the GLES fragment-shader coordinate system, which shows that fragment shaders run on the GLES backend. | V | One shader codebase covers both GPU paths. |
| Flutter 3.50 uses Dart 3.13 and requires AGP 9.1.1, Gradle 9.3.1 and KGP 2.4.10. Flutter's minSdk was raised to 24 in 3.35. | V / V (secondary) | Use current tooling. API 24+ covers essentially every device in use. |
| Workers Free: 100,000 requests/day, **10 ms CPU** per request, **50 subrequests** per invocation, **5 Cron Triggers**, 128 MB memory. | V | Clients must batch their calls. Feed polling has to run in DO alarms in chunks of 40 or fewer. |
| D1 Free: 5M rows read/day, **100k rows written/day**, **500 MB per database**, 10 databases, 5 GB total. Time Travel is always on, 7 days on Free and 30 on Paid. | V | Rows written is the main limit. A ledger needs partitioning or archiving. The free backup story is PITR. |
| DO Free: SQLite backend only. 100k requests/day, 13,000 GB-s/day, 5M rows read and 100k rows written/day, 5 GB storage. Exceeding a limit causes errors, not charges. | V | Using a second store doubles the write budget. Hitting a limit fails closed, so no surprise bills. |
| KV Free: 100k reads/day and **1,000 writes/day**. | V | Do not use KV for hot or global state. |
| Workers Paid: **$5/month minimum**, includes 10M requests and 30M CPU-ms per month. D1 Paid includes 25B rows read, 50M rows written, 5 GB storage. | V | First upgrade path. |
| Workers AI: 10,000 neurons/day free. FLUX.1 schnell costs 4.8 neurons per 512² tile plus 9.6 per step. Llama Guard 3 8B costs 44,003 neurons per M input tokens. | V | About 170 1024² four-step images/day free (U, arithmetic), or about 1,000 name checks/day. |
| R2 has a free tier (10 GB, 1M Class A, 10M Class B, free egress). **A payment method may be requested before the first bucket.** | V tier / U card | Avoid R2 until there is revenue. Use Workers Static Assets instead ("requests to static assets are free and unlimited", V). |
| Queues are on the free plan, 10k operations/day. | V | Can be used for the push and moderation pipeline. |
| MET Norway: NLOD 2.0 + CC BY 4.0, credit "Data from MET Norway". Requires an identifying User-Agent, under 20 req/s total, respect `Expires` and `If-Modified-Since`, at most 4 decimal places on coordinates, and **mobile apps must use a caching proxy**. | V (both licences allow commercial use) | Server-side per-city cache, which the design needs anyway. |
| Frankfurter: commercial use allowed, attribution appreciated. Rates are daily reference rates. | V | Feed for USD, EUR, GBP and TRY rates. |
| CoinGecko Demo: free, attribution required, about 10k calls/month. A commercial licence comes with paid tiers. | V (whether commercial use is allowed on Demo is unclear) | Use BTC and PAXG from an exchange public API as primary, after a terms check (U). |
| Play Integrity: default 10,000 requests/day per Cloud project. Increases need the project linked in Play Console. Google frames it as for "high-value, infrequent actions". | V | One check per session, plus per high-value action. Request a quota increase before launch. |
| Play fees, rolling out 2026: **10% service fee on subscriptions plus 5% Google Play Billing fee** in the EEA, UK and US. Turkey: changes effective **by 31 Dec 2026**, with an extra 5% billing fee if Play Billing is used. | V (the Turkish service-fee rate is U) | I assume about 15% total in the cost math. |
| Firebase Spark: FCM, Crashlytics, App Distribution, App Check, Remote Config, Performance Monitoring and Analytics at no cost, **no payment method needed**. Test Lab: 10 virtual and 5 physical device runs/day. | V | Client operations at zero cost, and real-device CI tests. |
| **Perspective API shuts down 31 Dec 2026.** | V | Do not build moderation on it. |
| GitHub Free: 2,000 Actions minutes/month on private repos, standard runners free on public repos. Codemagic: 500 free macOS M2 minutes/month on personal accounts. | V | CI budget is enough for about 100+ Android builds a month. |
| Rive: the free plan reportedly exports with a splash screen. Authoring needs the GUI editor. | V-ish (conflicting) | Not a core dependency in v1. |
| Turkey GVK mükerrer 20/B: individual mobile-app developers' platform income can be taxed through 15% bank withholding, with an annual cap of roughly ₺5.3M in 2026. | U (secondary sources) | Ask an accountant **before** the first payout. Monetization becomes possible without founding a company. |

---

## 2. Client: Flutter vs Kotlin/Compose (and Compose Multiplatform)

### 2.1 Comparison

| Criterion | Flutter (Impeller + FragmentProgram + Flame) | Kotlin + Jetpack Compose (Android) | Compose Multiplatform |
|---|---|---|---|
| Custom shaders on Android 7–12 | **Yes.** GLSL is compiled by `impellerc` to SPIR-V/GLSL ES/MSL and runs on Vulkan and GLES (V). | **No.** AGSL is API 33+ only (V), so about 20–30% of TR devices fall back to flat art. | Android side is the same as Compose. iOS uses SkSL through Skiko, a second shader dialect (V). |
| Painted globe, parallax, ink and watercolor | Full-screen fragment shaders, `drawAtlas` sprite batching, Flame camera and parallax | Possible on 33+. Older devices would need OpenGL ES in a `GLSurfaceView` by hand, which is much more code. | Same split |
| 60 fps on mid-range (Adreno 610 / Mali-G52 class) | Feasible with resolution scaling and quality tiers. Impeller removes shader-compile jank. Some GLES drivers have known bugs. | Native UI is very smooth, and the shader path is equally GPU-bound | Same |
| Future iOS | **The same shader files compile to Metal.** About 90% shared code. | None, it would be a rewrite | Shared code, but shaders are written twice |
| AI-drivability | Excellent: Dart, declarative widgets, shaders as text, `flutter test` and golden tests all from the CLI | Excellent for code. Gradle and KSP builds are heavy. | Good, with smaller community and examples |
| Weak laptop (A10, 7 GB) | `flutter run -d chrome` for quick UI loops. VS Code instead of Android Studio. Release builds in CI. | Gradle plus Kotlin compiler is the heaviest option. Android Studio is painful at 7 GB. | Heaviest |
| App size | +4–6 MB engine per ABI (U). Use an AAB with ABI splits. | Smallest | Medium |
| Play Billing / Integrity / FCM | `in_app_purchase` (official). FCM, Crashlytics and App Check via FlutterFire. **Play Integrity standard requests need a roughly 60-line Kotlin platform channel**, which is fine. | First-class | First-class on Android |
| Risk | Impeller GLES regressions on some budget GPUs. Plugins can lag behind new Play Billing Library versions (U). | AGSL fragmentation | Shader dialect split |

### 2.2 Decision: Flutter

The product's visual identity, the watercolor naturalist journal, is carried almost entirely by **post-process shaders**. Compose cannot run those on a fifth or more of the Turkish install base. The same GLSL also covers iOS later. Flutter's CLI loop (web preview, golden tests, CI builds) also suits a non-technical founder whose code is written by Claude Code on a weak laptop.

What I gave up by not choosing Compose: about 5 MB of app size, native Play API ergonomics, and the safety of a platform-native UI. Godot 4 is also text-scene friendly, but it was not chosen because its UI/text/i18n stack is weaker for a letter-heavy game and the editor is heavy. Unity was ruled out for the laptop and its GUI-centric workflow.

### 2.3 How each visual feature is built (all code and text)

- **Rotating painted globe with real day/night and weather.** One fragment shader in `globe.frag` handles everything:
  - ray–sphere intersection and an equirectangular painted albedo texture (4096×2048 WebP, about 1.5 MB, generated procedurally at build time);
  - a height texture for relief lighting;
  - the sun vector computed from **real UTC time** (solar declination plus hour angle; the alien planet's grid is aligned to Earth's so the player's local night is the crew's night);
  - a cloud and weather layer splatted from a coarse 256×128 "sky map" the server builds hourly from the weather of active cities;
  - a watercolor treatment: edge darkening, pigment granulation noise, paper-grain multiply, and ink contour from the height gradient.
  It renders at a 0.6–0.8 resolution scale on Medium and High tiers. The Low tier plays a pre-baked 64-frame rotation sprite sheet (exported in CI by rendering the shader headlessly).
- **Parallax expedition map.** Flame (`flame` 1.38.x, U for the latest) is used only for this screen: painted parallax layers, camera, tap targets. Weather is a **procedural shader overlay** (rain streaks, fog noise, snow) rather than a particle system, which is cheaper and resolution-independent. Fireflies, sparks and dust use pooled particles drawn with `Canvas.drawAtlas`.
- **Paper and ink letters.** An ink-reveal shader advances a noise-threshold mask along the text baseline. A page-curl shader handles turns. Paper textures are CC0. Handwriting comes from open-licence (OFL) fonts that include Turkish glyphs (ğ ş ı İ ç ö ü): check each candidate, U.
- **Watercolor species plates.** Parts are composited on a `Canvas`, then a watercolor shader adds wet-edge pooling (blurred alpha difference), granulation, colour bleed and paper texture. The plate is rendered once to a PNG and cached locally, so it is never re-rendered.
- **Quality tiers.** On first launch the app measures frame times over 3 seconds and picks Low, Medium or High. The user can override. Remote Config holds a device-model denylist for known bad GLES drivers.
- **Crew art without an illustrator.** The crew are **never shown as faces**. They exist through their handwriting, their sketches, their tools and objects, and silhouettes. This is a strong narrative device and avoids the most expensive art requirement.

### 2.4 Client module layout (Dart packages in one monorepo, Melos-style workspace)

```
apps/
  gokdiyar/                 # main app (flavors: dev, staging, prod)
  admin/                    # Flutter web admin console (served by Workers Static Assets)
packages/
  core_model/               # generated API models (from OpenAPI), ids, money types (int64 minor units)
  core_net/                 # http client, auth header, App Check token, idempotency keys, retry/backoff
  core_storage/             # drift (SQLite) local cache, content-pack store, plate PNG cache
  core_rng/                 # PCG32 + xxHash32, golden test vectors shared with TS
  tr_morph/                 # Turkish morphology: vowel harmony, consonant mutation, suffixes, apostrophes, tr-case
  content_runtime/          # storylet engine, grammar expander, letter composer, recap composer
  species_render/           # genome -> parts -> plate composition
  shaders/                  # *.frag (globe, watercolor, ink_reveal, page_curl, rain, fog, snow, aurora)
  feature_globe/  feature_map/ (Flame)  feature_letters/  feature_atlas/
  feature_exchange/  feature_crafting/  feature_patrons/  feature_events/  feature_settings/
  platform_integrity/       # Kotlin channel: Play Integrity standard requests
  ui_kit/                   # tokens, typography, paper widgets, accessibility
```

Libraries (pin exact versions in `pubspec.lock` at project start rather than trusting these names for versions):
- `flutter_riverpod` for state, `go_router`, `drift`, `freezed`/`json_serializable`;
- `firebase_core`, `firebase_auth`, `firebase_app_check`, `firebase_messaging`, `firebase_crashlytics`, `firebase_performance`, `firebase_remote_config`;
- `in_app_purchase`, `flutter_local_notifications` (the 3 daily letters are **scheduled locally**, at zero server cost), `flutter_shaders`, `flame`, `intl` with `gen-l10n` (ARB files in TR and EN).

**Turkish-case pitfall:** Dart's `toLowerCase()` is not locale-aware (I→i instead of I→ı). `tr_morph` must provide `trLower`/`trUpper`, used everywhere for display and for moderation normalization. On the server, use `toLocaleLowerCase('tr')`.

---

## 3. Backend architecture

### 3.1 Topology

```
Android app ──HTTPS──► Worker "api" (Hono, TS)  ── verifies Firebase ID token (jose, cached JWKS)
   │  (App Check JWT on every call;                + App Check JWT; Play Integrity on high-value ops
   │   Play Integrity token on trades/claims)    │
   │                                              ├──► D1 "ledger_YYYYQn" (+ "core")   ← economy, accounts, tiles index
   │                                              ├──► DO WorldRegion(city-cluster)     ← tile deltas, first-discoverer races
   │                                              ├──► DO Market (singleton)            ← 15-min batch auctions, escrow book
   │                                              ├──► DO FeedScheduler (singleton)     ← alarms: MET weather, BTC/PAXG, FX, silver
   │                                              ├──► Workers AI                       ← Llama Guard name moderation
   │                                              └──► Static Assets                    ← signed content packs, atlases, globe textures
   ├──► FCM (topics; sent from Worker via HTTP v1 + service-account JWT)
   └──► Firebase (Auth, App Check, Crashlytics, Remote Config, Analytics w/ consent)
GitHub Actions ─► build/test/sign APK+AAB ─► Firebase App Distribution / Play internal track
               ─► wrangler deploy + D1 migrations ─► content pipeline ─► nightly art batch (Workers AI)
```

- **Language and framework:** TypeScript (strict) with Hono 4 on Workers, `zod` for validation, `jose` for JWT verification, raw prepared SQL in a thin repository layer (the ledger must be readable SQL), migrations with `wrangler d1 migrations`. Tests use `vitest` with `@cloudflare/vitest-pool-workers`, which runs the real workerd runtime in CI.
- **API contract:** one hand-maintained `openapi.yaml` is the source of truth. CI generates TS types (`openapi-typescript`) and Dart models (`openapi-generator` dart), and fails if they drift.
- **Request shape:** the client calls **`POST /v1/sync`** once per app open. It returns a delta bundle: inventory, balances, pending harvest, crew qualities, new discoveries, world qualities, sky map, market ticks, and chapter keys. Mutations are single explicit calls with an `Idempotency-Key`. That is the key to staying under 100k requests/day.

### 3.2 Why D1 for the ledger and DOs for coordination

- A **D1 batch is atomic** (one implicit transaction). Point-in-time recovery comes free (7 days), and SQL makes audits and reconciliation simple.
- DOs give **single-threaded serialization** where races matter: first-discoverer naming in a region, auction clearing, and feed polling.
- Each store has its own 100k rows written per day, so using both doubles the write budget.
- Per-player non-economic state (crew relationship qualities, letter cursors) lives in **D1 core** at first. If D1 writes become the limit before revenue exists, it moves to a PlayerState DO.

### 3.3 Ledger and economy service

Schema in D1, amounts stored as integer minor units:

```sql
CREATE TABLE asset   (id TEXT PRIMARY KEY, kind TEXT CHECK(kind IN ('scrip','material','gear','ai_credit')),
                      scale INTEGER NOT NULL, transferable INTEGER NOT NULL);
CREATE TABLE account (id INTEGER PRIMARY KEY, owner_type TEXT, owner_id TEXT, asset_id TEXT REFERENCES asset,
                      kind TEXT CHECK(kind IN ('player','escrow','faucet','sink','fee','patron')),
                      UNIQUE(owner_type, owner_id, asset_id, kind));
CREATE TABLE balance (account_id INTEGER PRIMARY KEY REFERENCES account, amount INTEGER NOT NULL,
                      is_system INTEGER NOT NULL, CHECK (is_system = 1 OR amount >= 0));
CREATE TABLE journal (id TEXT PRIMARY KEY /*ULID*/, kind TEXT, idem_key TEXT UNIQUE, actor TEXT,
                      created_at INTEGER, meta TEXT, prev_hash TEXT, hash TEXT);
CREATE TABLE posting (journal_id TEXT REFERENCES journal, account_id INTEGER REFERENCES account,
                      amount INTEGER NOT NULL CHECK(amount <> 0));
CREATE TABLE audit_log (id TEXT PRIMARY KEY, at INTEGER, actor TEXT, action TEXT, target TEXT, reason TEXT, meta TEXT);
```

Rules:
- Every transfer is **one D1 batch**: insert the journal row (the unique `idem_key` makes retries harmless), insert postings that sum to 0 per asset, and apply `UPDATE balance SET amount = amount + ?`.
- An over-debit violates the `CHECK`, so the **whole batch rolls back**. Double-spend is impossible by construction.
- Corrections are **compensating journals only**. Postings are never updated or deleted.
- **Hash chain:** `hash = SHA-256(prev_hash || canonical(journal+postings))`. A nightly GitHub Action commits the chain head to a private repo, which gives free, timestamped tamper evidence.
- **Nightly reconciliation (Cron):** checks `SUM(posting.amount)` per asset per journal equals 0, and that balances equal summed postings for a sample plus all system accounts. Money supply per currency is computed, and alerts fire on anomalies.
- **Storage limit:** 500 MB per D1 database on Free (V). Postings are partitioned into **quarterly databases** (`ledger_2027Q1`, and so on) plus `core`. Closed quarters are compacted into per-account opening balances. Old partitions are exported (`wrangler d1 export`), **encrypted with `age`**, and stored privately. On Workers Paid the limit rises to 10 GB per database (V).

Economy flows, all server-authoritative:
- **Sky harvest.** The server alone decides a player's weather from their registered city and the cached MET forecast. The harvest accrues **lazily**: the server derives "pending" from the weather-window history and the client displays it. It is credited in one journal on claim or first spend, at most a few times a day, which saves a large share of writes.
- **Patrons (NPC buyers, the main faucet).** Discovery data sells to the Sterling Society, Euro Academy, Dollar Geographic Fund, frontier gold traders and Free Cartographers. Price = base value × patron demand (seasonal and story-driven) × real cross-rate. Each patron has a **global daily budget**, which is the inflation control and creates real scarcity and arbitrage.
- **Sinks:** crafting fees, crew wages paid in specific currencies, expedition provisioning, exchange fees and spreads, gear wear.
- **Economy as config.** All parameters live in `content/economy/*.yaml`. Claude Code writes an **agent-based Monte Carlo simulation** in Python that runs in CI on every change and fails if money supply grows faster than X%/week or the Gini coefficient passes thresholds (U, thresholds to tune).

### 3.4 Exchange ("Sky Exchange"): uniform-price batch auction

Design:
- About 40 books: 6 sky materials × 5 scrips, plus scrip pairs.
- **Placing an order** is one D1 batch that moves funds from the player to escrow and inserts the order row. The Market DO is notified.
- **Every 15 minutes** a Market DO alarm clears **all books in one run**: it computes one clearing price per book (the price that maximizes executed volume, with a deterministic tie-break), then settles fills to D1 in chunked batches. Each fill has a unique `fill_id`, so retries are idempotent.
- A **DO outbox** retries settlement until D1 acknowledges it.
- **Price bands** of ±X% around a reference price (the NPC fair value) stop "sell for 1" value transfers.
- An **NPC market maker** quotes scrip pairs at real cross-rates (Frankfurter, PAXG, BTC) plus a spread. The spread is a sink.

Why this beats a continuous order book here:
- 96 alarms a day instead of per-order matching traffic;
- no advantage for latency bots;
- anonymous fills, so a real-money-trading seller cannot make sure *their* buyer gets the goods;
- easy to explain in the UI ("the market clears at :00, :15, :30, :45").

### 3.5 World tiles: "generated once, stays forever"

- **Generation is a pure function**: `tile = gen_v{N}(planetSeed, tileXY)`. When a tile is first reached, the server stores `tile(id, gen_version, first_reached_at, first_reacher)`. Later generator versions never rewrite existing tiles because each tile is pinned to its version. Only **deltas** are persisted: discoveries, names, depletion, landmarks built by world events.
- **Split of authority.** The server computes only economically relevant facts in TS: the spawn table for a tile × weather window × season, and species identity as `genome_id + seed`. The client expands the genome into visuals and prose from its content packs. Economic logic is therefore never duplicated, and visual and prose generation costs the server nothing.
- **WorldRegion DO** (one per city cluster) serializes discovery claims, so "first discoverer" races resolve deterministically. Names go into a moderation queue and then the global **Atlas** table in D1 core.
- **Cross-language determinism.** `core_rng` (Dart) and `rng.ts` (TS) implement PCG32 and xxHash32 with **shared golden vectors** checked in CI, wherever both sides must agree.

### 3.6 Schedulers (inside the 5-cron, 50-subrequest limits)

| Job | Mechanism | Cadence | Notes |
|---|---|---|---|
| Weather per active city | FeedScheduler DO alarm, ≤40 MET calls per alarm | Continuous, honours `Expires` (typically about hourly) | Coordinates truncated to 4 decimals. UA = `Gokdiyar/1.0 (+https://github.com/<org>/gokdiyar-status)`. Results go to D1 `city_weather` (now + 48 h windows) and to the hourly sky map. |
| BTC, PAXG (gold proxy) | Same alarm | 5 min / 15 min | Primary: an exchange public ticker (terms check U). Fallback: CoinGecko Demo with attribution. |
| FX (USD, EUR, GBP, TRY) | Same alarm | Daily after the ECB fix | Frankfurter. Optional cross-check with TCMB EVDS (free key, V). |
| Silver | Same alarm | Daily | MetalCharts free tier (commercial allowed with attribution per its page, V-ish; limits conflict). |
| Market-weather derivation | Cron 1 | 15 min | Gold River level = f(7-day gold change). Electric Sea storm = f(24 h BTC realized volatility). Thresholds trigger cooperative world events. |
| Auctions | Market DO alarm | 15 min | |
| World tick, storylet unlocks, chapter key release | Cron 2 | Hourly | |
| Reconciliation, invariants, purchase re-verification, voided purchases | Cron 3 | Daily | |
| Push campaigns (world events) | Cron 4 → Queue → FCM **topics** | Event-driven | One FCM call per topic, not per user. |

Whether Cron Triggers count against the 100k request limit is U. They are few either way.

### 3.7 Procedural content runtime (on the client, deterministic)

- **Storylets** (quality-based narrative, the Fallen London style). Each storylet has preconditions on **qualities**: personal (crew trust, discoveries), local (today's weather window, season) and global (world counters such as "signal fragments decoded 3,412/10,000"). The client selects eligible storylets with a seeded PRNG, so the same day gives the same letter on any device.
- **Letter composer.** Picks a storylet beat, expands the crew member's grammar with typed slots (species, place, weather, a named discovery), and runs `tr_morph` for case suffixes and vowel harmony. It attaches a sketch (a species plate or a camp-vignette composition).
- **Evening recap.** Assembled from synced events: your day, your region, the world event, and the next mystery hook.
- **Spoiler protection.** Future chapters ship inside packs **encrypted with AES-GCM, one key per chapter**. `/sync` releases a key only when the server's world quality passes its threshold. Dataminers cannot spoil the collective mystery, which protects the story's weight.
- **Pack integrity.** Packs are signed with **Ed25519** in CI. The client verifies the signature before loading.

### 3.8 Admin and live-ops tooling (solo-founder friendly)

- **Admin console:** a Flutter web app at `/admin` on Workers Static Assets. Access requires a Firebase Auth account with the `admin` custom claim (set by a CLI script) and a Google account protected by a passkey.
- **Functions:** moderation queue (names and reports), player lookup (ledger view, trust score), freeze or unfreeze, compensating journal with a mandatory reason, economy dashboard (supply per scrip, faucet and sink flows, auction prices), feed health, event calendar preview, feature flags (Remote Config).
- **Safety without a second person:** dangerous actions such as minting above a cap or bulk unfreezes are **time-delayed 24 hours** and announced in a daily digest. Every admin call writes to `audit_log`.
- **Live-ops as code:** seasons, events and patron demand curves are YAML in `content/`. The founder asks Claude Code in Turkish ("Cuma günü sisli şehirlerde Sis Gümüşü talebini iki katına çıkar"); Claude Code commits; CI validates, simulates and deploys. There is no separate CMS to maintain.

---

## 4. Data feeds and licensing

| Feed | Source | Commercial use | Obligations | Status |
|---|---|---|---|---|
| Weather | MET Norway Locationforecast | Yes (NLOD 2.0 / CC BY 4.0) | Credit "Data from MET Norway", UA header, caching proxy, under 20 req/s, 4 decimals | V |
| City list and coordinates | GeoNames `cities15000` (bundled) | CC BY 4.0 (U, check) | Attribution | U |
| FX (USD/EUR/GBP/TRY) | Frankfurter (ECB) | Yes | Attribution appreciated. Daily rates only. | V |
| FX (TRY cross-check) | TCMB EVDS | Free key. Terms text not fully read. | Keep the key secret | U |
| BTC, PAXG | Exchange public ticker (for example Kraken BTC/USD, PAXG/USD) | **U.** No clause found on commercial display. | Read the API ToS. Prefer to display **derived indices** (river level, storm strength, in-game cross-rates) rather than raw quotes. | U |
| BTC fallback | CoinGecko Demo | Attribution required. Commercial use unclear on Demo. | "Data provided by CoinGecko" | V / U |
| Silver | MetalCharts free | Stated as allowed on all plans, with an attribution link | About 1 call/day | V-ish |
| Avoid | Open-Meteo (non-commercial only, per the brief), LBMA official prices (licensed), Perspective API (shuts down) | | | |

Product-level mitigation: the in-game Sky Exchange shows **in-game cross-rates derived from** real data, not a quote terminal. An attribution screen lists every source. Legal review of exchange terms comes before launch, and costs nothing if done by reading the terms.

---

## 5. Build-time content pipeline (Claude Code as the writers' room)

### 5.1 Repository layout (`content/`, private repo)

```
content/
  bible/            canon.md (TR/EN), canon_facts.yaml (atomic facts w/ ids), timeline.yaml
  mysteries/        graph.yaml  (secret -> clues -> unlock conditions on world qualities -> chapter id)
  crew/             cartographer|botanist|scout|cook/{voice.md, lexicon.yaml, arc.yaml (state machine), quirks.yaml}
  storylets/        *.yaml  (id, preconditions, effects, weight, locale variants, review_status)
  grammars/         *.grammar.yaml (Tracery-like, typed slots, conditions, morph tags)
  fragments/        *.yaml  (curated sentences tagged by crew, mood, weather, season)
  species/          parts/*.svg.ts (parametric part generators), traits.yaml, habitats.yaml, morphemes.yaml
  biomes/ tiles/    generator params per gen_version
  economy/          assets, recipes, patrons, sinks, prices (+ sim/ in Python)
  events/           seasons/*.yaml, market_weather.yaml
  locales/          ARB strings
  schemas/          JSON Schemas for every file type
```

### 5.2 Authoring workflow

1. The founder writes a Turkish brief: "Aşçının ikinci perdesi: kaybolan baharat".
2. Claude Code drafts canon facts, storylets, grammar rules and fragments **in the founder's existing subscription**, which needs no API spend. Content arrives in reviewable batches of about 100–300 items per session (U, plan usage limits apply).
3. CI runs:
   - JSON-Schema validation;
   - **canon consistency** (no storylet references an unknown fact or contradicts `canon_facts.yaml`);
   - a **grammar fuzz** that expands about 100k letters per crew member and checks length, banned words, unresolved slots and repetition rate;
   - **Turkish morphology checks** with Zemberek-NLP (Apache-2.0, U, check licence) as a CI-only spell and morph validator, plus golden tests for `tr_morph`;
   - the economy simulation.
4. The founder approves in a PR (`review_status: approved`). Claude Code can also run a self-review pass.
5. Packs compile to gzip JSON, the future ones encrypted per chapter, are Ed25519-signed, and deploy to Static Assets with content-hash filenames.

Scale target for v1, a judgment call: about 4 crew × 150 storylets, about 20k fragments, about 300 species genomes per biome family × weather type, and 3 seasons of mystery graph authored up front.

### 5.3 Art pipeline at zero cost (the laptop never renders AI images)

- **Species parts as code.** Claude Code writes parametric SVG generators (bodies, limbs, fins, crests, eyes, pattern masks). CI rasterizes them with `resvg` into texture atlases. This path is fully text-driven.
- **Public-domain raw material.** Haeckel's *Kunstformen der Natur* (1904) and BHL scans of pre-1900 works are recombined into alien chimeras. Check the rights statement on each scan and keep provenance in `art/provenance.yaml`.
- **FLUX.1 schnell (Apache-2.0) via Workers AI, called from a scheduled GitHub Action** late in the UTC day, using neurons the moderation traffic did not use. It produces backgrounds, terrain plates and texture candidates, at roughly 100–170 a day (U).
  - Candidates are kept as workflow artifacts, inside the 500 MB artifact limit. The founder picks favourites in a tiny curation page, and only the chosen ones, compressed to WebP, are committed. Keep the art repository under about 1 GB.
- **The shader is the art director.** Every source passes through the same watercolor and paper shader, so mixed sources look coherent.
- **Audio:** CC0 sounds only, with licences logged. Ambient beds are built from a few loops layered by weather.
- **Fonts:** OFL fonts with confirmed Turkish coverage.

---

## 6. Security design (OWASP MASVS for the client, ASVS Level 2 for the backend)

### 6.1 Assets and threats

The main targets are the ledger (minting or duplication), the exchange (manipulation, real-money trading), the Atlas (offensive names), accounts (takeover), the API (abuse, cost-exhaustion of free tiers), secrets, and story spoilers.

### 6.2 Controls

| Control | Implementation |
|---|---|
| Server authority | The client sends intents only. Weather, harvest, prices, discoveries and fills are computed on the server. |
| Atomic ledger | Single D1 batch, `CHECK` constraints, idempotency keys, compensating journals, hash chain, nightly reconciliation |
| Auth | Firebase Auth (Google sign-in through Credential Manager, plus anonymous accounts that can be linked later). The Worker verifies ID tokens against a cached JWKS with `jose` and checks `aud`, `iss`, `exp` and `auth_time` for sensitive operations. |
| Device and app integrity | **Firebase App Check with the Play Integrity provider, token TTL about 24 h**, required on every API call. This keeps Play Integrity quota use near one call per day per user. **Standard Play Integrity requests with `requestHash` bound to the payload** for claims, trades and subscription linking. The server enforces the verdict tiers (`MEETS_DEVICE_INTEGRITY`, licensed app, recognized app). Use **device recall** (U) against farm devices. |
| Location and weather spoofing | Weather never comes from the device. Home city is chosen or derived on-device from a bundled city list, and only the city id is sent. Home-city changes have a **30-day cooldown**, with limited "travel permits". Cloudflare's free `request.cf.country` and `request.cf.city` are compared with the claimed city: mismatches **lower the trust score** without blocking, because VPN users exist. |
| Bots and multi-accounting | New accounts cannot trade for 7 days. Trust score combines integrity verdicts, account age, play patterns and device signals. Rate limits are per-account counters in an isolate memory cache plus DO token buckets for expensive routes. Per-account daily caps on market actions. |
| Real-money trading | No direct transfers of value between players in v1. Only the anonymous batch auction, with price bands. **No purchasable tradeable currency** (paid items are cosmetic or subscription, and non-transferable). Anomaly detection flags repeated matched counterparties and value flowing into fresh accounts. |
| Purchases | `in_app_purchase` client flow. **The server verifies** with Google Play Developer API `purchases.subscriptionsv2` using a service account, re-checks on expiry at sync, and runs a daily Voided Purchases API sweep. Real-time developer notifications through Pub/Sub are **deferred**, because a Cloud billing account may be required (U). |
| Input and UGC | `zod` on every route. Name pipeline: Unicode NFKC, confusables folding, Turkish-aware casing, leetspeak map, TR/EN blocklists, **Llama Guard 3 8B on Workers AI**, and public visibility only after passing. Report, block and appeal flows. A human queue for flagged names. A **guided name builder** (pseudo-Latin morphemes) is the default path, which reduces free text. |
| Prompt injection (premium AI) | User text such as names and letters goes only into **delimited JSON data fields**, never into instructions. The system prompt states it is data. **Structured outputs** constrain the shape. The model has **no tools** and its output cannot touch the economy. Output passes the same moderation pipeline. Per-user token budgets are kept as a non-transferable `ai_credit` asset in the ledger. A global daily spend kill switch. Spend limits set in the Anthropic Console. |
| Secrets | Wrangler secrets (Worker), GitHub encrypted secrets (CI), a narrowly scoped Cloudflare API token, Play App Signing with the upload key kept only in CI secrets. No secrets in the APK. `gitleaks` runs in CI. |
| Client hardening | `--obfuscate --split-debug-info` (symbols uploaded to Crashlytics), no debug logs in release, `android:allowBackup` scoped, network security config set to TLS only, no certificate pinning (operational risk is higher than the benefit while App Check is in place). |
| Transport and API | HTTPS only, HSTS on a custom domain if one is bought, CORS locked to the admin origin, generic error messages, request size limits. |
| Audit | `audit_log` table for admin and security events, a hash-chained journal, Workers logs (free tier retention U). |
| Dependencies | `osv-scanner`, Dependabot (free on private repos), `semgrep` Community Edition rules, MobSF static scan of every release APK, OWASP ZAP baseline against staging. CodeQL is free only on public repos (V for Actions; CodeQL on private repos is U). |
| Pentest | Zero-cost route: Claude Code `/security-review` on every PR, ZAP and MobSF in CI, `security.txt` plus a public **Vulnerability Disclosure Policy** with a hall of fame and **in-game cosmetic rewards**. Being honest: skilled testers rarely work for free. **A professional mobile and API pentest is a revenue-funded item** (U, several thousand USD) before scaling paid marketing. Nobody can promise zero vulnerabilities. |

### 6.3 Compliance engineering items (not legal advice)

- **KVKK and GDPR:**
  - data minimization: city id, Firebase UID, purchase tokens, no precise location, no stored email;
  - consent for analytics;
  - in-app **and web** account deletion (a Play requirement), with ledger entries pseudonymized rather than deleted because of financial-record integrity (U, needs legal confirmation);
  - **cross-border transfer:** Cloudflare and Google process data abroad, so KVKK's 2024 Article 9 regime applies (standard contract plus notification to the Authority; U, verify with counsel);
  - VERBİS registration or exemption to be checked (U).
- **Play:**
  - Data Safety form;
  - UGC policy (reporting, blocking, ToS);
  - Play Billing for digital goods (Turkey's alternative billing exists from 31 Dec 2026, V);
  - target audience 18+;
  - no paid random rewards.
- **Currency naming:** do not call in-game balances "USD, EUR, BTC". Use patron scrip such as "Sterling Society note (£ₛ)" and "Cartographers' sat-chit", with a permanent "no cash value, cannot be withdrawn" notice. This lowers confusion and regulatory risk, including Turkish crypto-advertising rules (U).

---

## 7. Optional premium runtime AI: cost per subscriber

**Features:**
- **Crew Correspondence:** a subscriber writes to a crew member and gets a reply in voice within minutes, capped.
- **Evening Dispatch:** a personalized recap generated in a **nightly Message Batch** at 50% off.

These are the only runtime Claude calls, made from the Worker with the API key in secrets, and only after revenue funds an API account.

**Token assumptions (U, estimates):**
- stable cached prefix of 4,500 tokens (system prompt, crew voice, canon excerpt; kept long enough to be cacheable);
- 800 dynamic input tokens;
- 600 output tokens (about 350 visible plus thinking at `effort: low`; thinking cannot be disabled on Opus 5.5);
- the recap uses 6,000 input and 800 output tokens.

**Caps:** 40 replies plus 30 recaps per month.

**Prices (V):** Opus 5.5 $4/$20, cache read $0.20. Sonnet 5.5 $2/$10, cache read $0.10. Haiku 5.5 $0.10/$0.50. Batch is −50%. The "miss" columns assume cache writes at 1.25× input.

| Model | Reply (cache hit … miss) | Recap, batch (hit … miss) | **Per subscriber per month** |
|---|---|---|---|
| **claude-opus-5-5** (default) | $0.016 … $0.038 | $0.012 … $0.020 | **$1.00 – $2.11** |
| claude-sonnet-5-5 | $0.008 … $0.019 | $0.006 … $0.010 | $0.50 – $1.06 |
| claude-haiku-5-5 | about $0.0008 | about $0.0004 | about $0.04 – $0.05 |

**Net revenue per subscriber** after about 15% Play fees (10% service + 5% billing) and VAT already included in the price (U for the exact Turkish fee):

| Tier | Gross | Net | Opus AI share of net |
|---|---|---|---|
| Global (US, tax added on top) | $4.99 | ≈ $4.24 | 24–50% |
| EU (20% VAT included) | €/$4.99 | ≈ $3.53 | 28–60% |
| Turkey (20% KDV included, about $2.50 equivalent in TRY) | ≈ $2.50 | ≈ $1.77 | **56–119%: not viable at these caps** |

**Recommendation, without choosing a model for you:**
- Keep the base Explorers' Society subscription **AI-free** (cosmetics, extra expedition slots, Atlas print credits).
- Sell **"Correspondent" as a higher tier**, or as a global-only add-on with Opus 5.5 at tight caps (for example 15 replies plus nightly recaps, about $0.60–1.17 per month).
- If you want AI in the Turkish tier, the choice is: Sonnet 5.5 (about half of Opus) or Haiku 5.5 (about 2–3% of net) for recaps only, while Opus writes the in-voice replies.
- **This is your cost decision.** The difference between models is mainly prose quality and voice consistency, and should be measured on a sample of real letters before deciding.

---

## 8. Free-tier capacity and the first paid upgrade

Per-DAU budget assumption (U): 4 opens a day; each open does 1 sync plus about 2 mutations.

| Resource (Free, per day) | Use per DAU | DAU at the limit |
|---|---|---|
| Worker requests, 100k | about 12 (static assets do not count, V) | ~8,300 |
| D1 rows written, 100k (indexes add writes) | naive about 47 → **optimized about 20** (lazy accrual, crew state batched into the sync write, quarter partitions) | **~2,100 → ~5,000** |
| D1 rows read, 5M | about 200 (indexed queries only; full scans count every row) | ~25,000 |
| D1 storage, 500 MB per database | ~2–5 KB/day/DAU | Quarterly partitions plus archiving needed beyond about 2,000 DAU |
| DO requests, 100k | about 1–2 (discoveries, orders) plus alarms | ~50,000 |
| Play Integrity, 10k (App Check TTL 24 h plus high-value checks) | about 1.5 | ~6,600 → request an increase |
| Workers AI, 10k neurons | about 9 neurons per name check | ~1,000 name checks a day, shared with the art batch |
| CPU, 10 ms per request | JSON, zod, JWT verify (WebCrypto is native) | Fits if heavy work stays in DO alarms |
| FCM, Auth, Crashlytics, App Distribution | Free | — |

**Result:** plan for about 2,000 DAU on Free, rising to about 4,000–5,000 with the optimizations. When a limit is hit, operations **fail with errors rather than charges** (V), so the app needs a graceful "the camp is resting" state. Alerts fire at 70% of every quota.

**First paid upgrade: Workers Paid at $5/month (V).** It includes 10M requests/month (about 27k DAU at 12 requests), D1 50M rows written/month (about 80k DAU at 20 rows), 25B rows read, and 10 GB databases. Overage rates are U, so check the pricing page. **About 20–25k DAU for $5–10/month**, payable with a Turkish debit card.

**Next upgrades, in order:**
1. Workers AI paid neurons ($0.011 per 1k, V) for more art and moderation;
2. R2 for user-facing media and the print shop (U on card);
3. Real-time developer notifications through Pub/Sub (needs Cloud billing, U);
4. Claude API for premium AI;
5. a paid pentest;
6. Apple Developer Program for iOS.

---

## 9. Testing and CI/CD from the weak Windows laptop

**Local loop:**
- Flutter SDK, VS Code and Claude Code; **no Android Studio, no emulator**.
- Fast UI iteration with `flutter run -d chrome` (shaders on web: U for parity, so always confirm on the phone).
- On the phone: wireless debugging and `flutter run` for hot reload, with Gradle limited to `-Xmx2g` and the daemon stopped when idle. The first build is slow (10–20 minutes, U); later builds are incremental.

**GitHub Actions (private repo, about 2,000 minutes/month):**
1. `pr.yml`:
   - `flutter analyze`, unit and widget tests, **golden tests for shaders and plates** (Linux, deterministic seeds);
   - `tr_morph` golden tests, RNG cross-language vectors;
   - backend `tsc` and `vitest-pool-workers`;
   - content validation, grammar fuzz, economy simulation;
   - `semgrep`, `osv-scanner`, `gitleaks`.
2. `main.yml`:
   - build signed AAB and APK (obfuscated);
   - upload symbols to Crashlytics;
   - **Firebase App Distribution** delivers the APK to the founder's phone;
   - deploy staging with `wrangler deploy --env staging` and D1 migrations;
   - ZAP baseline scan;
   - MobSF scan.
3. `release.yml` (tag):
   - `fastlane supply` or the Play Developer API uploads to the internal, then closed, then production tracks;
   - production Worker deploy with a pre-deploy D1 Time Travel bookmark;
   - signed content packs to Static Assets.
4. `devices.yml` (nightly): `integration_test` smoke tests and frame-timing runs on **Firebase Test Lab**, using 5 physical and 10 virtual runs per day free (V), including one low-end device.
5. `art-batch.yml` (nightly): FLUX candidates from Workers AI saved as artifacts.
6. `anchor.yml` (nightly): commits the ledger hash-chain head and exports and encrypts closed ledger partitions.

**iOS later:** Codemagic gives 500 free macOS minutes/month (V), plus the Apple membership.

---

## 10. Observability

- **Client:** Crashlytics (crashes and non-fatal errors), Firebase Performance (frame times, slow and frozen frames by device), Play Console Android vitals, and Analytics only with consent and a minimal event set.
- **Server:** structured JSON logs from Workers (retention on Free is U), **an invariants Cron** (ledger sums, supply growth, feed freshness, quota percentages, error rate, auction health), and an economy dashboard in the admin console.
- **Alerts:** a Telegram bot (free) or FCM to the founder's admin build. External uptime from a free monitor (U).
- **Tracing:** the request id is propagated client → Worker → DO → D1 and recorded in the `audit_log` meta.

---

## 11. Honest weaknesses and risks

1. **"AAA" is art direction, not asset volume.** With no illustrator, quality depends on shader craft and curation. Hiring a human illustrator for key art is the first revenue-funded creative spend.
2. **Impeller GLES driver bugs** on some budget Mali and PowerVR devices. Mitigations: device denylist, Low tier, Test Lab coverage.
3. **The free tier fits a few thousand DAU, not a launch spike.** A feature in the store or a viral moment needs the $5 plan the same day. Keep a debit card ready.
4. **Market-data terms for BTC and PAXG are unverified.** Read them before launch; displaying derived indices lowers the exposure.
5. **Play Integrity quota and App Check** must be set up early. The quota increase can take about a week (V).
6. **Writing content with Claude Code is constrained by plan usage limits.** Three seasons of story needs a sustained authoring schedule.
7. **Solo-founder security:** no second reviewer, the pentest is deferred, and admin is one person with time-delay controls. Being honest: residual risk is real.
8. **Legal unknowns:** the KVKK cross-border regime, VERBİS, 20/B tax setup, and currency naming. Get a one-off professional check as soon as revenue allows.
9. **Dependence on Cloudflare and Firebase** (two vendors, both with free tiers that can change). The OpenAPI contract and plain SQL keep a migration to Postgres (for example Supabase) feasible.
10. **The Android developer verification programme** (U) may affect APK sideloading through App Distribution later. A Play-registered identity should satisfy it.

---

## 12. Suggested build order

1. **M0, about 2 weeks:**
   - set up the repo, CI and Firebase project;
   - build a "hello globe" shader on the founder's phone;
   - Worker `/sync` with Auth and App Check;
   - register the Play account ($25) and start recruiting 12 testers now.
2. **M1:**
   - weather feed, city selection, sky harvest with the lazy ledger;
   - letters v1 (storylets, grammar, `tr_morph`), species plates;
   - name moderation pipeline.
3. **M2:**
   - patrons, crafting, the batch-auction exchange;
   - reconciliation, admin console.
4. **M3:**
   - market weather, world events, encrypted chapters;
   - closed test (14 days or more);
   - subscription (AI-free).
5. **After revenue:** Workers Paid, the Correspondent AI tier (after your model decision), pentest, iOS, print shop.

---

## Sources

- [Google Play: app testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Google Play developer registration (card types)](https://support.google.com/googleplay/android-developer/answer/9306917)
- [Google Play service fees, 2026](https://support.google.com/googleplay/android-developer/answer/16954621)
- [Google Türkiye blog, 20 Nov 2026: Play changes for Turkey](https://blog.google/intl/tr-tr/sirket-haberleri/google-play-is-modeli-ile-ilgili-guncellemeler/)
- [Android Developers Blog: A new era for choice and openness](https://android-developers.googleblog.com/2026/03/a-new-era-for-choice-and-openness.html)
- [Play Integrity quota limits](https://developer.android.com/google/play/integrity/quota-limits)
- [Play Integrity overview](https://developer.android.com/google/play/integrity/overview)
- [RuntimeShader (API 33)](https://developer.android.com/reference/kotlin/android/graphics/RuntimeShader)
- [AGSL guide](https://developer.android.com/develop/ui/views/graphics/agsl)
- [Kotlin Slack: AGSL backport question](https://slack-chats.kotlinlang.org/t/16030975/hi-there-guys-i-have-a-design-use-case-that-seems-like-a-per)
- [StatCounter: Android versions in Turkey](https://gs.statcounter.com/android-version-market-share/mobile-tablet/turkey)
- [Flutter 3.50.0 release notes](https://docs.flutter.dev/release/release-notes/release-notes-3.50.0.md)
- [What's new in Flutter 3.29 (GLES fallback)](https://flutter.dev/blog/whats-new-in-flutter-3-29)
- [What's new in Flutter 3.44](https://flutter.dev/blog/whats-new-in-flutter-3-44)
- [flutter-announce](https://groups.google.com/g/flutter-announce)
- [Flutter minSdk policy](https://flutter.googlesource.com/mirrors/flutter/+/HEAD/docs/platforms/android/Update-Android-MinSdk-Version.md)
- [Compose Multiplatform 1.8.0 (iOS stable)](https://blog.jetbrains.com/kotlin/2025/05/compose-multiplatform-1-8-0-released-compose-multiplatform-for-ios-is-stable-and-production-ready/)
- [Shaders in Compose Multiplatform](https://proandroiddev.com/how-to-implement-shaders-in-compose-multiplatform-android-ios-desktop-web-c86a36dd9666)
- [Rive Flutter (rive_native)](https://rive.app/docs/runtimes/flutter/rive-native)
- [Rive pricing](https://rive.app/pricing)
- [Flame v1.38.1 news](https://gamedev.net/news/5334-flame-engine-v1381-released/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits)
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits)
- [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Cloudflare billing FAQ](https://developers.cloudflare.com/billing/understand/faq/)
- [R2 setup guide 2026 (third-party)](https://tech-insider.org/how-to-set-up-cloudflare-r2-2026/)
- [MET Norway Terms of Service](https://api.met.no/doc/TermsOfService)
- [MET Norway License](https://api.met.no/doc/License)
- [Frankfurter](https://frankfurter.dev/)
- [CoinGecko API pricing](https://www.coingecko.com/en/api/pricing)
- [MetalCharts free metals API](https://metalcharts.org/free-metals-api)
- [TCMB EVDS web service guide](https://evds2.tcmb.gov.tr/help/videos/EVDS_Web_Service_Usage_Guide.pdf)
- [Kraken WebSocket market data](https://support.kraken.com/el/articles/360022327631-websocket-api-v1-market-data-feed-example)
- [Supabase pricing](https://supabase.com/pricing)
- [Firebase pricing](https://firebase.google.com/pricing)
- [Firebase Test Lab quotas](https://firebase.google.com/docs/test-lab/usage-quotas-pricing)
- [Pub/Sub pricing](https://cloud.google.com/pubsub/pricing)
- [Perspective API (sunset)](https://perspectiveapi.com/)
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [GitHub Actions pricing update](https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/)
- [Codemagic pricing](https://docs.codemagic.io/billing/pricing/)
- [Mobil uygulama gelirleri vergilendirmesi (Muhasebenews)](https://www.muhasebenews.com/?p=171723)
- Claude API model prices: the bundled `claude-api` skill's model table (cached 2026-11-03), which matches the prices in the brief.