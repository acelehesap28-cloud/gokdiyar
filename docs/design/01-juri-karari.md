# Jüri kararı ve bütünleşik tasarım (İngilizce)

> Kaynak: tasarım workflow'u wf_a0acc293-ed5, 7 Aralık 2026. Onaylı planın (00-onayli-plan.md) ayrıntılı dayanağıdır. Kurucu kararlarıyla çelişen yerlerde onaylı plan geçerlidir (ör. lansman ücretsiz, davetiye sınırı, kapsam sabit).

## Decision

DECISION: a justified hybrid. The client follows the code-first document: Flutter 3.50.x (Dart 3.13), using Impeller where the device supports it and GLSL fragment shaders for the painted look. The backend runs on Cloudflare's free plan and takes its core from the engine-first document: one single-writer 'Economy' Durable Object (DO) holds the double-entry ledger, the hourly Exchange Bell auction, the patron desks and House currency exchange. D1 holds the world tiles, the Atlas, players, crew memory and weather windows. Firebase on the Spark plan, which needs no payment method (V), provides Auth, App Check with Play Integrity, FCM, Crashlytics and App Distribution. The game-systems document becomes the economy and story specification, with the contradictions fixed (list below).

WHY FLUTTER
1. The look is carried by shaders. Flutter's custom fragment shaders run on both Skia and Impeller, including the OpenGL ES path. That path is used below Android 10 and on devices without Vulkan (V, Flutter docs). Compose's AGSL needs Android 13 (API 33) or newer, and Android 11–12 alone is about 17–21% of Turkish devices (StatCounter, as checked in the code-first document).
2. About 70% of the product is text and UI: letters, Atlas, exchange, patrons, subscriptions, settings and account deletion. Flutter is fastest at this and has mature TalkBack accessibility.
3. First-party plugins cover sign-in, App Check (Play Integrity), FCM, Crashlytics and billing. in_app_purchase_android ships Play Billing Library 9.1.0 (V). So there is no hand-written native security bridge.
4. Dart and Flutter are very easy for an AI to drive from text alone: CLI tools, static analysis, tests, and a web preview that runs on the weak laptop.
5. The same code and shaders compile for iOS (Metal) later.

WHY NOT GODOT
Godot would win for a scene-heavy, real-time game. Here it adds costs this product doesn't need:
- a self-maintained Kotlin bridge for sign-in, Play Integrity, FCM and notifications, and no App Check SDK;
- the official billing plugin's Play Billing Library version is unverified (a community plugin lists PBL 8.3);
- forum reports say TalkBack does not work with Godot on Android;
- Godot 4.8 is still at RC2 in December 2026 (V);
- scene files written by an AI (.tscn with UIDs) are fragile, and models mix up Godot 3 and Godot 4 APIs;
- UI-heavy screens are slower to build, and iOS needs separate Swift plugins.

WHAT WE ACCEPT
- Fragment-only shaders: no vertex shaders and no 3D engine. 'AAA' therefore means premium stylized 2.5D art direction, not a volume of 3D assets.
- Falsifiable gate: a week-2 spike must show the globe, a watercolor plate and an ink letter at 50 fps or more (Medium tier) on the founder's phone, and 30 fps or more (Low tier) on a 3 GB test device. If it fails after fixes, we re-evaluate Godot; its spike plan is ready.

COST
- $0/month until roughly 2,000 DAU.
- The only unavoidable cost is Google Play's $25 one-time fee. It needs a card that is not prepaid; Google says 'Google Play does not accept prepaid cards' (V).
- The first upgrade is Workers Paid at $5/month (V), roughly the net of 4–5 Turkish subscribers.

INTEGRATION FIXES
1. Exchange: one hourly Exchange Bell batch auction. This replaces the code-first 15-minute auction and the engine-first continuous order book.
2. No player-to-player currency market. The code-first 'scrip pair' books are dropped; the House converts at a capped, smoothed fixing.
3. Ledger moved from D1 to the Economy DO. The auction now settles inside the same transaction, with no escrow outbox.
4. WorldRegion DOs dropped. D1 resolves first-discoverer races with a conflict-free insert.
5. Silver added as a sixth currency (Lantern Guild drams). The founder asked for it; the game design had left it out.
6. Crew: 4 core characters at launch, with the other 4 as non-player characters (NPCs), instead of 8 to choose from. No faces are drawn.
7. The real 2 Aug 2027 eclipse becomes a fixed-date set piece. It could never have been season 4 if season 1 starts in mid-2027.
8. Feeds: economic effects use lagged daily closes. Polling every 5 minutes is dropped; hourly data drives visuals only.
9. Gold and silver come from MetalCharts, whose free tier explicitly allows commercial use (V). PAXG via an exchange is dropped.
10. The TRY feed is dropped.
11. R2 and Cloudflare Access are deferred because they may need a payment method.
12. Budget governor: Cloudflare's Analytics API plus a KV flag replace a DO that counted every request.
13. Firebase Analytics is dropped in v1.
14. Free-tier capacity, premium-AI cost and Play fees are recomputed with verified numbers.

## Approaches

### A. Code-first: Flutter 3.50 + Cloudflare Workers (ledger in D1; Durable Objects for regions, market and feeds)

**Summary:** Flutter client with GLSL fragment shaders and Flame for the map. Hono/TypeScript Workers backend. Ledger in quarterly D1 databases. Market auction every 15 minutes in a singleton DO. WorldRegion DOs per city cluster. Firebase Auth + App Check. Encrypted chapter packs. Content written at build time with Claude Code.

**Strengths:** Shaders run on both the Vulkan and OpenGL ES paths, including devices below Android 10 (V). Strongest framework for text and UI. Official plugins for sign-in, App Check, FCM, Crashlytics and billing (in_app_purchase_android uses PBL 9.1.0, V). CLI-first and AI-drivable. Web preview runs on the weak laptop. Same code and shaders go to iOS. D1 batches are atomic and count as one query (V). D1 Time Travel gives 7 days of restore on free (V).

**Weaknesses:** Fragment-only shaders: no vertex shaders, no 3D, and ImageFilter.shader works on Impeller only (V). Ledger in D1 with matching in a DO needs an escrow/outbox saga. Quarterly partition databases break atomicity if balances and postings live in different databases. The 15-minute auction and player-to-player scrip books conflict with the game design's anti-speculation rules. WorldRegion DOs are unnecessary. BTC/PAXG polling every 5 minutes is wasteful, and PAXG licence terms are unverified. Firebase Analytics adds KVKK burden. Runtime moderation relies on Llama Guard, which lacks Turkish (U).

**Verdict:** Chosen as the foundation: the whole client and most of the backend topology, with the changes listed in the decision.

### B. Engine-first: Godot 4.7 (GDScript, Compatibility renderer) + Cloudflare (single Economy DO)

**Summary:** Godot client with text-based scenes and shaders and a custom Kotlin plugin (sign-in, Integrity, FCM, notifications). Billing through a plugin. Economy ledger and continuous order books in one DO. Custom ES256 JWT auth. Budget-governor DO. Exports and screenshots from headless CI.

**Strengths:** Richer renderer: 2D lights, particles, real 3D, post-processing. Light editor. MIT licence with no splash screen. Every project file is text. Headless export with no licence activation. CI screenshot loop that Claude can read. Single-writer Economy DO gives atomic settlement. Budget-governor and performance-budget ideas.

**Weaknesses:** Own native bridge to maintain, and no App Check SDK. Official billing plugin's PBL version unverified (community AndroidIAPP lists PBL 8.3). Forum reports say TalkBack fails on Android. 4.8 still RC2 in Dec 2026 (V). Models confuse Godot 3 and 4 APIs; hand-written .tscn/UID files are fragile. GDScript is easily extracted from the package; encrypting it needs custom-built export templates. UI-heavy screens and iOS (Swift plugins) are slower. A continuous book with 60-second NPC quotes is more exploitable than a batch auction. Custom auth means more security code. A governor DO hit on every request doubles DO request use.

**Verdict:** Rejected as the client. Adopted from it: single-writer Economy DO, degrade modes, performance budgets, 16 KB alignment check, CI screenshot review.

### C. CHOSEN HYBRID: Flutter client (A) + Cloudflare free backend with the Economy DO from B + game-systems rules

**Summary:** Flutter app. api Worker (Hono, zod, jose). One Economy DO for ledger, hourly Exchange Bell, patron desks and House FX. One Feeds DO. D1 for world, Atlas, players, crew memory and weather windows. Static Assets for signed content packs. Firebase Spark for Auth, App Check, FCM, Crashlytics, App Distribution, Remote Config. GitHub Actions for CI/CD.

**Strengths:** Every value movement, including auction settlement, happens in one single-threaded transaction. Separate free write budgets for the DO (100k rows/day) and D1 (100k rows/day), about 3,300 DAU in theory. Hitting a free limit causes errors, never bills (V). Least custom security code. Fastest path to a playable slice (about 6 weeks, U). iOS-ready.

**Weaknesses:** Free-plan DO CPU is documented inconsistently: 30 s default on the limits page versus 'same as Workers' (10 ms) in the FAQ (U), so all work is chunked to fit 10 ms. DO point-in-time recovery on Free unverified, so we ship the ledger incrementally to D1 archive and Git. 1 GB per-object storage on Free (FAQ), so a 90-day hot window. One hot object; the soft limit of 1,000 requests/s is far above need until about 50k DAU, then shard.

**Verdict:** SELECTED. Fallback if DO CPU or recovery limits bite: move the ledger to D1 and keep the Bell in a DO that settles each fill as an idempotent D1 batch.

### D. Native Kotlin + Jetpack Compose

**Summary:** Native Android UI with AGSL RuntimeShader for effects.

**Strengths:** Smallest APK, best platform ergonomics, first-class Play APIs.

**Weaknesses:** RuntimeShader/AGSL needs Android 13 (API 33) with no backport, so roughly a fifth or more of Turkish devices lose the core look. No iOS reuse (a rewrite). Gradle and Android Studio are the heaviest load for a 7 GB laptop.

**Verdict:** Rejected.

### E. Unity 6 URP

**Summary:** Full engine with Shader Graph and VFX Graph, built in CI.

**Strengths:** Most mature mobile 3D and VFX tooling; Unity IAP covers both stores.

**Weaknesses:** 8 GB RAM recommended for the editor (V, engine-first). Scenes and prefabs are GUID-heavy YAML that is hard to write without the editor. Personal-licence activation in CI is fragile (V, engine-first). Heavy installs and slow builds. Mostly GUI-driven.

**Verdict:** Rejected.

### F. Flutter shell + embedded Godot scenes

**Summary:** Flutter for UI, Godot as a library for the globe and map.

**Strengths:** Godot rendering where it matters, Flutter UI elsewhere.

**Weaknesses:** Two runtimes in memory on 3–4 GB phones, a bigger APK, two toolchains and two native bridges. No budget to maintain both.

**Verdict:** Rejected.

### G. Supabase (Postgres) as the primary backend

**Summary:** Postgres transactions, Auth, Realtime, Edge Functions on the free tier.

**Strengths:** Real SQL transactions and row locks; easy ad-hoc queries.

**Weaknesses:** 500 MB, pauses after 7 days of inactivity, no backups on free, Edge Function invocation quotas too small for API traffic.

**Verdict:** Rejected as primary. Kept as the migration target: Hono runs on Node and the SQLite schemas port to Postgres.

## Client architecture

FRAMEWORK
- Flutter 3.50.x stable (released 11 Nov 2026; 3.50.1 on 20 Nov) with Dart 3.13 (V). Pin exact versions in pubspec.lock at project start.

RENDERING FACTS (V, Flutter docs)
- Impeller is the default on Android 10+ (API 29+). Below that, or without usable Vulkan, Flutter falls back to the legacy OpenGL renderer.
- Custom fragment shaders run on both Skia and Impeller, including the OpenGL ES target (the y-flip is handled with IMPELLER_TARGET_OPENGLES).
- Limits: fragment shaders only, float uniforms plus sampler2D only, no UBO/SSBO, no custom tile modes.
- ImageFilter.shader works only on Impeller. So every effect also gets a Paint.shader path that runs on the legacy renderer.

SCREENS
1. Globe: one fragment shader.
   - Ray–sphere intersection over an equirectangular painted albedo (4096×2048 WebP, about 1.5 MB, generated at build time) plus a height map for relief.
   - Sun vector from real UTC, so the crew's night matches the player's night.
   - Clouds from a 256×128 sky map the server builds hourly.
   - Watercolor finish: edge darkening, granulation, paper grain, ink contours.
   - Medium and High tiers render at 0.6–0.8 scale. Low plays a 64-frame sprite sheet rendered headlessly in CI.
2. Expedition map and camp: Flame (pinned version) for camera, parallax layers and tap targets.
   - Weather is drawn by procedural shader overlays (rain streaks, fog noise, snow), not particle systems.
   - Fireflies and sparks use pooled Canvas.drawAtlas sprites.
3. Letters:
   - ink-reveal shader along the text baseline;
   - page-curl turns;
   - CC0 paper textures;
   - one OFL handwriting font per crew member, plus a plain 'readable' font option;
   - layouts reflow at large text sizes.
4. Species plates: genome → parts drawn on Canvas → watercolor shader → PNG rendered once and cached on the device, so there is no per-frame cost.
5. Exchange, patrons, Atlas, settings, subscription and account deletion: standard Flutter widgets.

PERFORMANCE BUDGET
- 16.6 ms frames (60 fps), with automatic fallback to 30 fps.
- Texture memory ≤300 MB on 3 GB phones.
- Quality tier picked from a 3-second benchmark on first launch; the user can override.
- Shader warm-up runs behind the splash screen.
- A Remote Config denylist covers known-bad OpenGL drivers.
- No animation ticks while idle, to save battery.
- Cold start target: 3 s or less.

MONOREPO (Melos-style)
- apps/gokdiyar: the app, with dev, staging and prod flavors.
- apps/admin: a Flutter web console served from Static Assets.
- packages:
  - core_model: OpenAPI-generated models and int64 money types;
  - core_net: Firebase ID-token and App Check headers, UUIDv7 idempotency keys, retry with backoff, offline queue;
  - core_storage: drift/SQLite for content packs, letter archive, plate cache and the action queue;
  - core_rng: PCG32 + xxHash32, with golden vectors shared with the TypeScript server;
  - tr_morph: vowel harmony, consonant alternation, buffer letters, apostrophes, and trLower/trUpper (Dart's toLowerCase is not locale-aware);
  - content_runtime: storylet engine, grammar expander, letter and evening-recap composers;
  - species_render;
  - shaders (*.frag);
  - feature_globe, feature_map, feature_letters, feature_atlas, feature_exchange, feature_crafting, feature_patrons, feature_events, feature_settings;
  - ui_kit: design tokens, paper widgets, accessibility helpers.

LIBRARIES
- State, navigation and data: flutter_riverpod, go_router, drift, freezed/json_serializable.
- Firebase: firebase_core, firebase_auth, firebase_app_check (Play Integrity provider), firebase_messaging, firebase_crashlytics, firebase_performance, firebase_remote_config.
- Sign-in: google_sign_in, which uses Credential Manager.
- Billing: in_app_purchase. in_app_purchase_android 0.5.5 ships Play Billing Library 9.1.0 (V); Play requires PBL 8 or later for new apps and updates since 31 Aug 2026.
- Notifications: flutter_local_notifications with inexact schedules (Android 14 denies exact alarms by default, and letters don't need them).
- Other: flutter_secure_storage; intl + gen-l10n with Turkish and English ARB files.
- Not used: Firebase Analytics in v1 (own aggregate counters keep KVKK cross-border transfers small) and Rive (its editor is GUI-only).

SYNC MODEL
- One POST /v1/sync per foreground returns the day bundle, 5–15 KB gzipped. It carries:
  - balances, inventory and jar state;
  - crew qualities and world gates;
  - the Almanac, the sky map and Exchange Bell results;
  - released chapter keys.
- POST /v1/act sends up to 5 intents, each with an idempotency key.
- Content packs come from Static Assets, which are free and unlimited (V). Large packs download over Wi-Fi by default.
- Letters, plates and the evening recap are assembled on the device.

PLATFORM AND HARDENING
- minSdk at Flutter's current floor (API 24 per its policy docs; confirm). targetSdk 36, which Play requires since 31 Aug 2026.
- AAB with per-ABI splits. CI checks 16 KB page alignment and an APK size budget.
- Dart --obfuscate --split-debug-info, with symbols uploaded to Crashlytics. R8 for the Android shell.
- allowBackup off for auth state. TLS only. No certificate pinning.

ACCESSIBILITY
- TalkBack semantics on all widgets.
- Text scaling up to 200%.
- Reduced-motion mode.
- Colour-blind-safe material icons (shape plus colour).

LAPTOP WORKFLOW
- Install Flutter SDK, VS Code, Claude Code and Chrome. Run flutter analyze and flutter test locally.
- flutter run -d chrome for UI work. Shader parity on the web is unverified (U), so always confirm on the phone.
- No Android Studio, no emulator. Debug and release APKs are built in GitHub Actions and installed through Play internal testing or Firebase App Distribution.
- adb over Wi-Fi is optional. ADB installs stay allowed under Android developer verification.

iOS LATER
- Same code and shaders (compiled to Metal).
- App Check uses App Attest.
- Sign in with Apple alongside Google (Apple guideline, U).
- StoreKit through in_app_purchase.
- Builds on Codemagic's free macOS minutes.

## Backend architecture

PLATFORM
- Cloudflare Workers free plan, no card needed.
- TypeScript (strict), Hono, zod validation, jose for JWT checks.
- Tests run in the real Workers runtime with vitest + @cloudflare/vitest-pool-workers.
- One hand-maintained openapi.yaml is the contract. CI generates the TypeScript and Dart models from it and fails if they drift.

COMPONENTS
1. api Worker
   - Routes: /v1/sync, /v1/act, /v1/atlas/*, /v1/purchase/verify, /admin/api/*.
   - Verifies the Firebase ID token and the App Check JWT against cached JWKS keys.
   - Reads the governor level (KV, cached 60 s in memory), applies rate limits, then calls the Economy DO and D1.
2. Economy DO (single instance, location hint near Turkey; SQLite)
   - Holds: ledger, balances, items, orders, Bells, fills, patron desks and budgets, House FX fixings, per-player economy state (claims, probation, caps), audit log.
   - Every economic action runs in one ctx.storage.transactionSync.
     - No await inside. Awaiting would let other requests interleave.
     - SHA-256 for the hash chain uses a synchronous implementation for the same reason.
   - An hourly alarm clears the Exchange Bell. It settles fills in chunks of 100–200 per invocation, so each invocation fits a 10 ms CPU budget. The free-plan DO CPU limit is documented inconsistently (U).
   - The same alarm advances the nightly incremental-export cursor.
3. Feeds DO (single instance), driven by alarms:
   - MET Norway per active city cluster: ≤40 subrequests per invocation; Cache API per data centre; D1 weather_window rows written only when the weather changes;
   - daily FX from ECB/Frankfurter;
   - daily gold and silver from MetalCharts;
   - hourly BTC from an exchange public ticker (used only for derived values).
   - It computes the Gold River stage, the Electric Sea level and the Sky Almanac 24 hours ahead.
4. D1 'core'
   - Holds: players, crew memory, city clusters, weather windows, tiles, species, discoveries, names and moderation, reports, friends and gifts, world qualities and gates, chapter keys, market nature, feed snapshots, subscriptions, delayed admin actions.
   - Time Travel 7 days on free (V).
   - Separate D1 'archive_YYYY' databases receive the hash-chained ledger history.
5. Static Assets
   - Ed25519-signed content packs.
   - Story acts encrypted with AES-GCM, one key per chapter.
   - Art atlases, globe textures, fonts, audio, the admin web app, and legal pages (privacy, terms, web account-deletion form, attributions, security.txt).
   - Requests to static assets are free and unlimited (V).
6. Queues (free tier: 10k operations/day): moderation jobs and push fan-out.
7. Workers AI (10,000 free neurons/day, V):
   - name and message pre-moderation with Qwen3-30B-A3B, about 1 neuron per check. It is multilingual; Llama Guard 3 is listed but likely weak in Turkish (U).
   - build-time FLUX image generation called over REST.
8. KV: governor level and feature flags, at most 96 writes/day (the free limit is 1,000).
9. Cron Triggers (5 maximum on Free; each gets 10 ms CPU, V). They only start DO alarms:
   - every 15 minutes: governor usage poll through Cloudflare's GraphQL Analytics API (free availability U);
   - hourly at :05: world tick, gate checks, chapter-key release, backup kick for the Bell;
   - 00:10 UTC: day rollover (fixings, patron budgets, Almanac);
   - 03:00 UTC: incremental reconciliation and export;
   - one spare for event campaigns.

EXTERNAL CALLS
- FCM HTTP v1 topic pushes, authenticated with a service-account JWT signed through WebCrypto.
- Google Play Developer API purchases.subscriptionsv2 at purchase and on expiry, plus a daily Voided Purchases sweep. Real-time developer notifications through Pub/Sub are deferred, because a Cloud billing account is likely required (U).
- MET Norway, Frankfurter/ECB, MetalCharts, and the exchange ticker.

GOVERNOR (degrade modes)
- At 70% of any daily quota: longer sync intervals.
- At 85%: the Atlas is served from snapshots and new names are queued.
- At 95%: the economy goes read-only with an in-fiction message, 'the camp rests until dawn'. Actions wait in the device queue.
- A Telegram alert reaches the founder at 70%.

WHY NOT MORE DURABLE OBJECTS
- First-discoverer races resolve in D1 with INSERT … ON CONFLICT DO NOTHING RETURNING, because D1 has a single primary.
- Fewer objects means fewer failure modes.
- DO duration is billed only while an object is actively running; idle objects that can hibernate are free (V). So this choice is about simplicity, not cost.

CI/CD (GitHub Actions; $12/month of included compute ≈ 2,000 Linux minutes, V)
- On every PR: analysis, tests, content checks, economy simulation, security scans.
- On merge to main: wrangler deploy to staging with D1 migrations; APK to Firebase App Distribution or the Play internal track.
- On a version tag: production deploy (with a Time Travel bookmark first) and a Play release.
- Nightly: age-encrypted incremental exports to a private repo, hash-chain anchor, art batch, usage digest to Telegram.

MIGRATION PATH
- Hono runs on Node, the SQLite schemas port to Postgres, and the API contract is in OpenAPI.
- Beyond about 50k DAU, shard the Economy DO per player with an escrow saga, and add a market DO.

## Data model

ECONOMY DURABLE OBJECT (SQLite, single writer)
All amounts are INTEGER minor units:
- pence or cents for S£, A€ and F$;
- hundredths for mil (gold) and dr (silver);
- whole sats;
- milli-units for materials, so 2%/day decay never drifts through rounding. Rounding remainders go to a house_rounding account.

Tables:
- asset(id PK, kind IN currency|material|gear|survey|ai_credit, scale, transferable, decay_bp_per_day, decay_grace_days)
- account(id PK, owner_type, owner_id, asset_id, kind IN player|escrow|faucet|sink|fee_burn|house|patron|rounding, UNIQUE(owner_type, owner_id, asset_id, kind))
- balance(account_id PK, amount NOT NULL, is_system, CHECK(is_system=1 OR amount>=0))
- journal(id ULID PK, kind, idem_key UNIQUE, actor, created_at, meta JSON, prev_hash, hash). meta records the weather snapshot, the fixing used and the Bell id.
- posting(journal_id, account_id, amount ≠ 0). Postings sum to 0 per asset per journal; the code enforces it before the transaction and the nightly check verifies it.
- item(id PK, type, owner_account, bound, durability, created_journal), for non-fungible gear.
- order(id PK, player, market, side, qty, limit_price, pay_asset, status, escrow_journal, first_bell, expires_bell, idem_key UNIQUE)
- bell(hour_index, market, clearing_price, volume, status, cursor, PK(hour_index, market))
- fill(id PK, bell, order_id, qty, price, journal_id, UNIQUE(order_id, bell))
- patron_desk(patron, day, tranche, budget_remaining, demand_factor_bp, PK(patron, day, tranche))
- fixing(day, asset, rate_num, rate_den, source_hash, PK(day, asset))
- player_econ(player PK, last_claim_at, steady_draw_day, probation_until, trust_tier, caps JSON, ai_budget_month)
- export_cursor(name PK, last_journal, last_hash)
- audit_log(id PK, at, actor, action, target, reason, meta)

Hot window and compaction:
- Journals and postings older than 90 days are shipped as hash-chained NDJSON to the D1 archive and a private Git backup.
- They are then compacted into per-account opening balances.
- Sizing: ledger growth is about 1.2 KB per DAU per day. That is about 270–540 MB hot at 2,500 DAU, inside the 1 GB per-object limit on Free.

D1 'CORE' (Time Travel 7 days, V)
- player(id = Firebase UID PK, created_at, locale, cluster_id, cluster_changed_at, google_linked, trust, deleted_at, pseudonym)
- player_state(player_id PK, trust_json, bonds_json, facts_json (append-only, capped), arc_cursor, letter_cursor, updated_at)
- city_cluster(id PK, name_tr, name_en, lat4, lon4, region_id, climate_class, tz)
- weather_window(cluster_id, day, hourly TEXT of 24 codes, updated_at, PK(cluster_id, day)). Written only when the weather changes.
- tile(id PK = face/level/x/y, gen_version, first_reached_at, first_reacher, state_json)
- species(id PK = hash(genome), genome_seed, region_id, weather_type, rarity, first_discoverer, discovered_at, name_id)
- discovery(player_id, species_id, at, survey_journal, PK(player_id, species_id))
- name(id PK, target_type, target_id, proposer, text, normalized, status IN provisional|pending|approved|rejected, moderation_json, created_at, decided_at, reason)
- report(id PK, reporter, target_type, target_id, reason, created_at, status)
- friend(a, b, since, PK(a, b))
- gift(id, from_id, to_id, day, asset, qty, journal_id)
- world_quality(key PK, value, updated_at)
- gate(season, act, target, progress, opened_at, variant)
- chapter_key(chapter_id PK, key_b64, released_at)
- market_nature(day PK, gold_river_stage, electric_sea_level, silver_fens, almanac_json, inputs_hash)
- feed_snapshot(source, day, value_num, value_den, fetched_at, hash, PK(source, day))
- subscription(player_id, product_id, token_hash, state, expiry, last_verified, PK(player_id, product_id))
- admin_action(id PK, at, admin, action, payload, status, execute_after)

D1 'ARCHIVE_YYYY'
- ledger_day(day, shard, ndjson_gz, first_hash, last_hash, PK(day, shard))

KV
- governor_level and feature_flags.

CLIENT (drift/SQLite)
- pack registry (version, signature, chapter keys held);
- composed letters, kept locally so the history costs nothing;
- plate PNG cache index;
- offline action queue with idempotency keys;
- settings and consent.

STATIC ASSETS
- content packs (gzip JSON, signed, future acts encrypted);
- part atlases, globe textures, fonts, audio;
- the admin web app and legal pages.

INVARIANTS (tested on every PR and checked nightly)
- Postings sum to 0 per asset per journal.
- Player balances are never negative.
- Each balance equals the sum of its postings, for sampled players and all system accounts.
- Supply per asset equals cumulative faucets minus sinks.
- The hash chain is continuous.
- Each idempotency key applies at most once.
- Fills never exceed the order quantity.
- Escrow equals the reservations of open orders.

DETERMINISM AND PRIVACY
- Tile, species and letter seeds come from xxHash32/PCG32, with golden vectors shared between Dart and TypeScript.
- Generation is pinned by gen_version, so tiles are never regenerated.
- On account deletion, the player row is erased and ledger rows keep only the pseudonym.

## Content pipeline

PRINCIPLE
All AI writing happens at build time, inside the founder's existing Claude Code subscription. At runtime, the device assembles letters, plates and tiles deterministically, at zero marginal cost. Runtime Claude exists only in the later paid tier (see premium_ai).

REPOSITORY (private), content/
- bible/: canon.md (Turkish and English), canon_facts.yaml (atomic facts with ids and a season_visible field), timeline.yaml.
- mysteries/graph.yaml: secret → clues → world-quality gates → chapter.
- crew/<member>/: voice.md, lexicon.yaml, arc.yaml (a state machine), quirks.yaml, plus about 12 pair modules.
- storylets/*.yaml: preconditions on personal, local and global qualities; effects; weights; locale variants; review_status.
- grammars/{tr,en}/*.yaml: Tracery-like rules with typed slots and morphology tags such as {species.name|acc}.
- fragments/{tr,en}/: sentences tagged by crew member, mood, weather, biome, beat and season.
- species/: body plans, parametric part generators, palettes, Latin morphemes, habitats, economic rarity.
- economy/*.yaml: assets, recipes, patrons, price lists, sinks. One source compiles into both the server config and the client pack.
- events/ and seasons/.
- locales/ (ARB files).
- art/provenance.yaml.
- schemas/: a JSON Schema for every file type.

AUTHORING LOOP
1. The founder writes a short brief in Turkish (for example 'Aşçının ikinci perdesi: kaybolan baharat').
2. Claude Code drafts canon facts, storylets, grammar rules and fragments in batches of about 100–300 items per session. Turkish and English are each written natively, not translated.
3. CI runs:
   - JSON-Schema validation;
   - canon consistency: no reference to an unknown fact or a fact not yet visible;
   - slot resolution;
   - a grammar fuzz that expands about 100,000 letters per crew member and checks length, banned words, unresolved slots and repetition rate;
   - Turkish morphology goldens for tr_morph, with Zemberek-NLP as a CI-only validator (Apache-2.0, U);
   - the economy simulation, for economy files.
4. CI builds an HTML sample report of 1,000 random letters and plates per crew member. The founder reads it on the phone; Claude Code fixes repetition, tone and morphology.
5. The founder approves in the pull request (review_status: approved).
6. pack.ts builds the release:
   - compiles gzip JSON;
   - encrypts upcoming acts with AES-GCM, one key per chapter;
   - signs the pack with Ed25519;
   - deploys to Static Assets under content-hash file names.

LAUNCH VOLUMES (Season 1; judgment)
- 4 crew members × about 600 fragments × 2 languages ≈ 4,800 fragments.
- About 300 storylets and 12 pair modules.
- About 40 Expedition Zero letters and 30 glyph sets.
- About 120 species body plans.
- One season of patrons, recipes and events.
- Season 2 outlined; Season 3 summarized.
- Each later season adds about 200 fragments per crew member.
- Plan usage limits apply, so authoring is spread over about 10 weeks of sessions.

RUNTIME ASSEMBLY (Dart, on the device)
- Seed = xxHash(player_id, local_date, slot).
- Eligible storylets are filtered by qualities:
  - crew trust and memory facts;
  - today's weather window, as computed by the server;
  - the current season act and world gates.
- A weighted pick respects the no-repeat windows.
- Grammar slots are filled from the sync bundle: yields, species, places, river and sea states, named discoveries. tr_morph adds the case suffixes.
- The finished letter is stored locally.
- Plates: genome → parts → watercolor shader → cached PNG.
- The evening recap is built from the sync summary.
- The server computes only economic facts (spawn tables, yields, prices). It spends no CPU on prose or images.

TURKISH RULES
- Vowel harmony (front/back, rounded/unrounded).
- Consonant alternation (p/ç/t/k softening; d/t assimilation in locative and ablative).
- Buffer letters (y, n, s).
- An apostrophe before suffixes on proper nouns (for example 'Kül Fenerböceği'ni').
- Locale-aware I/ı and İ/i casing.
- Player names are letters only, so suffixes are always computable. A stored pronunciation override covers edge cases.
- A missing form is a build error, never broken text at runtime.

## Premium AI (later, revenue-funded)

RULE
- No runtime Claude calls for free users.
- Premium AI is a separate, later tier paid for by subscription revenue. Free players keep the full procedural game.
- Text only: Claude does not generate images or audio.

FEATURES
1. Courier replies: a subscriber writes a short message (280 characters or fewer) to a crew member. The in-voice reply arrives with the next courier, an hourly Message Batch, and refers to the player's real discoveries.
2. Personal dispatch: on some evenings, the procedural Camp or Campfire letter is replaced (not supplemented) by one written in the nightly batch. It is labelled 'Written with AI help'.

DESIGN
- Model: claude-opus-5-5 (the default), default effort medium. Thinking cannot be disabled on Opus 5.5 (V).
- Cached static prefix: one per crew member × language, so 8 prefixes, above the 512-token minimum (V). It holds system rules, safety rules, the voice sheet, the season canon slice and the output schema.
- Dynamic block: memory facts, today's bundle, eligible canon ids, and the player's message as delimited, untrusted data.
- Output shape: structured outputs (output_config.format) returning {paragraphs[], canon_refs[], mood, choice_card}. Forced tool_choice returns a 400 error on Opus 5.5 (V). The model has no tools.
- Per-turn operator constraints go in mid-conversation system messages, the injection-safe operator channel (V).
- A validator rejects unknown or ineligible canon ids, length breaches and banned terms. The procedural letter is then used, so the player never sees a failure.
- stop_reason 'refusal' also falls back to the procedural letter. Server-side fallbacks to another model would be a model change, which is the founder's decision.
- Player-given names never reach the model. It sees opaque tokens such as {{species:88213}}, replaced after generation.
- The only free text is the short message. It is pre-moderated (blocklists plus a Workers AI classifier) before any API call.
- Spending controls:
  - a per-user monthly budget, held as non-transferable ai_credit in the ledger;
  - a global daily kill switch;
  - an Anthropic workspace spend limit.
- Logs keep prompt hashes, not raw prompts.
- Anthropic becomes a cross-border data processor, which needs a KVKK standard contract.

PRICES (V, skill table cached 2026-11-03)
- claude-opus-5-5: $4 input / $20 output per million tokens; cache read $0.20.
- claude-sonnet-5-5: $2 / $10; cache read $0.10.
- claude-haiku-5-5: $0.10 / $0.50; cache read assumed about $0.01 (U).
- Cache writes cost 1.25× (5-minute TTL) or 2× (1-hour TTL).
- Message Batches are 50% off every token, including cache reads and writes; the discounts stack (V). Cache hits inside concurrent batches are best-effort (V).

TOKENS PER CALL (U)
- 6,000 cached prefix + 1,300 dynamic input + 1,500 output (about 500 visible including JSON, plus about 1,000 adaptive thinking at medium effort).

COST PER CALL, VIA BATCH (cache hit … cache miss)
- Opus: $0.0182 … $0.0326.
- Sonnet: $0.0091 … $0.0163.
- Haiku: about $0.0005 … $0.0008.
- Using the 1-hour TTL on the 8 shared prefixes spreads the writes over hundreds of requests, so real cost sits near the hit figure.
- Real-time calls (not batched) would cost twice as much. The courier fiction makes batching natural.

MONTHLY COST PER SUBSCRIBER
| Plan | Monthly calls | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|---|---|
| Global Society Patron, $7.99 | 50 (20 replies + 30 dispatches) | $0.91–1.63 (about $1.06 at 80% hits) | $0.46–0.82 | about $0.02–0.04 |
| Turkey Patron, ₺149.99 | 22 (10 replies + 12 dispatches) | $0.40–0.72 (about $0.46) | $0.20–0.36 | about $0.01–0.02 |

NET PRICE AFTER STORE FEES AND VAT
- Assumptions:
  - subscriptions pay a 10% service fee plus a 5% Google Play Billing fee: in the EEA, UK and US since 30 Jun 2026, and in Turkey from 31 Dec 2026 (V);
  - 20% VAT/KDV included in Turkish and EU prices;
  - exchange rates on 4 Dec 2026 (V): 1 USD = 50.997 TRY; 1 EUR = 1.080 USD.
- Results: Turkey ₺149.99 → about $2.08; US $7.99 → about $6.79; EU €7.99 → about $6.11.

AI COST AS A SHARE OF NET
| Market | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|---|
| Turkey | 19–34% | 10–17% | under 1% |
| US | 13–24% | 7–12% | under 1% |
| EU | 15–27% | 7–13% | under 1% |
- The same caps inside the base ₺99.99 Society tier (net about $1.39) would cost 29–52% of net on Opus. Not recommended.
- Sensitivity: if thinking doubles to 2,500 output tokens, Opus costs about 55% more per call. The global plan then costs about $1.41, 21% of US net.

RECOMMENDATION (not a model choice)
- Launch the Patron tier globally first, on Opus 5.5, with the caps above and batch delivery. Turkey gets the smaller caps.
- Keep the base subscription AI-free.

FLAGGED FOR THE FOUNDER (his cost decision)
- Sonnet 5.5 roughly halves the cost. Haiku 5.5 costs about 1/40 of Opus.
- Turkish in-character quality must be compared side by side on about 50 real letters before any switch.
- Lowering effort to 'low' is also a quality trade-off and is also his call.

FUNDING RULE
- The Anthropic API is prepaid by card. Turn it on only after Play payouts arrive, with a workspace spend limit and our own kill switch.
- Trigger: 150 or more subscribers, or $300/month net or more for two consecutive months.

## Data feeds and licences

GENERAL RULES
- The server fetches every feed and caches it per city or per day. The app never contacts a data source directly.
- An attribution screen lists every source.
- The game shows planet states, never real prices.

1. WEATHER: MET Norway Locationforecast 2.0
- Licence: CC BY 4.0, which allows commercial use.
- Obligations (V):
  - credit 'Data from MET Norway';
  - an identifying User-Agent with a contact URL (a project page, not personal data);
  - total traffic under 20 requests per second;
  - never re-request before the Expires header, and use If-Modified-Since;
  - coordinates at 4 decimals or fewer (5 or more returns 403 for new products);
  - mobile apps must go through a caching proxy;
  - no 'Yr' in the service name;
  - for AI-written code, a human in authority must accept the terms. That is the founder.
- Cadence:
  - per active city cluster, honouring Expires (about hourly);
  - a cron prefetch for the busiest clusters, lazy fetches on sync for the rest;
  - Cache API per data centre, plus D1 weather-window rows written only on change.
- Open-Meteo is excluded: its free tier is non-commercial.

2. CITY LIST: GeoNames cities15000, bundled in the app
- Licence: CC BY 4.0 (U).
- Cities are grouped into clusters with 4-decimal centroids. Only the cluster id leaves the device.

3. FOREIGN EXCHANGE (USD, EUR, GBP)
- Source: ECB reference rates through Frankfurter, which allows commercial use and appreciates attribution. The ECB XML can be read directly as an alternative.
- Daily, after the ECB fix. On weekends and holidays the last value is kept.
- TRY is deliberately not used in the game.

4. GOLD AND SILVER: MetalCharts free tier (V)
- Commercial use 'in your own product' is allowed on every plan, Free included.
- Attribution: a link wherever free-tier prices appear publicly.
- 200 calls a month, no card needed.
- We make 2 calls a day (gold and silver daily closes), about 60 a month. This replaces the PAXG gold proxy on exchanges.

5. BITCOIN: exchange public ticker (Kraken primary, Coinbase fallback)
- Status:
  - the public endpoints need no account (V);
  - no commercial-use or redistribution clause was found for Kraken (U);
  - Coinbase Exchange market data falls under its Market Data Terms, with formal redistribution through authorized partners (V-ish).
- Use: internal derived values only:
  - the daily close sets the sat fixing;
  - the 7-day realized-volatility percentile sets the Electric Sea level;
  - hourly changes drive visual-only shimmer.
  - Quotes are never displayed.
- Before launch: email both exchanges for written permission (free).
- CoinGecko Demo is excluded: its commercial licence comes only with paid plans.
- Fallback if permission is refused: freeze the sat fixing at its last value, and drive Electric Sea storms from NOAA SWPC geomagnetic data instead (US government data, generally public domain, U). The sea still storms, just not from BTC.

6. ASTRONOMY: computed in code
- Sun position, astronomical dusk and dawn for Star Salt, meteor-shower calendar.
- The path of the 2 Aug 2027 eclipse, from public catalogues.

7. NOT USED
- Open-Meteo free tier (non-commercial).
- LBMA official prices (licensed).
- API Ninjas free tier (no commercial use).
- CoinGecko Demo.
- Perspective API (being shut down).
- TCMB (TRY not needed).

COST AND RISK CONTROLS
- Each city cluster writes about 8 D1 rows a day; all feeds together write about 10 rows a day.
- MET traffic grows with the number of cities, not users.
- Two candidate sources per feed are kept in config.
- The in-app note reads 'planet phenomena are inspired by real-world weather and market data; not financial information'.

## Security

STANDARD
- OWASP MASVS v2 for the client (L1 baseline plus selected resilience controls) and ASVS Level 2 for the API.
- Nobody can promise zero vulnerabilities. The design minimizes attack surface, keeps the server authoritative, detects problems early and reverses them through the ledger.

WHAT WE PROTECT
- the ledger and balances;
- the Exchange Bell auction;
- Atlas names (public user-generated content);
- accounts;
- admin powers;
- secrets: service accounts, signing keys, API tokens;
- story packs (spoilers);
- free-tier quotas (availability);
- the premium-AI budget;
- personal data: Firebase UID, city cluster, purchase tokens, IP address.

WHO ATTACKS
- casual cheaters (location spoofing, modded clients);
- bot farms;
- multi-account rings;
- real-money-trading (RMT) sellers;
- trolls (offensive names);
- dataminers;
- account thieves;
- quota-exhaustion attackers;
- our own mistakes: a solo admin and AI-written code.

THREATS AND CONTROLS (STRIDE)
1. Spoofing (fake identity or app)
   - Firebase Auth: players start anonymous and must link a Google account (via Credential Manager) to trade or name things.
   - The Worker verifies ID tokens with jose against cached Google keys, checking issuer, audience and expiry. Sensitive operations require auth_time within the last hour.
   - Every call carries an App Check JWT (Play Integrity provider), with a token lifetime of about 24 h to protect the Play Integrity quota.
   - Value-moving actions need a fresh, limited-use App Check token. Its replay protection on the free Spark plan is unverified (U).
   - In v1.1, a small Kotlin channel sends Play Integrity standard requests bound to the action by requestHash. This allows tiered policy: low-integrity devices can play but not trade or name. It also enables device recall against device farms.
   - Link the Google Cloud project to the app in Play Console during the closed test, then request a higher quota (free, V).
2. Tampering
   - The server decides everything. The client sends intents only; weather, yields, prices, discoveries and fills are computed on the server.
   - Each action runs in one Economy DO transactionSync, with CHECK constraints so balances cannot go negative, and idempotency keys.
   - No await inside a transaction, and the hash chain uses a synchronous SHA-256 implementation, so requests cannot interleave.
   - Content packs are signed with Ed25519.
   - Timestamps from the client are never trusted.
3. Repudiation
   - The journal is append-only and hash-chained. The chain head is committed daily to a private Git repository.
   - An audit log records every admin and security event.
   - A request id travels from the client through the Worker and DO to D1.
4. Information disclosure
   - Minimal data: no precise location, no stored email, IP addresses kept 7 days or less.
   - TLS only. No secrets in the APK.
   - The Firebase API key is restricted to our package name and signing certificate.
   - Dart code is obfuscated. Error messages are generic.
   - Story chapters stay encrypted until the server releases their keys.
5. Denial of service and quota exhaustion
   - App Check blocks most scripted traffic.
   - The budget governor degrades gracefully at 70%, 85% and 95% of quota, ending in an in-fiction read-only mode.
   - Per-account token buckets in the Economy DO; per-IP counters in the Worker.
   - Cloudflare's free DDoS protection, plus a WAF rate-limit rule once there is a custom domain (U).
   - Hitting a free limit causes errors, never bills (V).
6. Elevation of privilege (admin abuse)
   - Admin rights only through a Firebase custom claim set by a CLI script, on a Google account protected by a passkey or 2FA.
   - Admin API routes are separate from player routes.
   - Dangerous actions are delayed 24 hours and announced in the daily digest: minting above a cap, bulk unfreezes, rule changes.
   - Ledger corrections are compensating journals only, with a mandatory reason.

GAME-SPECIFIC ABUSE
1. Location spoofing
   - Weather never comes from the device.
   - Players choose their city manually. A change has a 30-day cooldown and 72 hours of 'packing' (no harvest).
   - Field Trip mode for real travellers: 2 a month, 50% yield, with an IP-country consistency check.
   - A mismatch with Cloudflare's request.cf country/city lowers the trust score but does not block, because VPN users are legitimate.
2. Bots
   - Value is tied to real weather time: a bot cannot make it rain.
   - Daily caps and diminishing returns.
   - Weather windows are timed by the server.
   - Timing-entropy checks flag machine-like play.
3. Multi-accounting
   - New accounts have 7 days of probation (no trading or gifts).
   - Trading requires a linked Google account.
   - Gear binds when equipped.
   - Accounts linked to the same device have restricted trading.
   - Rewards grow with account age.
4. Real-money trading
   - Anonymous hourly batch auction with ±25% price bands and a House price ceiling.
   - Nothing tradable can be bought with real money.
   - Friend trades are capped (200 F$-equivalent a week, only after 14 days of friendship).
   - A nightly counterparty-graph job runs on exported data.
   - The terms of service ban RMT, and offending trades are reversed by compensating journals.
5. Exploits
   - Nightly invariant checks. A market auto-freezes on any mismatch.
   - Kill switches for trading, naming, gifts and premium AI.

NAMES AND AI SAFETY
- Name pipeline:
  - Unicode NFKC normalization, confusable-character folding, Turkish-aware casing, a leetspeak map;
  - Turkish and English blocklists;
  - a Workers AI classifier, advisory only (any malformed output goes to the human queue);
  - provisional visibility, a 48-hour report window, then approval;
  - names built from the guided morpheme builder are approved automatically;
  - report and block buttons on every name; rejections give reasons and allow appeal.
- Names never reach Claude.
- Premium messages are pre-moderated and passed as delimited, untrusted data. The model returns structured output and has no tools. Its output is validated and moderated. Budgets and a kill switch cap spending.

SECRETS
- Wrangler secrets for the Workers; GitHub encrypted secrets with environments for CI.
- A least-privilege Cloudflare API token.
- One Google service account per purpose (FCM, Play Developer API, Integrity/App Check).
- Play App Signing, with the upload key in a CI secret plus an offline backup.
- gitleaks in CI, and a key-rotation runbook.

CLIENT HARDENING
- --obfuscate --split-debug-info, with symbols uploaded to Crashlytics. R8 for the Android shell.
- No logging in release builds. allowBackup off for auth state. Network config is TLS-only.
- No certificate pinning: the risk from Cloudflare edge certificate rotation outweighs the benefit while App Check is enforced.

SUPPLY CHAIN
- Pinned lockfiles, Dependabot, osv-scanner, Semgrep CE.
- MobSF scan of every release APK; OWASP ZAP baseline scan of staging.
- Claude Code /security-review plus an independent reviewer agent on every pull request that touches the economy or auth.

PRIVACY ENGINEERING
- Consent screen. No Google Analytics in v1.
- Account deletion both in the app and on the web. Ledger rows are pseudonymized, not deleted.
- Data-subject request tools in the admin console.
- Breach runbook: notify the KVKK Board within 72 hours.

PENTEST ON ZERO BUDGET
- Publish security.txt and a vulnerability disclosure policy with safe harbour, a hall of fame and in-game cosmetic thanks.
- Coordinated disclosure for web endpoints through a free platform (U). Invite Turkish security communities.
- A professional mobile and API pentest is funded from revenue before any paid marketing: trigger at $1,500/month net or more; cost several thousand USD (U).

RESIDUAL RISK (accepted with the controls above)
- one-person admin;
- AI-written money code;
- unverified free-plan DO limits;
- datamining of content shipped to the device.

## Economy

PRINCIPLES
- Nothing in the economy is sold for real money.
- Nothing of value is decided by chance.
- No cash-out.
- The server is authoritative, with a double-entry ledger.
- Real markets appear only as weather.
- No streak loss.

1. SIX SKY MATERIALS
Triggered by the server's MET data for the player's city cluster:
| Material | Trigger | Physical trait |
|---|---|---|
| Fog Silver | fog symbol, or humidity ≥95% with low cloud | tarnishes 2%/day after 7 days unless stored in a Fog Flask |
| Rain Glass | liquid rain ≥0.5 mm/h | 3% fixed loss in caravan transport; 1% with Packing Straw |
| Sun Amber | temperature ≥ the city's 85th percentile for the month and ≥24°C | stable |
| Frost Quartz | snow, sleet or hail, or ≤ −2°C | stable; hail gives a rare tropical source |
| Wind Thread | gusts ≥ the city's 85th percentile and ≥10 m/s | frays 1%/day after 14 days in storage |
| Star Salt | cloud cover ≤20% between astronomical dusk and dawn | stable |
- A window is a run of at least 60 minutes of one weather type.
- Sky Jars fill automatically and hold 24 hours, so opening twice a day loses nothing.
- Witness bonus: +20% if the app is open during a live window, once per window type per day.

2. CLIMATE BALANCING
- Yield per window-hour = B_m × clamp((F_ref/F_local)^0.6, 0.5, 4.0).
  - F_local is the trailing 90-day hours from our own MET cache, with a Köppen-climate prior until 90 days of data exist.
  - Effect: a city with 10× more rain hours gets about 2.5× more Rain Glass, not 10×.
- Steady Draw: every player gets 4 units/day of the city's two signature materials plus 1 rotating 'trade-wind' unit.
- A monthly city value budget keeps expected output within 85–115% of 3,000 Sky Value Units (an internal unit) per month for an engaged player.
- Result: spoofing a location changes the mix of materials, not the amount.

3. SIX CURRENCIES
Themed names; every currency screen says 'in-game unit, no cash value'.
| Symbol | Name | Patron | Specialty premium | Tracks |
|---|---|---|---|---|
| S£ | Sky Sterling | Sterling Society | maps and route surveys +30% | GBP |
| A€ | Academy Euro | Euro Academy | botanical plates +30% | EUR |
| F$ | Fund Dollar | Dollar Geographic Fund | logistics and caravan records +30% | USD (the internal base unit) |
| mil | Frontier Gold | frontier traders | mineral and outpost surveys +30% | 1/1000 troy oz of gold |
| dr | Guild Silver | Lantern Guild (NEW: the founder asked for silver) | instrument and optics records +30% | 1/100 troy oz of silver |
| sat | Cartographers' Sats | Free Cartographers | night-sky and sea records +30% | 1e-8 BTC |
- TRY is never mapped to anything in the game.
- Progressive unlock: the Society and the Academy on day 1; the crew introduces the other four over the first two weeks.
- Example common Species Survey at illustrative rates (U): 12 S£ / 14 A€ / 15 F$ / 4 mil / 40 dr / 15,000 sat, each about 15–16 F$-equivalent.

4. PATRONS (the main currency source)
- Each survey can be sold once, to one patron.
- Price = season base × specialty premium × reputation (±10%) × a demand factor, clamp((target_7d/actual_7d)^0.5, 0.6, 1.5). target_7d scales with weekly active players.
- Personal contracts (3 a day) settle instantly.
- Open-desk sales settle at the Exchange Bell, pro-rata against hourly budget slices, so nobody can grab the budget at reset time.
- Each account can sell at most 15 surveys a day.
- The first discoverer earns a premium on the species' first survey; it decays as more players discover the same species.

5. PATRON SHOPS (sinks)
Prices are fixed for the season, in each patron's own currency:
- Sterling Society: Theodolite licence 40 S£.
- Euro Academy: Herbarium Press licence 35 A€.
- Dollar Fund: Caravan Permit 25 F$ per trip.
- Frontier traders: outpost claim 60 mil (v1.1).
- Lantern Guild: lantern mantle 15 dr, plus lens kits.
- Free Cartographers: secret route charts 20,000 sat.

6. CRAFTING
- Tier 1 components (10–60 minutes to craft):
  - Fog Flask = 3 Fog Silver + 1 Rain Glass
  - Glass Lens = 4 Rain Glass + 1 Sun Amber
  - Amber Resin = 3 Sun Amber
  - Frost Weave = 2 Frost Quartz + 2 Wind Thread
  - Star Ink = 2 Star Salt + 1 Fog Silver
  - Wind Rope = 4 Wind Thread
  - Packing Straw = 2 Wind Thread + 1 Sun Amber
- Tier 2 gear: durability of 10 expeditions; repair costs 30% of the inputs.
  - Storm Cloak
  - Star Lantern (needs a lantern mantle)
  - Marsh Boots
  - Theodolite (+ Society licence)
  - Herbarium Press (+ Academy licence)
- Tier 3 expedition kits use up gear durability, Cook's Rations and a permit.
- One kit needs all six weather types and at least two currencies, so nobody is self-sufficient. This is the daily cross-climate trade engine.

7. SKY EXCHANGE
- Six material markets, quoted internally in F$ and displayed in all six currencies at the fixing.
- Orders can be placed in any currency; conversion costs the fixing plus 1%.
- Exchange Bell: an hourly uniform-price batch auction.
  - It picks the price that maximizes traded volume.
  - Tie-breaks in order: smallest imbalance, then nearest the reference price, then the lower price.
  - When one side is oversubscribed, fills are shared pro-rata, in a deterministic order hash.
- Matching is anonymous.
- Price band: ±25% of the 7-day volume-weighted average price.
- Fee 1.5%, burned.
- At most 20 open orders per account; orders live for up to 24 Bells.
- Offer Board for 'sell now at the next Bell'.
- The House stands ready to buy at 0.4× the season reference price (budget-capped) and to sell at 2.5×.

8. CURRENCY CONVERSION
- Only through the House: daily fixing ±1.5% spread, capped at 300 F$-equivalent per account per day. The cap rises with Society Rank.
- There is no player-to-player currency market.

9. THE PEG
- Fixing = the 30-day moving average of the real reference, lagged one day.
- Daily movement capped at ±1% for FX, gold and silver, and ±2% for sats.
- Purchasing power comes mostly from season-fixed patron price lists and prices players set for materials.
- So knowing real markets gives no edge. A CI simulation agent that 'knows' real prices must earn no more than the spread.

10. MARKETS AS NATURE
- Rules: symmetric, lagged, published 24 hours ahead in the Sky Almanac, and at most 10–13% of all material inflow.
- Gold River (stages 1–5), from the 20-day % change in gold:
  - flood: Gold Silt reagent appears and fords close;
  - low water: Hushed relics are exposed (story items).
- Electric Sea (storm level 0–5), from the 7-day BTC realized-volatility percentile:
  - storm: sea routes close and Volt Pearls wash up afterwards; level 5 triggers a world co-op event;
  - calm: Calm Bloom species appear.
- v1.1:
  - Silver Fens, from the 30-day silver trend;
  - Trade Winds, from EUR/USD and GBP/USD daily moves, change caravan times by ±10%.
- Intraday real moves only animate visuals, with no economic effect.
- The game never says 'gold is up' and never shows real prices.

11. SINKS
- crafting;
- durability and repair;
- the 1.5% Exchange fee, 1% conversion fee and 1.5% FX spread, all burned;
- tarnish, fraying and breakage;
- permits and tolls;
- warehouse rent above base storage;
- patron licences;
- crew wages paid in specific currencies;
- Atlas filing fee of 2 S£, refunded if the name is rejected;
- prestige monuments;
- season-end Gala donations that open story gates.

12. CONTROL TARGETS
All levers are config, changeable without an app update.
- Season sinks ≥90% of faucets.
- Sky Price Index drift within ±5% per season.
- Money per weekly active player growing ≤3% a month.
- Wealth Gini alert above 0.65.
- Levers: patron base prices, the demand exponent, fees, House floor and ceiling, recipe costs, decay rates.
- Seasonal partial reset: contracts, bounties and leaderboards reset. Atlas names, ranks, cosmetics, crew memory and currencies persist.

13. ABUSE ECONOMICS
- Value is bounded by real weather time.
- Probation, bound gear, non-transferable naming credit.
- Directed trades only between friends of 14+ days, capped weekly, within the price band.
- Caravans are publicly visible (v1.1).
- Anonymous batch matching plus the House ceiling cap how much value RMT can extract.

14. ECONOMY AS CODE
- One YAML source compiles into both the server config and the client pack.
- The TypeScript simulation imports the same pricing functions the server runs, and gates every change in CI.

## Story

THESIS
The world explains the economy, and the economy is the story. Players never feel 'the story part' and 'the economy part' as two separate apps.

WORLD BIBLE
- Gokdiyar: from Turkish gök ('sky') and diyar ('land').
- A slow, dense atmosphere threaded with the Sky Lattice: floating mineral spores that turn weather into matter. This is the in-world reason sky materials exist.
- No sapient natives live there today.
- Tone: wonder, naturalism, melancholy curiosity. Not conquest.
- Explorers' Code: 'We map; we do not take. What the sky gives, it gives again.' Camps, not colonies; stewardship claims expire.
- The Hushed: a vanished civilization that spoke in weather (Weather Glyphs, Lantern Spires). It fell because it hoarded the sky. This is the lore reason for tarnish and the other anti-hoarding sinks.
- Expedition Zero: the first Earth crew, lost 12 years ago. Their letters turn up in cairns.
- The Mirror:
  - the Lattice resonates with distant skies, so each crew's region takes on the weather of its patron's real sky;
  - the Hushed tuned the Gold River to what people keep, and the Electric Sea to what people fear and wager;
  - so the lore itself says markets are weather to watch, not to bet on.

CAST (change: 4 core characters at launch instead of 8 to choose from)
Why: depth per character doubles within the writing budget, and the whole community shares one cast to talk about.
- Selin Aydın, cartographer (Istanbul). Precise, dry humour, ink purist. Her mother was Expedition Zero's mapmaker; obsession slowly turns into peace.
- Dr. Amara Okoye, botanist (Lagos and London). Rhapsodic, loves Latin names. Plants respond to the crew's moods; she must choose between sending samples to the Academy and keeping them alive.
- Mateo Quispe, scout (Cusco). Restless, laconic, brave. Injured in Act III; learns to rely on others.
- Lin Bao, cook (Penang). The camp's philosopher; his recipe book is the crew's memory. He knew Expedition Zero, and this is his last expedition.
- The other four become recurring non-player characters, and can be chosen as crew in v1.5:
  - Rhys Calloway: Sterling Society liaison, in debt to the Society.
  - Jun Morikawa: Academy correspondent who writes haiku-length notes.
  - Freya Lindqvist: scout of the rival Tromsø camp, central to the Electric Sea storm.
  - Hamid Karimi: cook at the Landfall base, who sends recipes.

CONVENTIONS
- Companion cast: every player has 'the crew', inside a shared world. Other patrons appear through the Atlas, gifts, storms and the Chronicle, never as duplicate Selins.
- No faces in v1. The crew appears through hands, silhouettes, handwriting, tools and sketches of each other. This costs nothing and adds mystery. Portraits come only if an illustrator is funded.

MEMORY PER PLAYER (a few KB)
- trust[member], from 0 to 5;
- bonds[pair], from −2 to +3;
- append-only facts: species named, injuries, choices made;
- a no-repeat history.
- An arc beat unlocks when season_act ≥ N, trust ≥ T and the trigger facts exist. So the story is personal and still in step with the world.
- About 12 authored pair modules, for example: Selin and Lin share history; Selin and Mateo move from friction to respect; Amara and Lin keep a garden together.

SEASONS
- 10 weeks with 5 acts, plus a week-11 interlude.
- Each act opens on a community gate or a fallback date, whichever comes first.
- Both outcomes are canon: meeting the gate gives the 'bright' variant, the fallback gives the 'dim' one. Both are recorded in the Chronicle.
- Gate targets scale with weekly active players, so a small launch community can still open acts.

Season 1, 'The Fog Letters': who builds the cairns?
| Act | Story | Gate example (fallback day) |
|---|---|---|
| I. Landfall | crews land on the Mistcoast; first species named; Selin finds a strange cairn | 10,000 species named (day 15) |
| II. The Glass Marshes | rain fills the canyons; glyph stones appear, each fragment only in one weather | 30 glyphs assembled from fragments of 4 climates (day 29) |
| III. Expedition Zero | the cairn letters are deciphered | 1,000 players complete the first letter set (day 43) |
| IV. Storm on the Electric Sea | market-driven or scheduled storm; co-op wall build | 2M Wind Rope-equivalent in 72 hours (fixed date) |
| V. The Fog Beacon | the beacon is built and reveals a Lantern Spire | 2M Fog Silver + 500k Star Salt (day 68) |

Later seasons:
- S2 'The Listening Sky': why does the planet mirror our skies?
- S3 'The Drowned Ledger': Gold River relics are Hushed ledgers. The Hushed hoarded the sky until the Lattice starved; a community 'flow' project follows.
- S4 'Expedition Zero Found'.
- S5+ 'The Mirror Turns': community behaviour shapes future nature. The game never claims to affect real markets.

Fix for the eclipse: the real total solar eclipse of 2 Aug 2027 (Spain, North Africa, Egypt, Saudi Arabia; up to 6 min 23 s of totality) cannot be season 4 if season 1 starts in mid-2027. It becomes 'The Long Shadow': a fixed-date set piece written to land in whichever act is live. Spires flicker during totality, foreshadowing S2. Players inside the real path of totality get unique creatures.

WORLD EVENTS
- Electric Sea storms: the BTC volatility percentile reaches 90 or more (lagged), or a scheduled storm if none has happened for 5 weeks. 72 hours of co-op; everyone who contributed anything gets Volt Pearls.
- Gold River floods and low water.
- Resonance: 30% or more of active player cities share one weather type in the same hour.
- Great Migrations, following real hemisphere seasons.
- Meteor showers, from the real calendar.
- No religious or national holidays drive events; an optional local-greeting pack is available.

LETTERS
- Three letters a day:
  - Dawn: cartographer or scout;
  - Field: botanist, with a watercolor plate;
  - Camp: cook, with a sketch and a choice card.
- Plus the Campfire evening recap.
- Assembled on the device from the seed, the sync bundle and the content packs.
- Consistency rules:
  - only canon facts with season_visible ≤ the player's level;
  - state coherence: an injured character cannot climb, and the weather in the letter matches the server's weather;
  - a fragment is not reused for 60 days (openings and closings: 30 days);
  - at most one callback and one arc beat per letter;
  - length: 90–180 words for Dawn and Field letters, up to 250 for Camp.
- Letters never expire. After an absence, a 'While you were away' bundle arrives: fewer, longer letters.

NAMING
- The first discoverer names a species or place.
- Default: a guided Latin-morpheme builder.
- Free text: 3–28 characters, Latin letters plus Turkish letters only at launch.
- Flow: provisional (discoverer and friends see it) → 48-hour report window and review → permanent.
- If rejected, a deterministic fallback name is used and the discoverer keeps the credit.
- Once approved, names are immutable except through moderation, which gives a statement of reasons and allows appeal.

COLLECTIVE MYSTERY
- Weather Glyphs need fragments found in at least 4 climates.
- Expedition Zero letter sets.
- A moderated Theories board in v1.5.
- The final truth is never fully stated.

CULTURAL GUARDRAILS
- A diverse cast without stereotypes.
- No real religions, flags or territorial disputes.
- Alien food only; no pork or alcohol by default.
- No gambling imagery.
- No colonial framing.
- No real currency hardship used as flavour (the TRY rule).
- Turkish and English authored natively.

SPOILERS
- The current season ships in per-act encrypted packs. The server releases each key when the world reaches that act.
- Future seasons are not shipped at all.

## Daily loop

LOCAL-TIME RHYTHM
Times are configurable. Default quiet hours: 22:00–08:00.

07:30 Dawn Letter (cartographer or scout)
- Local notification #1, on by default.
- Content: today's route, the real forecast with its likely sky windows, a story hook.

Any time: Sky Windows
- Real weather fills the Sky Jars automatically. They hold 24 hours, so nothing is lost if the player opens the app only twice a day.
- Opening during a live window gives +20% and a short live scene: fog creatures drifting through camp, star creatures on clear nights.

Every hour at :00: Exchange Bell
- The auction clears. Shown as an in-app badge only, never a push.

12:30 Field Letter (botanist)
- A watercolor plate of a species found today, field notes, patron interest.
- In-app only.

18:30 Camp Letter (cook)
- A camp sketch, the crew's mood, relationship scenes and a choice card.
- In-app only.

20:30 Campfire evening recap
- Local notification #2, on by default. One screen showing:
  - today's sky and yields;
  - two lines from each crew member;
  - trades and patron payments;
  - world gate meters and the day's top Atlas names;
  - tomorrow's Almanac: Gold River stage, Electric Sea forecast, likely windows;
  - the cook's note;
  - one choice card that shapes tomorrow.

All day: 3 personal patron offers, plus world contracts (company contracts arrive in v1.1).

SESSION SHAPES
- 2 minutes: read the Dawn letter, collect jars, accept or decline one offer, glance at the Almanac. Every day must feel satisfying at this length.
- 10 minutes: read the Field letter and plate, name a species, craft a component, post Bell orders, pick tomorrow's route (expeditions run 4–12 real hours), send a pen-pal gift.
- 45 minutes: plan a multi-climate kit, source materials through the Bell, contribute to a co-op storm, work on the Glyph puzzle, browse the Atlas, answer the Camp choice card.

NOTIFICATION POLICY (hard limits in code)
- At most 2 default notifications a day.
- Rare-window alerts are opt-in: at most 3 a week, sent only when a unique creature is present, via an FCM topic per city cluster.
- World events go out via FCM topics.
- Never sent: 'you'll lose…', streak reminders, guilt messages, countdown offers.
- A Digest mode sends one notification a day at a chosen time.

IMPLEMENTATION
- Dawn and Campfire are local notifications scheduled with inexact alarms, about ±15 minutes. Android 14 denies exact alarms by default, and letters don't need them.
- The notification text is generic ('Selin's dawn letter has arrived'). The letter is composed fresh, with current weather, when the player opens it.
- Android 13+ notification permission is asked in context on day 2, after the player has seen a Dawn letter.

ABSENCE
- Letters accumulate. A 'While you were away' bundle greets the returning player.
- The AI crew covers a missed co-expedition day.
- Absence costs at most the witness bonus.

WHY PEOPLE OPEN IT SEVERAL TIMES A DAY
- the weather really changes (curiosity);
- an auction result every hour;
- three letters at natural breaks;
- the evening recap;
- shared community gates.
No punishment mechanics are used.

## Monetization

PRINCIPLES
- Real money buys only:
  - subscription perks outside the economy;
  - cosmetics;
  - extra side stories;
  - later, premium AI.
- Never sold:
  - currencies, materials or gear;
  - outposts;
  - naming rights or discovery priority;
  - Atlas credit or ranks;
  - Exchange advantages;
  - time skips;
  - storage that relieves time pressure;
  - crew trust or arc progress;
  - random items of any kind;
  - personal data.
- No ads in v1.

1. EXPLORERS' SOCIETY SUBSCRIPTION (at launch; no AI)
- Benefits (server cost about zero):
  - Camp Tales: two authored side stories per week per crew member;
  - Night Letter: a fourth daily letter;
  - Field Journal: high-resolution plates, journal layouts, wallpapers, a printable season Chronicle PDF;
  - Atlas Pro: tile time-lapse, species family trees, reputation graphs;
  - a monthly cosmetic;
  - Society Salon: votes between pre-written side-story directions;
  - a supporter seal on Atlas entries.
- Suggested prices (founder decision):
  - Turkey: ₺99.99/month or ₺899.99/year;
  - global: $4.99/month or $39.99/year (EU €4.99).
- Net per subscriber:
  - Turkey ₺99.99 → about $1.39/month;
  - US $4.99 → about $4.24;
  - EU €4.99 → about $3.82.
  - Basis: subscriptions pay a 10% service fee plus a 5% Google Play Billing fee, in the EEA, UK and US since 30 Jun 2026 and in Turkey from 31 Dec 2026 (V); 20% KDV/VAT included in Turkish and EU prices; 1 USD = 50.997 TRY (V).

2. COSMETICS
- Direct purchases, priced in real money, never random:
  - camp themes, tent and map styles;
  - journal bindings, ink colours, wax seals, stamp designs;
  - crew outfits (silhouette-friendly);
  - Bell chimes.
- Prices: $0.99–4.99 or ₺29.99–149.99.
- Fee: Google's Turkey table for one-time purchases is ambiguous. It shows 20% (new installs) plus a billing fee, but also a 'first $1M' row of 10% plus the billing fee (U). Model 25% to be safe.

3. SOCIETY PATRON AI TIER (after revenue and the founder's model decision; see premium_ai)
- Global $7.99; Turkey ₺149.99 with smaller caps.

4. PRINT SHOP AND YEARLY PRINTED ATLAS (once a company exists)
- A print-on-demand partner handles payment and fulfilment.
- Phase 1 royalties: print credit or a charity donation in the discoverer's name.
- Phase 2: real-money royalties only on physical sales, capped, and limited to accounts above a minimum age and trust level. Paid royalties would make names worth money, which invites multi-accounting.

5. SPONSORED SEASONS (v2)
- Museums, science institutions, outdoor brands.
- A sponsor may name a patron expedition or fund the printed Atlas.
- No presence in the economy; always disclosed as advertising.

REVENUE PATH (U)
- Turkey only: 10,000 MAU × 3% = 300 subscribers ≈ $420/month net.
- Adding global English: 10,000 more MAU × 3% ≈ +$1,200/month.
- Cloudflare stays at about $5–10/month at these levels. Profitable, but small until the global launch.

PAYOUTS AND TAX
- Play pays the individual developer.
- GVK mükerrer 20/B: 2026 limit ₺5.3M, 15% bank withholding, a dedicated bank account, an exemption certificate from the tax office; individuals only (V-ish, secondary sources). Have an accountant check it before the first payout.
- Google Play's 'trader' declaration has privacy consequences once you monetize (see legal_compliance).

## Legal and compliance

This is design guidance, not legal advice. Book a professional review from early revenue.

TURKEY
1. Gambling and value
   - Gambling under TCK 228 and Law 5326 Art. 34 means win or loss depends on luck.
   - Our position: no chance for value, no cash-out, nothing tradable can be bought, RMT banned and engineered against.
2. Law 7578
   - Published 1 May 2026; commentaries say it took effect that day (V). It adds game definitions to Law 5651.
   - Games without an age rating may be offered only in the highest age category.
   - Parental controls (approval of paid transactions, usage-time limits) are platform duties.
   - Foreign platforms with more than 100,000 daily visits from Turkey need a local representative. That does not apply to us.
   - Law 7590 (31 Jul 2026) moved the authority to the Cybersecurity Presidency.
   - Actions: get an IARC rating through Play, target 18+, and confirm developer-side duties with a lawyer (U).
3. KVKK
   - The founder is the data controller. Publish a Turkish and English privacy notice.
   - Legal basis is contract or legitimate interest. Avoid processing that needs explicit consent; no Google Analytics.
   - Cross-border transfers under Article 9 to Cloudflare, Google/Firebase, and later Anthropic: sign standard contracts where providers offer them, and notify the KVKK Board within 5 business days of signature, by KEP or the online module (V).
   - Check whether the VERBİS registration exemption applies (U).
   - Breach runbook (notify the Board within 72 hours).
   - Data minimization: Firebase UID, city cluster, hash of the purchase token; IP addresses kept 7 days or less.
4. Crypto
   - In-game 'sats' are never described as crypto assets. No wallets, tokens or blockchain. No real BTC price is shown. Low risk under Law 7518 and the central bank's crypto payment ban (U).
5. Consumer law
   - Law 6502 and the distance-contracts rules for digital content (withdrawal right and consent wording, U).
   - Advertising Board disclosure for any sponsorship.
6. Tax
   - Individual GVK 20/B regime (2026 limit ₺5.3M, 15% withholding, V-ish).

EU
- UCPD (unfair commercial practices).
- Consumer Rights Directive: waiving the withdrawal right for digital content needs express consent and acknowledgement.
- CPC Network principles on in-game virtual currencies: we sell no virtual currency, and all prices are in real money.
- DSA notice and action for names, with a statement of reasons and appeal.
- GDPR. As a non-EU controller targeting EU users we probably need an Art. 27 EU representative (paid; U). Plan EU distribution after a legal check and funding.
- AI Act Art. 50: applicability is unclear (U), but label AI letters anyway.
- Belgium treats paid loot boxes as gambling; we have none.

UK
- Non-cashable items are generally outside the Gambling Act (U).
- Online Safety Act: user names visible to other users may bring us into scope. A free self-assessment is enough to start (U).
- A UK GDPR representative may be required before UK distribution (U).

US
- No paid chance and no prize, so not gambling.
- Clear auto-renewal terms; cancellation through Play.
- FTC dark-pattern norms: our no-pressure rules already comply.
- 18+ audience, so COPPA is not triggered.

GOOGLE PLAY
1. Testing gate: personal accounts created after 13 Nov 2023 need at least 12 testers opted in for 14 consecutive days before applying for production (V).
2. Registration: the $25 fee needs a card that is not prepaid (V).
3. Trader status (V):
   - declare by 1 Feb 2027; new accounts declare at creation;
   - from 1 Mar 2027 contact details are shown worldwide;
   - personal trader accounts show a phone number and address;
   - we recommend declaring non-trader while nothing is monetized, and switching before the subscription goes live (founder decision).
4. Billing: Play Billing for digital goods with PBL 8 or later (we use 9.1.0). Turkey gets alternative billing and the new fees on 31 Dec 2026 (V).
5. Content policies:
   - user-generated content: terms accepted before the first name proposal, reporting and blocking in the app, ongoing moderation;
   - AI-generated content: a report button on AI letters.
6. Store obligations:
   - Data safety form;
   - account deletion both in the app and through a web link;
   - target audience 18+;
   - target API 36;
   - minimal permissions: no location permission at launch, because the city is chosen manually.
7. Android developer verification: global rollout in 2027; ADB installs remain possible (V-ish). Register the package name and signing key early.

DATA AND ASSET LICENCES
- MET Norway: CC BY 4.0, credit 'Data from MET Norway', and the founder personally accepts the terms.
- ECB/Frankfurter attribution; MetalCharts link; GeoNames CC BY.
- Fonts under the OFL. CC0 assets logged in provenance.yaml.
- FLUX.1 schnell outputs are Apache-2.0, but purely AI-generated images may not be protected by copyright.
- Public-domain scans checked item by item (some BHL items are CC BY-NC).

BRAND
- Run free trademark searches on TÜRKPATENT, EUIPO and WIPO before the store listing. Register the mark later, from revenue.

ZERO-COST PAPERWORK CHECKLIST
privacy notice (TR/EN), terms of service, community and naming rules, vulnerability disclosure policy, KVKK standard contracts and notifications, IARC questionnaire, Data safety form, attribution screen, web account-deletion form, 20/B certificate.

## Art pipeline

TARGET
- A premium stylized look: a naturalist field journal, around 1890.
- The shader acts as the art director, so art from mixed sources looks like one hand made it.

1. ART BIBLE FIRST (text, written with Claude Code)
- A palette of 24 pigments or fewer, line weights, wash rules, paper types, typography.
- Composition grammar for plates, sketches and maps.
- Every generator and every image prompt refers to it.

2. SHADERS (code)
- Watercolor: edge darkening from the alpha gradient, granulation noise, pigment bleed, UV wobble, paper multiply.
- Ink-reveal and page-curl.
- Globe: real-UTC lighting, clouds from the server sky map.
- Weather overlays: rain, fog, snow.
- Every effect has a fallback that does not use ImageFilter, for the legacy OpenGL renderer.

3. SPECIES
- Claude Code writes parametric part generators in TypeScript that output SVG: bodies, limbs, fins, crests, eyes, pattern masks.
- resvg rasterizes them in CI into texture atlases.
- On the device: genome → parts → composition → plate rendered once and cached as PNG.
- About 120 body plans give thousands of variants.

4. RAW MATERIAL WITH CLEAR LICENCES
- Haeckel's Kunstformen der Natur (1904): public domain.
- Biodiversity Heritage Library items marked public domain. Check each item; some are CC BY-NC.
- Smithsonian Open Access and The Met Open Access: CC0.
- ambientCG and Poly Haven: CC0 paper and textures.
- Every file is logged in art/provenance.yaml.

5. AI IMAGES AT BUILD TIME (never on the laptop)
- Model: FLUX.1 schnell (Apache-2.0) on the Workers AI free allocation of 10,000 neurons/day (V).
- A 1024² image at 4 steps costs about 58 neurons, so at most about 170 images a day. Plan on about 100, leaving room for name moderation.
- A scheduled GitHub Action runs late in the UTC day.
- It makes isolated part sheets, terrain plates, and paper and wash textures. Never whole creatures or crew.
- Candidates are kept as short-lived artifacts (500 MB artifact limit, V).
- The founder picks favourites on the phone from a contact sheet.
- Scripts then cut them out, normalize the palette, add anchors and compress to WebP or ASTC.
- Purely AI-generated images may not be protected by copyright, so others could copy them. Acceptable.

6. GLOBE ALBEDO
- Generated at build time from noise and biome rules, then finished by the shader.
- 4096×2048 WebP, about 1.5 MB.
- The Low tier uses a CI-rendered rotation sprite sheet.

7. CREW AND CAMP
- No faces: hands, silhouettes, handwriting, tools.
- Camp vignettes built from modular props.
- Maps are drawn by the map generator in Selin's ink style.

8. TYPE
- OFL fonts with verified Turkish coverage (ğ Ğ ş Ş ı İ ç Ç ö Ö ü Ü): a serif for reports, and one handwriting face per crew member.
- Check every candidate (U).

9. AUDIO (Claude cannot make audio)
- CC0 ambience layered by weather: rain, wind, fire crackle, night insects.
- CC0 UI sounds.
- Licences logged.
- No music at launch, or CC0 music only.

10. REVIEW LOOP
- CI and the phone are where art gets reviewed.
- Firebase Test Lab integration tests capture screenshots that Claude reads to fix visual bugs.

11. BUDGETS
- Texture memory 300 MB or less on 3 GB phones.
- Atlases 2048² or smaller on the Low tier.
- Average overdraw 2.5× or less.
- Plates rendered once only.

12. HONEST LIMIT
- The app icon, store graphics, globe hero art and optional crew portraits will look better from a human illustrator.
- That is the first creative spend, at $500/month net or more.

## Free-tier capacity

FREE-PLAN LIMITS (V)

Cloudflare Workers
- 100,000 requests/day.
- 10 ms CPU per HTTP request and per Cron Trigger.
- 50 subrequests per invocation.
- 5 Cron Triggers.

Durable Objects
- 100,000 requests/day and 13,000 GB-s/day.
- 5M SQLite rows read and 100,000 rows written per day.
- 5 GB total storage, and 1 GB per object according to the FAQ. The limits table says 10 GB, so we plan for 1 GB.
- Alarms and WebSocket messages count as requests. Each setAlarm() counts as one row written.
- Duration is billed only while an object is actively running.

D1
- 5M rows read and 100,000 rows written per day. Index updates count as extra writes.
- 500 MB per database, 10 databases, 5 GB total.
- 50 queries per invocation; a batch counts as one query.
- Time Travel: 7 days.

Other services
- KV: 1,000 writes/day.
- Static asset requests: free and unlimited.
- Workers AI: 10,000 neurons/day.
- Firebase Spark: no payment method needed; Auth up to 50K MAU; Remote Config 100,000 fetches/day; Test Lab 10 virtual and 5 physical device tests per day.
- Play Integrity: 10,000 requests/day until the Cloud project is linked to the app in Play Console.
- GitHub Free: $12/month of Actions compute, about 2,000 Linux minutes; 500 MB artifact storage.

Exceeding any Cloudflare free limit causes errors, not charges (V).

USAGE PER DAILY ACTIVE USER (U; assumes 3.5 opens a day)
| Resource | Per DAU per day |
|---|---|
| Worker requests | 8 |
| Economy DO requests | 6 |
| DO rows written | 30 (engaged players 45, casual 15) |
| D1 rows written | 6, plus about 3,000/day fixed (weather windows, world tick) |
| D1 rows read | 300 |
| Play Integrity calls | 2 |
| Workers AI | 1 neuron or less |
| Remote Config fetches | 2 or fewer |

DAU CEILING PER LIMIT
| Limit | DAU ceiling |
|---|---|
| Worker requests | about 12,500 |
| DO requests | about 16,600 |
| DO rows written (BINDING) | about 3,300; about 2,200 if most players trade heavily |
| D1 rows written | about 16,000 |
| D1 rows read | about 16,600 |
| Play Integrity | about 5,000 before linking (link during the closed test, then request more for free, V) |
| Remote Config | about 50,000 |

DO storage
- The ledger grows about 1.2 KB per DAU per day.
- With a 90-day hot window that is about 270–540 MB at 2,500 DAU, inside the 1 GB limit.

PLANNING NUMBER
- About 2,000 DAU on the free plan with headroom, roughly 10–14k MAU.
- Theoretical maximum about 3,000 DAU.

ENGINEERING THAT HOLDS THESE NUMBERS
- one sync per app open, and actions batched together;
- jar harvests credited lazily on claim;
- weather rows written only when the weather changes;
- the Atlas served from cached snapshots;
- letters and plates made on the device;
- no per-request governor counters (Analytics API plus KV instead);
- crons only start DO alarms;
- every invocation sized for 10 ms of CPU, because the DO free-tier CPU limit is documented inconsistently (U).

PAID UPGRADES, IN ORDER, WITH TRIGGERS
1. Workers Paid, $5/month (V).
   - Includes: 10M Worker requests/month; 1M DO requests (then $0.15 per million); 400k GB-s; 50M DO rows written (then $1 per million); D1 25B reads and 50M writes; D1 databases up to 10 GB each.
   - Estimated cost: about $5–8/month up to 20–30k DAU (U).
   - Trigger: any quota above 70% on 3 days out of 7, or more than 1,800 DAU, or before any marketing push.
   - Paid for by about 4–5 Turkish subscribers.
2. Play Integrity quota increase: free; request it right after linking.
3. Custom domain, about $10–15/year (U). At first revenue. It enables HSTS, a WAF rate-limit rule, email and Cloudflare Access.
4. Accountant consultation for 20/B (U): before the first payout.
5. Business address and phone for the trader listing (U): before monetizing, if the founder chooses not to publish his home address.
6. Anthropic API credits: at 150 or more subscribers, or $300/month net or more for 2 months, plus the founder's model decision.
7. Illustrator for key art: at $500/month net or more.
8. Professional pentest: at $1,500/month net or more, or before paid user acquisition.
9. Apple Developer Program ($99/year, U) plus Codemagic: at $400/month net or more, sustained.
10. R2 (needs a payment method): when archives pass about 2 GB, or for the print shop.
11. EU/UK representative and a lawyer review: before distributing in the EU or UK.

## MVP scope

VERTICAL SLICE (target: 14 Feb 2027; about 6 weeks after foundations)

World
- Globe and camp map of the Mistcoast (about 120 tiles), with Low, Medium and High quality tiers.
- City selection from a bundled list; only the cluster id is sent.

Weather and economy
- Real MET weather → windows → Sky Jars → ledger, with Steady Draw.
- Fog, rain and clear-night materials live. The others exist but are rarer in the slice.
- Economy DO actions: claim, sell, and craft the Fog Flask, with tarnish.
- Two patrons (Sterling Society S£, Euro Academy A€) with demand curves.

Story
- One crew member, Selin: Dawn letters in Turkish and English, about 150 fragments per language.
- Campfire evening recap, version 1.

Discovery
- Species discovery → watercolor plate → naming (guided builder plus moderated free text).
- Atlas list and species page.

Basics
- Local notifications.
- Privacy notice and account deletion (in the app and on the web).
- Crashlytics.
- CI delivering builds to App Distribution and the Play internal track.

Slice gate
- The founder plays 7 days in a row, plus 5 friends.
- Crash-free sessions 99% or more.
- At least 90% of 50 Turkish letter samples judged natural by the founder.
- The closed test starts with this slice, so the 14-day Play gate is off the critical path.

LAUNCH MVP (Turkey, Turkish and English; target mid-May 2027)

World
- Mistcoast region, about 400 hex tiles across 3 biomes.
- Tiles are generated once on first reach and kept forever.

Economy
- All 6 materials.
- 6 currencies and patrons, unlocked progressively over the first 14 days.
- Crafting: 7 components, 5 gear items, 2 expedition kits.
- Hourly Exchange Bell across 6 markets, plus the Offer Board.
- House FX and House floor/ceiling quotes.
- Price bands and the 7-day probation.
- Gold River, Electric Sea and the Sky Almanac.
- Nightly invariant checks and incremental exports.

Story
- Season 1, 'The Fog Letters': 5 acts with community gates and fallback dates.
- 4 core crew members with season-1 arcs; 4 recurring non-player characters.
- About 600 fragments per crew member per language and about 300 storylets.
- Expedition Zero letters (about 40) and the Glyph puzzle.
- Choice cards and the Campfire recap.

Social
- Friends by code or QR.
- Pen-pal sky gifts (bound to the receiver, not resellable).
- Co-op Electric Sea storm event.
- Preset phrases only; no free chat.

Money
- Explorers' Society subscription, monthly and annual.
- About 10 cosmetics.
- No ads.

Operations
- Admin console and budget governor.
- Vulnerability disclosure policy.
- Legal pages and an attribution screen.
- Remote Config denylist for bad GPU drivers.

NOT IN THE MVP
- companies, outposts and caravans;
- Silver Fens and Trade Winds;
- premium AI;
- iOS;
- print shop;
- free chat;
- more languages;
- a choice of 8 crew members;
- real-time Play notifications through Pub/Sub;
- R2.

## Roadmap (superseded by the approved plan's phase table)

PHASE 0: FOUNDATIONS (8 Dec 2026 – 3 Jan 2027)
Founder tasks
- Create the Play Console personal account: $25 fee with a card that is not prepaid; identity verification; declare non-trader while nothing is monetized.
- Create a Firebase project on the Spark plan.
- Create a free Cloudflare account and private GitHub repositories.
- Personally accept MET Norway's terms.
- Start a list of 20–25 Android testers.
- Run free trademark searches for the name.

Claude Code tasks
- Monorepo and CI.
- Globe shader spike on the founder's phone.
- /v1/sync endpoint with Firebase Auth and App Check.
- Economy DO ledger core with property tests.
- MET proxy for 3 cities.

Gate G0
- Globe at 50 fps or more on the Medium tier on the founder's phone.
- A signed APK from CI installed on the phone.
- Ledger property tests passing.

PHASE 1: VERTICAL SLICE (4 Jan – 14 Feb 2027)
- Scope as in the MVP section.
- Gate G1: as in the MVP section.

CLOSED TEST (15 Feb – at least 1 Mar 2027)
- 15–25 testers kept opted in for at least 14 consecutive days, with weekly updates.
- Link the Cloud project for Play Integrity, then request a higher quota.
- Apply for production access around 2 March.

PHASE 2: MVP DEPTH (15 Feb – 18 Apr 2027)
- Economy: all materials and currencies, crafting tiers, Exchange Bell, House.
- Market nature and the Almanac.
- All 4 crew voices and Season 1 Acts I–V.
- Social features.
- Subscription and cosmetics.
- Admin console, governor, exports.
- Data safety form, IARC rating, trader decision.

Gate G2
- Economy simulation gates pass.
- Zero ledger invariant violations over 14 days of testing.
- MASVS/ASVS checklist complete, and ZAP and MobSF scans clean.
- D7 retention of 20% or more in the test group (small sample).

PHASE 3: HARDENING AND TURKEY LAUNCH (19 Apr – about 17 May 2027)
- Capped load tests.
- Turkish and English store listing.
- Staged rollout: 10% → 50% → 100%.
- Workers Paid ready to switch on the same day.

PHASE 4: v1.1 AND GLOBAL ENGLISH (June – August 2027)
- Companies with shared ledgers and contracts.
- Outposts and caravans.
- Silver Fens and Trade Winds.
- Season 2 and co-expeditions.
- 'The Long Shadow' eclipse set piece on 2 Aug 2027, used as the global launch beat. Non-EU markets first, unless the EU representative and legal check are funded.
- Society Patron AI tier, if the revenue trigger and the founder's model decision are met.

PHASE 5: v1.5 (September 2027 – Q1 2028)
- iOS through Codemagic, once Apple's fee is covered.
- A choice of crew (all 8 characters).
- Spanish, German and Arabic, each with a paid native reviewer.
- Season 3, the Theories board.
- Print shop pilot (needs a company).

PHASE 6: v2 (2028)
- Second continent; Lantern Spire megaproject.
- Yearly printed Atlas; sponsored seasons.
- Real-money royalties (phase 2).

ASSUMPTIONS AND SLIP RISK
- The dates assume about 20 founder hours a week and Claude Code plan limits. Slip risk is high, mostly from writing and art curation.
- If the launch slips past July, the eclipse runs as a soft-launch or beta event, because its date is fixed.

## Verification

1. AUTOMATED TESTS (every pull request)

Economy
- Unit tests plus fast-check property tests:
  - value is conserved per asset;
  - player balances are never negative;
  - retries with the same idempotency key apply only once;
  - Bell clearing matches a brute-force reference implementation;
  - price bands are enforced;
  - pro-rata fills are deterministic.
- Concurrency test: 50 parallel duplicate requests against the Economy DO (in vitest-pool-workers) must produce exactly one effect.

API
- Contract tests against openapi.yaml.
- zod fuzzing with invalid and oversized input.
- Auth negatives: expired or forged tokens, wrong audience, missing App Check.

Cross-language consistency
- Dart and TypeScript must produce identical golden vectors for PCG32, xxHash32, tile ids and species ids.

Content
- Schema, canon and slot checks.
- Grammar fuzz: about 100,000 letters per crew member.
- tr_morph golden tests (500+ cases), plus a Zemberek CI check (U).

Client
- dart analyze; unit and widget tests.
- UI golden tests. Shader goldens are unverified (U), so shaders are always checked on a real device.

Static and security checks
- Semgrep CE, osv-scanner, gitleaks, Dependabot.
- MobSF on every release APK; ZAP baseline on staging.
- 16 KB page alignment and APK size gates.

2. ECONOMY SIMULATION (CI gate on any economy config change)
Setup
- Agent-based, imports the same TypeScript pricing functions as the server.
- 5,000 agents in 30 climates. Weather is synthetic from climate priors until real MET history builds up.
- 90-day and full-season runs.
- Agent types: casual, trader, hoarder, crafter, bot farm, multi-account ring, RMT ring, and an 'omniscient' trader who knows real market data.

Pass criteria
- Season sinks are at least 90% of faucets.
- The Sky Price Index drifts within ±5% per season.
- Money per weekly active player grows 3% a month or less.
- Gini alert above 0.65.
- Each city's monthly value stays within 85–115% of target.
- The omniscient trader earns no more than the spread.
- The most value an RMT ring can move per account per week stays under its threshold.
- A bot farm earns less per hour than a casual human player.

3. LOAD TESTS WITHIN FREE TIERS
- Local workerd (wrangler dev) measures CPU milliseconds, rows written and subrequests per endpoint. CI fails if p95 CPU exceeds 5 ms or rows per action exceed the budget.
- A synthetic Bell with 20,000 orders proves the chunked settlement.
- Before launch: one capped k6 burst (10,000 requests or fewer, from GitHub Actions) at an off-peak hour. Staging and production share the account's daily quota, so bursts stay small. No second accounts to multiply the free tier.

4. DEVICE TESTING
- Daily on the founder's phone, through Play internal testing or Firebase App Distribution.
- An in-app diagnostics overlay shows fps, the renderer (Vulkan or OpenGL ES), memory and the quality tier.
- Firebase Performance reports slow and frozen frames by device.
- Firebase Test Lab nightly (5 physical and 10 virtual runs a day) includes one 3 GB device on Android 9 or 10.
- 3–5 family phones borrowed for spot checks.
- Android vitals must stay under Play's bad-behaviour thresholds: user-perceived crash rate 1.09% and ANR rate 0.47% (re-check the current values).

5. PLAYTESTS
- Weekly founder sessions.
- The closed-test group fills a weekly Turkish survey. We track letter read-rate, confusing screens, story comprehension and how often players trade across climates.
- A quick first-impression test of the store listing.

6. SECURITY TESTING
- MASVS L1 checklist plus selected resilience controls; ASVS L2 checklist for the API.
- An abuse-case suite covering:
  - replayed and racing requests;
  - negative or overflowing amounts;
  - price-band bypass;
  - self-trades through linked accounts;
  - city spoofing;
  - name injection;
  - a prompt-injection corpus for premium AI.
- Claude Code /security-review plus an independent reviewer agent on every pull request touching the economy or auth.
- A public vulnerability disclosure policy; a paid pentest at the revenue trigger.

7. OPERATIONS CHECKS
- Nightly invariants and the hash-chain anchor.
- Monthly restore drill: rebuild a staging Economy DO from the archive and verify the hash chain.
- D1 Time Travel restore drill.
- An alert at 70% of any quota.

8. SUCCESS METRICS (targets, U)
| Area | Target |
|---|---|
| Stability | crash-free sessions 99.5% or more |
| Start-up | cold start 3 s or less on a 3 GB device |
| Frame rate | 60 fps on the Medium tier on Adreno 610 / Mali-G52-class phones |
| Retention | D1 40%, D7 18%, D30 8% or more |
| Habit | 2.5 or more opens per day per daily player |
| Story | 60% or more of letters opened; 25% or more of players contribute to a community gate |
| Economy | 35% or more of week-1 players complete a cross-climate trade |
| Revenue | subscription conversion 2% of MAU or more by month 3; refund rate under 3% |
| Integrity | zero ledger invariant violations |
| Auction | median Bell clearing under 60 s |

## Risks

- AAA expectation gap: with no illustrator and no budget, the realistic target is premium stylized 2.5D. Quality depends on shader craft, a strict art bible and curation. Mitigation: the week-2 spike gate; the first revenue goes to an illustrator.
- Content throughput: about 4,800 Turkish and English fragments plus 300 storylets per season, limited by Claude Code plan usage and the founder's review time. Mitigation: batch sessions, fuzz/lint gates, HTML sample reports read on the phone, 4 core crew instead of 8.
- Free-tier ceiling: around 2,000 DAU. Over the limit the service returns errors, not bills, so a viral spike or store feature can lock the economy. Mitigation: degrade modes, an in-fiction read-only state, and switching to Workers Paid ($5) the same day. That requires a payment method.
- Public address: monetizing makes the founder a Play 'trader'. From 1 Mar 2027 a personal trader account shows phone and address worldwide (V). Mitigation: decide on a business address before turning on the subscription.
- BTC data licences unverified (Kraken/Coinbase terms). Mitigation: derived values only, nothing displayed, written permission requested, and a fallback (space-weather storms, frozen sat rate).
- Legal: KVKK standard contracts must be notified within 5 business days; Law 7578 developer duties are unclear; VERBİS exemption; GDPR Art. 27 representative before EU distribution; UK Online Safety Act scope. Mitigation: zero-cost paperwork now, a lawyer from revenue, EU distribution later.
- Economy complexity (6 currencies, 6 materials, crafting tiers) may overwhelm casual adults aged 22–60. Mitigation: progressive unlocks, crew advice in letters, auto-sell to the best patron, a 2-minute session that is enough on its own.
- AI-written money code may hide subtle bugs. Mitigation: single-writer transactions with no awaits, property and concurrency tests, invariants with auto-freeze, compensating journals, a second reviewer agent on every economy PR.
- Solo-founder security and operations: one admin, no on-call. Mitigation: 24-hour delays on dangerous actions, kill switches, runbooks, Telegram alerts, a paid pentest from revenue.
- Device fragmentation: Impeller and OpenGL ES driver bugs on budget Mali and PowerVR GPUs; ImageFilter.shader works only on Impeller. Mitigation: Paint.shader fallbacks, quality tiers, a Remote Config denylist, Test Lab coverage.
- Ambiguous Cloudflare free-plan behaviour: DO CPU limit (30 s vs 10 ms), DO point-in-time recovery on Free, 1 GB vs 10 GB per object. Mitigation: chunked work, incremental exports to the D1 archive and Git, a 90-day hot window, a D1-ledger fallback design.
- Policy churn: Turkey's new Play fees and alternative billing (31 Dec 2026), PBL deadlines, global Android developer verification in 2027, trader rules, Perspective API shutting down. Mitigation: follow official pages monthly; keep dependencies current.
- Turkish moderation quality: Llama Guard likely does not cover Turkish; the multilingual classifier is unproven. Mitigation: guided name builder by default, blocklists, provisional visibility with a 48-hour report window, a human queue, volunteer moderators.
- RMT and multi-accounting may persist despite the design. Mitigation: value bounded by weather time, probation, anonymous batch auction with price bands, a nightly graph job, reversals.
- Retention after the novelty fades. Mitigation: seasons on a fixed cadence with community gates, crew memory, real-world events (meteor showers, eclipse), no punishment mechanics. Measure D30, not session length.
- Turkish revenue per subscriber is small (about $1.39 net at ₺99.99), so meaningful income needs the global launch. Price-tier and exchange-rate risk.
- Payment methods: Play rejects prepaid cards (V). Workers Paid, the Anthropic API and Apple also need a working card or payment method.
- Spoilers and datamining: client packs can be extracted. Mitigation: per-act encrypted packs with server-released keys; future seasons not shipped.
- Vendor dependence on Cloudflare, Firebase and Google free tiers, whose terms can change. Mitigation: OpenAPI contract, portable SQL, Hono runs on Node, nightly exports.
- Asset provenance: a mislicensed scan or texture, or the weak copyright status of AI-generated art. Mitigation: a provenance.yaml entry for every file, CC0/public-domain only, item-by-item rights checks.

## Founder questions (with recommendations)

### Do you approve the technical direction: Flutter app, Cloudflare free backend with one Economy Durable Object, and Firebase Spark?

- Why it matters: Every later step depends on it; switching after the vertical slice would cost months.
- Options: Approve the hybrid (recommended) | Godot engine-first | Native Kotlin/Compose
- Recommendation: Approve. Godot stays the documented fallback only if the week-2 shader spike fails on your phone.

### Do you have a Visa or Mastercard debit or credit card in your own name that works for online international payments and is not prepaid?

- Why it matters: Google Play's $25 fee does not accept prepaid cards (V). Workers Paid, the Anthropic API and Apple will also need a payment method later.
- Options: Yes, a bank debit or credit card | Only a prepaid card | No card yet
- Recommendation: Use a Turkish bank debit card with online and international use switched on. Avoid prepaid or 'virtual prepaid' cards.

### Are you comfortable with your name, phone number and home address being shown publicly on Google Play once the app earns money?

- Why it matters: The trader declaration is due by 1 Feb 2027 (new accounts declare when they register). From 1 Mar 2027, personal trader accounts show phone and address worldwide (V).
- Options: Publish my home details | Use a separate business address and phone | Delay monetization until a company exists
- Recommendation: Declare non-trader while nothing is monetized. Before turning on the subscription, switch to trader with a business address and phone you are happy to publish (a virtual office or a documented family business address; cost and acceptance U), or form a company later.

### Which subscription prices should we start with?

- Why it matters: Net income is about $1.39 per Turkish subscriber at ₺99.99 and about $3.8–4.2 per global subscriber at $4.99/€4.99. These numbers drive every paid-upgrade trigger.
- Options: ₺79.99 | ₺99.99 (recommended) | ₺149.99
- Recommendation: Turkey ₺99.99/month or ₺899.99/year; global $4.99/month or $39.99/year; adjust later with Play offers.

### For the later premium AI tier, which Claude model and monthly caps?

- Why it matters: At the proposed caps, AI costs Opus 5.5 13–34% of net revenue, Sonnet 5.5 7–17%, and Haiku 5.5 under 1%. The quality of in-character Turkish letters differs between models. This is your cost decision.
- Options: Opus 5.5 with caps (default) | Sonnet 5.5 (about half the cost) | Haiku 5.5 (about 1/40 of the cost) | Opus for replies, a cheaper model for dispatches
- Recommendation: Plan on Opus 5.5 (the default) with batch 'courier' delivery and caps (global 50 calls a month, Turkey 22), global market first. Make the final choice after a blind side-by-side comparison of about 50 real Turkish letters.

### How should the in-game currencies be named?

- Why it matters: Real codes (USD, BTC) suggest cash value and raise consumer-law and crypto-advertising risk. Themed names keep the multi-currency feeling.
- Options: Themed names (recommended) | Real currency codes | Fully fictional names with no link to real money
- Recommendation: Themed names (S£ Sky Sterling, A€ Academy Euro, F$ Fund Dollar, mil Frontier Gold, dr Guild Silver, sat Cartographers' Sats), each explained as 'tracks GBP' and so on, with a permanent 'no cash value' notice.

### Should silver become the sixth patron currency (Lantern Guild drams), as you originally listed?

- Why it matters: The game design left silver out. Adding it as data is cheap but adds one more concept for new players.
- Options: Yes, at launch | In v1.1 | No silver currency
- Recommendation: Yes, with progressive unlock over the first two weeks.

### Crew: 4 fixed core characters at launch (the other 4 appear as NPCs), or 8 characters where each player picks 4?

- Why it matters: 8-pick-4 doubles writing and QA within limited Claude Code sessions. A shared cast drives community conversation.
- Options: 4 core characters (recommended) | 8, player picks 4
- Recommendation: 4 core characters at launch; offer the choice of all 8 in v1.5.

### How many hours a week can you give to reviewing Turkish content, moderating names and testing on your phone?

- Why it matters: Writing volume, moderation and device testing are the long poles of the schedule.
- Options: Less than 3 hours | 3–5 hours | More than 5 hours
- Recommendation: At least 5 hours a week until launch: 3 for content, 1 for names, 1 for device tests.

### Can you recruit 20–25 Android testers with Google accounts who stay opted in for 14+ consecutive days starting mid-February 2027?

- Why it matters: Play production access requires at least 12 testers for 14 consecutive days; anyone who opts out must restart (V).
- Options: Yes | Partly; I need help | No
- Recommendation: Family, friends and Turkish developer communities. Start the list now. Reward testers with a permanent Founding Explorer seal. Do not use paid tester services.

### May we contact Kraken, Coinbase and MetalCharts in your name to confirm how we use their data, and do you accept a fallback if BTC permission is refused?

- Why it matters: The licence for commercial use of BTC data is unverified. The Electric Sea and the sat currency depend on it.
- Options: Yes to both | Contact only | Use no BTC data at all
- Recommendation: Yes to both. The fallback drives storms from space-weather data and freezes the sat rate.

### Tax route: individual GVK 20/B exemption now and a company later?

- Why it matters: It decides how you legally receive Play payouts (2026 limit ₺5.3M, 15% withholding through a dedicated bank account).
- Options: 20/B now (recommended) | Company from the start | Decide after an accountant consultation
- Recommendation: 20/B with a dedicated account, checked by an accountant before the first payout. Form a company when the print shop, royalties or an EU representative requires it.

### Are you OK with player data being hosted abroad (Cloudflare, Google/Firebase, later Anthropic) under KVKK standard contracts that must be notified within 5 business days?

- Why it matters: Required by KVKK Article 9; not notifying can lead to fines.
- Options: Yes | Only after a lawyer review
- Recommendation: Yes. We prepare the paperwork; a lawyer reviews it when revenue allows.

### Launch geography: Turkey first (Turkish and English), then global English around the 2 Aug 2027 eclipse, with the EU later?

- Why it matters: EU distribution likely needs a paid GDPR Art. 27 representative and more consumer-law work. Global English raises revenue per subscriber.
- Options: Turkey first, then non-EU, then EU (recommended) | Turkey plus global from day one | Turkey only for now
- Recommendation: Turkey first, then non-EU English-speaking markets; the EU once the representative and legal check are funded.

### Is the brand name 'Gokdiyar / Gökdiyar' final, subject to free trademark searches before the store listing?

- Why it matters: Renaming after the art, store assets and community exist is costly.
- Options: Keep, pending searches | Open to alternatives
- Recommendation: Run free searches on TÜRKPATENT, EUIPO and WIPO in December. If there is a conflict, rename now.

### Discoverer royalties: start with print credits or charity donations, and pay real money only after a company and payout partner exist?

- Why it matters: Real-money royalties make names worth money (a multi-accounting incentive) and need tax and KYC handling.
- Options: Print credit or charity first (recommended) | Real money from the start
- Recommendation: Yes, print credit or charity first; real-money royalties in v2, capped and gated by account age and trust.

