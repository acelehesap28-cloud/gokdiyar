> Kaynak: tasarım workflow'u wf_a0acc293-ed5 (7 Aralık 2026). Ham tasarım belgesi; bağlayıcı olan onaylı plandır (00-onayli-plan.md) ve jüri kararıdır (01-juri-karari.md).

# Gokdiyar: engine-first technical design at zero budget

*Prepared 2026-12-07. Each fact that decides an outcome has a status: **[V]** means I checked it on the web for this document. **[U]** means it is unverified and must be checked before anyone relies on it. **[A]** means it is my working assumption.*

---

## 0. Summary

| Decision | Choice |
|---|---|
| Client engine | **Godot 4.7.x stable** **[V]**. Move to 4.8.x after its first maintenance release; 4.8 is at RC and targets Q4 2026 **[V]**. Use **GDScript only** (no C#). Use the **Compatibility renderer** (OpenGL ES 3) as the base, with an optional high tier later. |
| Android native layer | One thin **custom Kotlin Android plugin** (Godot plugin system v2), written by Claude Code. It covers Credential Manager sign-in, Play Integrity (standard requests), FCM token and topics, local notifications and Keystore. Billing uses the Foundation-maintained Play Billing plugin or the community AndroidIAPP plugin, which already supports PBL 8 **[V]**. |
| Backend | **Cloudflare Workers free plan, TypeScript + Hono + Zod**. Durable Objects with SQLite hold the economy (ledger, exchange, storm rooms). D1 holds the Atlas, tiles and profiles. Static assets hold content packs and art, and those requests are free and unlimited **[V]**. R2 holds archives and backups. Firebase is used only for FCM and Crashlytics. |
| AI | All authoring happens at **build time** in Claude Code. The runtime is purely procedural: deterministic seeds, grammars, fragments and modular art plus shaders, so the marginal cost is zero. Runtime Claude exists only as a subscriber feature, paid from revenue. |
| Free capacity | About **2,500 DAU** comfortably and about **4,000 DAU** as a hard ceiling. The limits that bind first are Workers requests (100k/day), Durable Object requests (100k/day), SQLite rows written (100k/day) and Play Integrity calls (10k/day) **[V]**. |
| First paid upgrade | **Workers Paid at $5/month** **[V]**. It covers about 15–30k DAU for roughly $5–15/month. It needs a payment card, so it should be paid from the first Play payouts. |
| Unavoidable cost | Google Play registration, **$25 one time**. Personal accounts must also run a **closed test with at least 12 testers opted in for 14 continuous days** before applying for production **[V]**. The fee needs a card that accepts international payment, such as a bank debit or virtual card **[A]**. |

Three things I cannot make free or certain:
1. **AAA-quality art with no artist.** This design can reach a premium stylized indie look. A true AAA look needs a human illustrator, so the first art money should go to a freelance illustrator for key art.
2. **Hard failure when free limits run out.** Exceeding a free-tier limit causes errors, not a bill **[V]**. Section 4.9 adds a budget governor and an in-fiction read-only mode.
3. **Physical device testing.** It needs the founder's hands. The AI cannot press buttons on a real phone.

---

## 1. Facts that decide outcomes

| Fact | Status | Consequence |
|---|---|---|
| Play personal accounts need a closed test with ≥12 testers opted in continuously for 14 days before production access | [V] | Recruit 15–20 testers so one dropout does not restart the 14 days. Reportedly the testers must actually use the app [U]. |
| New apps and updates must target API 36 (Android 16) from 2026-08-31 | [V] | The Godot export targets SDK 36. |
| Play Billing Library 8+ is required for new apps and updates from 2026-08-31 | [V] | Use a billing plugin built on PBL 8 or 9. |
| Play fee is 15% on subscriptions. For Turkey, Google announced a split of the fee into a service fee plus a 5% Google Play Billing fee, with alternative billing allowed, by 31 Dec 2026 | [V] (5% billing component and date); the Turkish subscription service rate is [U] | Use 15% in the models below. Revisit alternative billing once a company exists. |
| Play Integrity: 10,000 requests/day by default. Higher quota needs the app to be on Play and takes up to about a week | [V] | Call it only at login, before trades and on suspicious actions. Request the higher quota (it is free) before launch. |
| Workers free: 100k requests/day, **10 ms CPU per invocation**, 50 subrequests per invocation, 5 cron triggers, 20,000 static files per version | [V] | Heavy batch jobs run in GitHub Actions, not in Worker crons. |
| Durable Objects free (SQLite only): 100k requests/day, 13,000 GB-s/day, 5M rows read and 100k rows written per day, 5 GB stored. Incoming WebSocket messages are billed at 20:1 and outgoing messages are free | [V] | Batch writes together. Live storm events can use hibernating WebSockets cheaply. |
| Per-object storage on free: Cloudflare's docs give 1 GB in one place and 5 GB in another | [V] (conflict) | Plan for 1 GB and move old ledger entries to R2. |
| D1 free: 5M rows read and 100k rows written per day, 5 GB total, 10 databases. Index updates count as row writes | [V] for the numbers; [U] for index counting and the 500 MB per-database cap | Keep indexes minimal. |
| KV free: only 1,000 writes/day | [V] | Do not use KV for game state, only for rarely changing config. |
| Queues are available on the free plan: 10k operations/day | [V] | Use them for moderation and push fan-out. |
| Workers AI: 10,000 neurons/day free. FLUX.1 schnell costs 4.8 neurons per 512² tile plus 9.6 per step | [V] | A 1024² image at 4 steps is about 58 neurons, so about **170 images/day** for free (build time only). |
| Workers Paid: $5/month with 10M requests and 30M CPU-ms included. DO paid includes 1M requests, 400k GB-s and 50M rows written per month | [V] | This is the first upgrade. |
| Cloudflare Workers Logs fall under new observability pricing from 2026-12-01; the free allowance is not stated | [V] that it changed; allowance [U] | Do not depend on Workers Logs. Use Sentry or Crashlytics plus our own counters. |
| MET Norway: CC BY 4.0, an identifying User-Agent is mandatory, stay under 20 req/s, honour `Expires` and `If-Modified-Since`, at most 4 coordinate decimals, apps should go through your own caching proxy | [V] | The Worker is that proxy. Explicit commercial-use wording sits in their licensing page [U], but CC BY 4.0 allows commercial use. |
| Open-Meteo free tier is non-commercial only | as briefed | Excluded. |
| CoinGecko Demo: 10k calls/month, attribution required, and the commercial licence starts at paid tiers | [V] | Do not use it for a commercial product. |
| Kraken public market-data endpoints need no account and are rate limited per IP. I found no terms on display or commercial use | [V] / terms [U] | Use as a derived game input, check the terms or ask Kraken, and keep Coinbase Exchange as a fallback [U]. |
| ECB reference rates are published "for information purposes only" | [V]; reuse-with-attribution wording [U] | Use them for game weather only, which is fine. Fetch the ECB XML directly rather than through a third-party wrapper. |
| Silver: free APIs vary. API Ninjas forbids commercial use on its free tier. MetalCharts says every tier, including free, allows commercial use, but its free limits conflict between pages | [V] (vendor pages) | Poll MetalCharts once a day [U], with a manual weekly gold/silver ratio as fallback. |
| Supabase free: 500 MB, 50k MAU, 2 projects, pauses after 7 inactive days, no backups | [V] (third-party sources) | Not chosen as the primary backend (section 4.1). |
| GitHub Actions: public repositories free. The self-hosted runner charge was postponed. Hosted runner prices were cut in Jan 2026 | [V]; private free minutes [U] (historically 2,000/month) | Keep repositories private. About 250 Android builds/month fits. |
| Unity Personal: free below $200k revenue plus funding, splash screen optional in Unity 6. Pro is $2,310 per seat per year from 2026-01-12 | [V] | Licence cost does not decide between the engines. |
| Unity 6 editor: 8 GB RAM recommended, DX10/11/12 or Vulkan GPU | [V] | Below what the laptop can comfortably run. |
| Unity Personal licence activation in CI has been fragile since Unity dropped manual activation for Personal | [V] (forum and GameCI docs) | A real CI risk for Unity. |
| Godot 4.7 stable shipped June 2026 with a stable Godot Android Build Environment (GABE); 4.7.1 and 4.7.2 followed | [V] | — |
| Godot Android 16 KB pages: a 4.6.2 **Mono/C#** export reportedly failed 16 KB alignment | [V] (forum report) | One more reason for GDScript only. Check every AAB in CI (section 10). |
| Godot Firebase plugin (godot-x/firebase: Messaging, Crashlytics) is listed for 4.5/4.6; 4.7 support is not confirmed | [V] / [U] | Write our own FCM bridge in the Kotlin plugin; it is small. |

---

## 2. Engine decision: Godot 4 vs Unity 6 (URP)

### 2.1 Comparison

| Criterion | Godot 4.7 | Unity 6 URP | Edge |
|---|---|---|---|
| **2.5D painted look** (globe, parallax map, paper and ink, watercolor plates) | Strong 2D engine. Text-based `.gdshader` (GLSL-like) for canvas and spatial shaders, `Parallax2D`, SubViewports to put a 3D globe inside 2D UI. Compatibility renderer covers the 3D needs of one stylized globe. | Shader Graph, a mature 2D renderer, VFX Graph (compute-heavy and mostly impractical on mid-range Android), stronger 3D lighting. | Unity is ahead on raw capability. For this art style **art is the bottleneck, not the engine**, so this is effectively a tie. |
| **60 fps on 3–4 GB Android** | Good for 2D and light 3D if overdraw is controlled. The Vulkan path had driver crash issues on cheap phones (a Foundation post reports two games going from about 4% to under 1% crash rates after fixes) **[V]**, so we use GLES3. Startup time and memory baseline need profiling early **[U]**. | Very mature mobile profiling tools and a large body of shipped games. | Unity, but Godot is good enough with the budgets in section 3.3. |
| **Text-heavy UI** (letters, Atlas, exchange, Turkish) | TextServerAdvanced (HarfBuzz, ICU, BiDi, font fallback), MSDF fonts, `RichTextLabel` with custom `RichTextEffect` for ink-reveal. Use `TextServer.string_to_upper(text, "tr")` for the Turkish İ/ı; plain `String.to_upper()` is not locale-aware **[U]**. | TextMeshPro and UI Toolkit are excellent. | Tie. |
| **Can an AI build it from text alone?** | **Yes, nearly end to end.** Scenes (`.tscn`), resources and themes (`.tres`), shaders, GDScript and export presets are plain text that can be diffed. Headless export works. CI can render screenshots that Claude reads as images. | Partly. C# and UI Toolkit (UXML/USS) are text, but scenes and prefabs are YAML full of GUIDs and fileIDs that are fragile to write by hand. `.meta` files and the asset import pipeline expect the editor. Licence activation is needed in CI. | **Godot, clearly.** |
| **Editor on the founder's laptop** (A10-9620P, about 7 GB RAM, R7 M440 2 GB) | The editor is about 150 MB and runs in Compatibility (OpenGL 3.3) mode. Vulkan mode on this GCN-1-era GPU is doubtful **[U]**, and it is not needed. | 8 GB RAM recommended **[V]**. The Android module install is tens of GB, and URP shader compiles and domain reloads are painfully slow. | **Godot.** |
| **Licence and fees** | MIT, no royalties, no splash screen, no revenue cap. | Free below $200k, then $2,310 per seat per year **[V]**. Runtime fee cancelled. | Godot. |
| **iOS later** | Needs macOS and Xcode, so Codemagic or a GitHub macOS runner. The Foundation maintains a StoreKit 2 plugin **[V]**. | Same need for macOS. Unity IAP covers both stores. | Unity is slightly smoother. |
| **App size** | arm64-only template, roughly 25–40 MB APK before content **[U]**. | IL2CPP minimal build roughly 15–30 MB **[U]**. | Tie. Content dominates either way. |
| **Play Billing, Play Integrity, FCM** | Billing: Foundation-maintained plugin and AndroidIAPP (PBL 8.3) **[V]**. Integrity and FCM: write our own Kotlin plugin, about 600–1,000 lines. | Unity IAP 5 (PBL 8) **[V]**, Google's official Unity plugins, a Mobile Notifications package. | **Unity.** This is Godot's main tax. |
| **Free CI** | Godot headless export, no licence, roughly 8–12 minutes per Android build **[A]**. | GameCI works, but Personal activation is fragile **[V]** and builds take longer. | Godot. |

### 2.2 Verdict: Godot 4

Unity's advantages are a richer 3D and VFX stack, more mature Android plugins and better profiling. None of them is decisive here, for three reasons:
- **The look is 2.5D and painterly.** It depends on shaders and art direction, and Godot handles both well.
- **The real constraints are the people and the machine.** A non-technical founder, a 7 GB laptop and an AI that writes every line all favour an engine whose whole project is plain text, whose editor is optional, and whose CI needs no licence.
- **Godot's plugin gap is bounded and suits an AI.** The Kotlin plugin is ordinary Android code that Claude writes well, and it can be tested on the founder's phone.

**What Godot costs us, and the mitigations:**
1. We own the native bridge (Integrity, FCM, sign-in). Mitigation: a single plugin module, one integration test scene, and a debug screen that shows each bridge's status on the phone.
2. Less ready-made mobile tooling. Mitigation: an in-app performance overlay, Firebase Test Lab free quota for other devices **[U]**, and a hard performance budget (section 3.3).
3. No built-in virtualized list for a large Atlas. Mitigation: a recycling-list component (about 200 lines).
4. Fewer shipped mobile games at scale to learn from. Mitigation: a spike in week 1–2 to prove 60 fps for globe, map and letter on the founder's phone and one 3 GB device before committing art.

**When to reconsider:** if the spike cannot hold 60 fps (or a stable 30 fps on low tier) on a 3 GB device, or if the Kotlin bridge fails on Play Integrity. The fallback is Unity 6 URP built only in CI, which still requires a working Personal activation.

---

## 3. Client architecture (Godot 4.7, GDScript, Compatibility renderer)

### 3.1 Project layout (all text)

```
client/
  project.godot
  addons/gokdiyar_android/         # v2 Android plugin wrapper (GDScript side)
  android/plugin/                  # Kotlin: Credential Manager, Play Integrity, FCM, Keystore, local notifications
  autoload/                        # singletons
    Net.gd        # HTTPS + JSON, retries with backoff, idempotency keys, offline action queue
    Session.gd    # tokens, refresh, Integrity token attach
    Content.gd    # content-pack loader + versioning + grammar engine
    Morph.gd      # Turkish/English morphology helpers (suffixes, vowel harmony)
    World.gd      # tile/species descriptors cache, planet state
    Ledger.gd     # read-only mirror of server balances (never authoritative)
    Notify.gd     # schedules local notifications for letters (zero server cost)
    Telemetry.gd  # batched events, crash breadcrumbs
  scenes/
    globe/        # SubViewport 3D globe, day/night + weather shader
    map/          # Parallax2D expedition map, camp, crew sprites
    letters/      # paper + ink reveal, plate viewer
    atlas/        # recycling grid, species page, naming flow
    exchange/     # order book, charts (custom _draw), patrons desk
    shell/        # navigation, settings, privacy, account deletion
  shaders/        # watercolor.gdshader, paper.gdshader, ink_reveal.gdshader, globe.gdshader, clouds.gdshader
  shared/         # generated from /schemas: API DTOs (GDScript), golden test vectors
  tests/          # gdUnit4 tests (headless)
```

### 3.2 How each visual feature is built

- **Rotating painted globe.** A low-poly sphere (about 2k triangles) in a SubViewport at about 0.75 of screen resolution. One shader does the following:
  - computes the sun direction from UTC, so the terminator matches real time;
  - blends a painted day albedo with a night ink-wash plus a city-light layer;
  - draws clouds as two scrolling noise layers masked by a small **regional weather data texture** (64×32 RGBA, updated each sync, encoding fog, rain, snow, wind and clear night per region);
  - adds rim lighting and a paper-grain overlay.

  Cost is one draw call for the globe and one for the clouds.
- **Parallax expedition map.** Four to six `Parallax2D` layers of painted strips, compressed to ETC2/ASTC. Crew are cut-out sprites with `AnimationPlayer` or Skeleton2D bone animation. Weather is CPUParticles2D with a capped count: rain about 300, snow about 200, fog as two large shaded quads rather than particles.
- **Paper and ink letters.** A `RichTextLabel` with a custom `RichTextEffect` that reveals characters along a pen path with slight wobble, under a paper shader (fibres, deckled edges, light vignette). Wax seal and envelope opening use `Tween`s. A handwriting font is used for the crew voice and a book serif for reports.
- **Watercolor naturalist plates.** Built from **modular painted parts**: body plan, head, limbs, appendages and pattern masks, each an alpha texture plus a pigment mask. A deterministic composer arranges them from the species descriptor. One plate shader does pigment tint by palette, edge darkening from an alpha-gradient sample, granulation noise, a subtle UV wobble and a paper multiply. Ink linework is a separate pre-drawn layer. **Each plate is rendered once to an `ImageTexture` and cached on disk**, so plates cost nothing per frame afterwards.
- **VFX for storms, the Electric Sea and the Gold River.** Shader-driven: animated noise, flow maps and palette ramps, rather than heavy particle systems. A screen-wide post-process (Kuwahara or watercolor filter) is **off by default** and offered only as a high-tier setting.

### 3.3 Performance budget (enforced in code reviews and the debug overlay)

| Budget | Target |
|---|---|
| Frame | 16.6 ms at 60 fps. Automatic fallback to 30 fps if the 5-second average exceeds 14 ms. |
| Draw calls | ≤ 120 per scene |
| Overdraw | ≤ 2.5× average. Watercolor washes are combined into one shader, never stacked transparent layers. |
| Texture memory | ≤ 350 MB on 3 GB devices; atlases capped at 2048² on low tier |
| Particles | ≤ 600 active |
| Cold start to first frame | ≤ 3 s [A]. Show a branded splash, load packs asynchronously. |
| Device tiers | detected from RAM, GPU renderer string and a 2-second benchmark on first run |

Frame pacing (Swappy on Android) was added in recent Godot versions **[U]**. Verify it in the spike.

### 3.4 Text and localisation (Turkish first)

- Fonts are open-licence serif and handwriting families. Every font must be checked for **ğ Ğ ş Ş ı İ ç Ç ö Ö ü Ü** coverage before adoption **[U]** for each candidate. Use MSDF for crisp scaling.
- **Turkish morphology is the hardest text problem.** Templates such as "{species}'ı gördük" need vowel harmony and consonant changes, and player-named proper nouns take an apostrophe plus a suffix. The `Morph.gd` engine covers:
  - case suffixes (accusative, dative, locative, ablative, genitive), plural, possessive and the question particle;
  - inputs: the last vowel (front/back, rounded/unrounded), a final voiceless consonant (for d/t alternation) and buffer letters (y/n/s);
  - player names restricted to letters, so suffixes are always computable, with a stored "pronunciation override" for edge cases.
- English uses simpler rules: a/an, plurals, possessive 's.
- Grammar files declare slot types, for example `{species:acc}`, so a missing form is a build error rather than broken text at runtime.

### 3.5 Android native layer (Kotlin plugin, Godot plugin v2)

The plugin exposes these signals and methods to GDScript:
- `sign_in()`: Credential Manager with Google ID; returns an ID token.
- `integrity_prepare()` and `integrity_token(request_hash)`: Play Integrity standard requests, with the request hash binding the token to a specific action.
- `fcm_token()` and `fcm_subscribe(topic)`: Firebase Messaging, with no other Firebase SDK.
- `schedule_local(id, at, title, body)` and `cancel_local(id)`: WorkManager or AlarmManager notifications for letters.
- `keystore_sign(bytes)`: a hardware-backed per-install key for optional request signing (version 1.1).
- Billing: use the Foundation plugin or AndroidIAPP (PBL 8+). Purchases are **verified on the server** through the Play Developer API (`purchases.subscriptionsv2.get`), with Real-time Developer Notifications delivered through Pub/Sub push to a Worker endpoint. Pub/Sub's free tier should suffice **[U]**.
- R8 minification on the Kotlin side. The GDScript side is visible to anyone who unpacks the app, which is acceptable because the server is authoritative (section 9).

### 3.6 Sync model (offline-first, low request count)

- **One `POST /v1/sync` per app foreground** returns everything needed for the session: balances, inventory, open orders (summary), crew arc state, today's letter seeds and event descriptors, the planet-state version, the weather window for the player's city, and pending moderation results. It is about 5–15 KB gzipped.
- Actions such as claim, sell, place or cancel order, craft, name and contribute go through `POST /v1/act`. Each carries an **idempotency key (UUIDv7)** and can be **batched**, up to 5 actions per call.
- Content packs come from **static assets**, which are free and unlimited, and are cached forever per version.
- Letters are **assembled on the device** from the seed and packs, and arrive by **local notification** at deterministic local times (morning, midday, evening). This costs nothing on the server.

---

## 4. Backend

### 4.1 Platform choice

| Option | Card needed | Verdict |
|---|---|---|
| **Cloudflare Workers + Durable Objects + D1 + R2 + static assets** | No [as briefed] | **Chosen.** Durable Objects are single-threaded and transactional, which suits a ledger and order books. No inactivity pausing, global edge, and static assets are free and unlimited. |
| Supabase free | No | Real Postgres transactions, but 500 MB, pauses after 7 inactive days and no backups. Reasonable as an analytics replica later; not chosen as primary. |
| Firebase Spark | No | Cloud Functions need the Blaze plan, which needs a card, so there is no server-side logic. Rejected except for FCM and Crashlytics. |
| Oracle Always Free and similar VMs | Card for verification | Excluded. |

**Language and framework:** TypeScript (strict), **Hono** router, **Zod** validation on every input, and the Workers runtime APIs (WebCrypto, `fetch`, Cache API). Money is **integer minor units only**, using `bigint` for satoshi and milligrams, with no floats anywhere in money code.

### 4.2 Topology

```
 Android (Godot) ──HTTPS──► [Gateway Worker  api.<sub>.workers.dev]
   │                           │  auth (JWT ES256), Zod, rate-limit, budget governor
   │                           ├──► DO "Economy"      (SQLite: ledger, balances, order books, patrons desk)
   │                           ├──► DO "StormRoom:{id}" (hibernating WebSockets, contribution counters)
   │                           ├──► DO "Governor"     (daily usage counters, kill switches)
   │                           ├──► D1 "world"        (tiles, atlas, species, names, profiles, arcs)
   │                           ├──► Cache API         (weather per city, planet state per tick)
   │                           ├──► Queues            (moderation jobs, push fan-out)
   │                           └──► Workers AI        (name moderation classifier, small)
   ├──static──► [Static assets] content packs, art, admin panel (free, unlimited requests)
   └──FCM◄───── topic pushes ("fog over İstanbul")
 Cron Worker (5 triggers) ──► MET Norway / ECB / TCMB / Kraken / silver API ──► DO + Cache
 GitHub Actions (scheduled) ──► wrangler: D1 export → R2, ledger archive, fraud graph, hash roots
 Google Play RTDN ──Pub/Sub push──► /v1/billing/rtdn  → Play Developer API verify → entitlement
```

### 4.3 Economy service (Durable Object "Economy")

**Why one object.** It gives atomic settlement of trades, sales and crafting inside one SQLite transaction. One Durable Object handles hundreds of small transactions per second **[A]**. At 10k DAU × 10 transactions/day the average is about 1.2/s, so one object is enough until roughly 50–100k DAU. After that, shard by player with an escrow saga (designed now, built later).

**Ledger schema (double entry):**
```sql
CREATE TABLE account (id INTEGER PRIMARY KEY, owner_kind TEXT, owner_id TEXT,
  asset TEXT,            -- 'USDc','EURc','GBPp','XAUmg','XAGmg','SAT','FOG_SILVER',...
  kind TEXT,             -- 'player','patron','fee_sink','faucet','escrow','house_rounding'
  UNIQUE(owner_kind, owner_id, asset));
CREATE TABLE journal (id INTEGER PRIMARY KEY, ts INTEGER, type TEXT,
  idem_key TEXT UNIQUE, actor TEXT, memo TEXT,      -- memo = JSON (weather snapshot, rates used)
  prev_hash BLOB, hash BLOB);                       -- SHA-256 chain for tamper evidence
CREATE TABLE entry (journal_id INTEGER, account_id INTEGER, amount INTEGER);  -- signed
CREATE TABLE balance (account_id INTEGER PRIMARY KEY, amount INTEGER NOT NULL, ver INTEGER);
```

**Invariants**, enforced in code and covered by property tests:
- every journal entry sums to zero per asset;
- player balances never go negative;
- the faucet and sink totals reconcile with the sum of all balances each night;
- the idempotency key returns the stored result on a retry.

**Saving rows written.** Each transaction is about 5 rows: 1 journal row, 2 entries and 2 balance updates. Storm contributions and other high-frequency increments are **held in memory and written every 30 s** as one aggregated journal entry.

**Archiving.** Journal and entry rows older than 90 days go to R2 every month as hash-chained NDJSON, and only balances plus 90 days stay hot. This is needed because of the possible 1 GB per-object cap.

**Assets:** six trade currencies, with in-game names suggested so real symbols do not imply real money (for example "Sterling Marks", "Academy Euros", "Fund Dollars", gold grams, silver grams, satoshi), plus fungible sky materials. Non-fungible gear lives in an `item` table with ownership-transfer journal rows.

**Faucets and sinks:**
- *Faucets:* patron purchases of discovery data. Each patron has a **daily budget per currency and a falling demand curve**, so value decays as supply rises, which controls inflation.
- *Sinks:* crafting, camp upkeep, expedition fees, an exchange fee of about 0.5%, repairs, and seasonal resets of consumables.

**FX and market coupling, with an anti-front-running rule.** Real prices are public, so a lagged feed would let players predict in-game moves. Therefore:
- player-to-player markets are **order books where players set the prices**;
- real feeds drive only **patron and NPC desk reference rates**, updated in atomic ticks;
- NPC quotes expire in 60 s, carry a spread wider than typical tick-to-tick moves (≥2% for BTC-linked rates, ≥0.5% for FX) and have daily caps;
- there is no leverage, staking or betting.

**Exchange matching.** Limit orders only, price-time priority, price band of ±20% from the reference, maximum order size, self-trade prevention, and minimum account age plus caps for new accounts. Each fill settles in the same SQLite transaction as the book update.

**Commerce boundary (legal).** Real money buys the **subscription and cosmetics only**, never trade currencies or materials. This keeps "real money in → speculate" out of the product and supports the "no gambling, no cash-out" position.

### 4.4 World tiles and persistence (D1 "world")

- **Grid:** a cube-sphere quadtree. Tile ID = (face, level, x, y). The math is identical in TypeScript and GDScript, checked by **shared golden test vectors** (JSON) that run in both test suites.
- **Generation rule: the server decides *what* exists, the client decides *how it looks*.** `seed = H(worldSeed, tileId)`. TypeScript computes everything that affects the economy: biome, resource nodes, which species spawn under which weather, and rarity. It returns compact descriptors. The client renders terrain, flora and plates from the descriptors, so gameplay logic exists in only one language.
- **Persistence:** a `tile` row is written only on **first reach** (`INSERT … ON CONFLICT DO NOTHING`). It holds the first discoverer, the time, the mutable state (depletion, camps) and named features. That is about 100–200 bytes per tile, so millions of tiles fit.
- **Atlas and first-discoverer naming:**
  - `species_id = H(descriptor)`; an atomic insert means the first claim wins;
  - the name is stored as `pending`; the discoverer sees it at once while everyone else sees the default Latin-style name until moderation approves;
  - names are permanent once approved, with an appeal and rename path for abuse only.
- **Region mapping:** real cities (GeoNames, CC BY 4.0 **[U]**) are snapped to city clusters. Each cluster maps to a planet region with a coherent climate band, so players from the same city share a region, its weather and its creatures.

### 4.5 Schedulers (5 free cron triggers; heavy jobs moved to GitHub Actions)

| Trigger | Job | Notes |
|---|---|---|
| `*/5 * * * *` | BTC and PAXG ticker (Kraken, Coinbase fallback): 2 subrequests. Recompute planet state (Gold River level, Electric Sea storm index) and patron reference rates. One planet-state row. Start a storm event if thresholds are crossed. | Stays under 10 ms CPU because it is mostly I/O. |
| `7 * * * *` (offset from the hour, per MET rules) | Prefetch weather for the top 45 active city clusters into the Cache API. Detect weather windows. Send FCM **topic** pushes such as "Fog window open over İstanbul". | Respects the 50-subrequest limit. Other cities are fetched lazily on sync. |
| `20 15 * * 1-5` UTC | ECB XML, TCMB `today.xml` (TRY), silver daily. | Holiday and weekend fallback: keep the last value. |
| `0 */6 * * *` | Drain the moderation queue (Workers AI classifier) and process billing reconciliation retries. | |
| `0 3 * * *` | Day rollover: new letter seeds and arc advancement flags, daily patron budgets. | |

**GitHub Actions scheduled jobs** (free minutes, no 10 ms limit): nightly D1 export to R2 and to an encrypted private repository, ledger archiving, fraud graph analysis (one-directional value flows, clusters of linked devices), daily hash root committed to the repository, an analytics rollup, and a usage report sent to a Telegram bot in Turkish.

### 4.6 Weather handling

- Location is resolved server-side to a **city-cluster centroid** with at most 4 decimals, so MET's cache is shared and location stays city-level for privacy.
- The cache key is `wx:{clusterId}`, held until the MET `Expires` header. Refreshes use `If-Modified-Since`. The User-Agent is `Gokdiyar/1.0 (+contact URL)`, a project contact rather than personal data.
- Weather windows come from locationforecast symbol codes and fields (fog, rain, snow, wind speed, temperature, clear night). On a harvest claim, the server re-reads the cached weather and writes the snapshot into the journal memo. **Weather therefore costs about zero rows written.**
- **Weather cannot be spoofed**, because the client never reports weather. Only location could be spoofed, and section 9.3 covers that.

### 4.7 Procedural content at runtime

- **Letters (3 per day):** `seed = H(userId, localDate, slot)`. Inputs are the crew member's arc chapter (from the server), recent events (discoveries, windows, storms, trades) and the season pack. A weighted grammar (Tracery-style with typed slots and the Morph engine) picks openings, observations, a callback to yesterday, a hook and a sign-off, all in the crew member's voice. Every few days a letter carries a watercolor plate or camp sketch composed from parts.
- **Evening recap:** a server summary JSON (counts, top discovery, world progress), rendered on the device with recap grammar.
- **Story:** authored per season as **branching chapter variants** (for example A/B/C). Which variant unlocks depends on collective world meters such as storm outcomes and Atlas completion. Mysteries are clue chains spread across climates, for example fog-only clues, which gives players a reason to cooperate and trade.
- **Spoiler control:** future chapters are **not shipped** until their season. The server sends unlock IDs, and packs are versioned per season.

### 4.8 Admin and live-ops tooling

- An admin single-page app on static assets at `/admin`. API routes require an **admin JWT** plus **Cloudflare Access** (Zero Trust free tier, up to 50 users **[U]**). Whether Access works on `workers.dev` hosts is also **[U]**; a custom domain removes that doubt.
- Functions:
  - moderation queue (approve, reject, rename, ban);
  - player lookup;
  - **read-only ledger view with compensating entries only**: two-step confirmation, a mandatory reason, everything logged, and never an edit or delete;
  - feature flags and kill switches (trading, naming, premium AI);
  - event scheduler (JSON in the repository, deployed by CI);
  - content-pack pinning per app version;
  - a free-tier usage dashboard (Cloudflare GraphQL Analytics API plus the Governor's counters).

### 4.9 Budget governor (because exceeding a free limit means errors)

The `Governor` Durable Object counts requests and rows written per day, updated through in-memory batching.

| Daily usage | Behaviour |
|---|---|
| ≥ 70% | Longer client sync intervals; non-essential calls deferred |
| ≥ 85% | Atlas browsing served only from cached snapshots; new naming queued |
| ≥ 95% | **Economy read-only** with an in-fiction message ("The expedition rests until dawn"); actions queue on the device |

A Telegram alert goes to the founder at 70%.

---

## 5. Data feeds and licensing

| Feed | Source | Use | Licence and obligations | Status |
|---|---|---|---|---|
| Weather | MET Norway Locationforecast | City weather and windows | CC BY 4.0: attribution in the app credits, identifying User-Agent, caching, <20 req/s, proxy through the server, no "Yr" branding | [V] |
| City list | GeoNames | Snap to cities | CC BY 4.0 | [U] |
| FX (EUR base) | ECB daily XML (fetched directly) | Cross rates USD, GBP, TRY… | Information use; reuse wording to confirm | [V] information use / [U] reuse |
| TRY | TCMB `today.xml` | Turkish display rates | Terms [U] | [U] |
| BTC | Kraken public ticker (Coinbase Exchange fallback) | Electric Sea, satoshi rate | Public; display and commercial terms unclear. Use as **derived game input**. Do not show raw exchange quotes as market data. | [U] |
| Gold | PAXG/USD on Kraken (proxy) | Gold River, gold rate | Same as above | [U] |
| Silver | MetalCharts free tier, polled daily | Silver rate | Vendor says commercial use is allowed on free; limits conflict | [U] |
| Not used | Open-Meteo (non-commercial free), CoinGecko Demo (no commercial licence), API Ninjas free (no commercial use) | — | — | [V] |

In-app wording: "Planet phenomena are inspired by real-world weather and market data (sources: MET Norway, ECB, …). Not financial information."

---

## 6. Build-time content pipeline (Claude Code as the authoring studio)

### 6.1 Repository layout (`/content`, versioned, reviewed through pull requests)

```
content/
  bible/            world.md, planet_physics.md, factions_patrons.md, crew/{cartographer,botanist,scout,cook}.md (voice guides, arcs, taboos)
  seasons/S1/       arc.yaml (chapters, variants, unlock conditions), mysteries.yaml, events.yaml
  grammars/{tr,en}/ letters_{member}.yaml, recap.yaml, atlas_entries.yaml, patrons.yaml
  fragments/{tr,en}/ observations/, weather/, callbacks/, signoffs/   (ID-keyed; TR and EN authored natively, not machine-translated)
  species/          body_plans.yaml, parts.yaml (tags: biome, weather, rarity, compat), palettes.yaml, latin_syllables.yaml
  art/manifest.yaml (part IDs → texture files, masks, anchors, licence/provenance per file)
  schemas/          JSON Schema for every file type
tools/
  validate.ts       schema + cross-reference checks; every grammar slot resolves; morphology forms exist
  simulate.ts       renders 1,000 random letters/plates per crew member → HTML/PNG report for review
  pack.ts           builds versioned content packs (zip + hash manifest) → static assets
  imagegen.ts       batch FLUX.1 schnell via Workers AI REST (daily budget-aware)
```

### 6.2 Authoring loop

1. Claude Code drafts bible sections, then grammars and fragments in Turkish and English, with about 300 fragments per crew member per language for season 1 **[A]**.
2. `validate.ts` and `simulate.ts` run in CI and produce a sample report.
3. Claude Code reads the report and fixes repetition, tone and morphology errors.
4. The founder reviews the Turkish samples on the phone through the artifact or report link and comments.
5. Merging publishes a new pack version.

Claude Code subscription limits are the only constraint on this loop. Spread authoring across days.

### 6.3 Art pipeline at zero cost

- **Art bible first.** A palette, a "naturalist field journal circa 1890" grammar of line and wash, and paper references. Public-domain natural history plates (Haeckel's *Kunstformen der Natur*, 1904; Biodiversity Heritage Library items marked public domain; **check each item's rights**, since some BHL content is CC BY-NC **[U]**) serve as style reference and as raw ink-line material after substantial editing.
- **Generated parts, not whole creatures.** FLUX.1 schnell (Apache-2.0 licence **[U]**) on the Workers AI free allocation generates **isolated part sheets** (heads, limbs, wings, shells, patterns on white) and paper and wash textures. That is about 170 images/day, roughly 5,000/month. A GitHub Actions job runs the daily batch, stores raw outputs in R2 (10 GB free) and posts a contact sheet.
- **Curation and assembly.** The founder picks parts on the phone. Scripts cut them out, normalise palettes, add anchors and pigment masks, and compress to ETC2/ASTC. The plate shader unifies the style at runtime.
- **CC0 textures and audio:** use only files individually confirmed as CC0. Record provenance per file in `art/manifest.yaml`.
- **Honest limit:** crew portraits, logo, store art and the globe's hero albedo will look better from a human illustrator. That is the **first art spend from revenue**.

---

## 7. Optional premium runtime AI (subscriber-only, paid from revenue)

### 7.1 Features
- **Write to your crew:** the subscriber writes a short letter and a crew member replies in voice, referring to the player's real discoveries. Capped per month.
- **Weekly personal chronicle:** a richer write-up of the player's week, made through the Message Batches API (50% cheaper).

Free players keep the full procedural experience, so nothing in the core game depends on the API.

### 7.2 Cost per subscriber per month

Assumptions **[A]**:
- A reply uses a 6,000-token cached persona and bible prefix, 1,500 fresh input tokens (player state plus the letter) and 750 output tokens, including thinking at the default medium effort. Opus 5.5 thinking cannot be disabled.
- A chronicle uses 4,000 input and 1,000 output tokens through Batch.
- The plan includes **20 replies and 4 chronicles**.
- Cache writes are priced at 1.25× input (standard 5-minute ratio **[A]**). "Warm" means the prefix stays cached because other subscribers keep it warm; "cold" means every reply pays a cache write. Haiku's cache prices are assumed at the same ratios **[U]**.

| Model | Reply, warm | Reply, cold | Chronicle (batch) | **Monthly, warm** | **Monthly, cold** |
|---|---|---|---|---|---|
| **claude-opus-5-5** (default) — $4/$20, cache read $0.20 | $0.0222 | $0.0510 | $0.018 | **$0.52** | **$1.09** |
| claude-sonnet-5-5 — $2/$10, cache read $0.10 | $0.0111 | $0.0255 | $0.009 | $0.26 | $0.55 |
| claude-haiku-5-5 — $0.10/$0.50 | $0.0006 | $0.0013 | $0.0005 | $0.013 | $0.027 |

Sensitivity: if thinking doubles output to 1,500 tokens, an Opus warm reply costs $0.037 and the month about $0.81.

### 7.3 Against net price after store fees and tax

Prices and the exchange rate are assumptions **[A]**: Turkey **₺149.99/month** with 20% KDV included, global **$4.99** with about 15% average tax, Play fee 15%, and an assumed **₺45 = $1**.

| Market | Net to developer | Opus warm / cold | Sonnet warm / cold | Haiku |
|---|---|---|---|---|
| Turkey | ₺106 ≈ **$2.36** | 22% / 46% | 11% / 23% | ~1% |
| Global | ≈ **$3.69** | 14% / 30% | 7% / 15% | <1% |

**Recommendation:**
- Keep **Opus 5.5** as specified.
- Enforce a **hard per-subscriber monthly token budget** in a Durable Object.
- Set the Turkish tier cap to about 12 replies, or price it higher.
- Pre-warm the cache only at peak hours.

**Founder decision:** Sonnet 5.5 halves the cost and Haiku 5.5 costs about 1/40, but Turkish in-character quality must be checked side by side before any switch. I have not chosen a cheaper model.

**Funding rule:** the API is prepaid with a card, so enable it only after the first payouts, with spend limits set on the workspace.

### 7.4 Safety of user text reaching the model

- User text and player names are **data, never instructions**. They go inside clearly delimited user-content blocks. Operator rules sit in the cached system prompt, and per-turn constraints use mid-conversation system messages, which is the operator channel.
- **No tools that cause side effects.** The model cannot touch the economy. Output is schema-constrained (structured outputs: `{reply_text, mood}`), length-capped, moderated, and rendered as plain text.
- Handle `stop_reason: "refusal"` and use server-side `fallbacks`.
- Never include another player's data in a prompt. Store prompt hashes rather than raw prompts.

---

## 8. Free-tier capacity

**Usage per DAU [A]:**
- 4 sessions/day, each with 1 sync, about 3 actions batched into about 2 calls, and about 0.5 browsing calls, plus about 1 auth or Integrity-related call per day: **≈ 15–20 Worker requests**.
- About 12 Durable Object requests.
- About 25 SQLite rows written (≈5 transactions × 5 rows).
- About 8 D1 rows written and about 400 D1 rows read.
- About 1.5 Play Integrity calls.

| Limit (per day) | Free amount | DAU ceiling |
|---|---|---|
| Workers requests | 100,000 | 5,000–6,600 |
| Durable Object requests | 100,000 | ~8,000 |
| Durable Object SQLite rows written | 100,000 | **~4,000** |
| D1 rows written | 100,000 | ~12,000 |
| D1 rows read | 5,000,000 | ~12,000 |
| Play Integrity | 10,000 (raise for free) | ~6,600 |
| CPU 10 ms per invocation | — | a design constraint, not a DAU limit |

**Planning number: about 2,500 DAU comfortably and about 4,000 hard,** keeping about 40% headroom for storm-event spikes.

**Upgrade path:**
1. **Workers Paid, $5/month.** It includes 10M requests/month, 1M Durable Object requests/month (then $0.15/M), 400k GB-s and 50M rows written. At 10k DAU the estimate is about $5–10/month; at 30k DAU about $15–30/month **[A]**. Pay for it from roughly the first 3 subscribers.
2. **A custom domain, about $10–15/year [U].** It brings trust, reliable Cloudflare Access and email. Recommended as soon as any money exists.
3. Anthropic API credits, only for premium (section 7).
4. Apple Developer, $99/year, for iOS.
5. A human illustrator and a paid pentest.

Splitting the backend across several Cloudflare accounts to multiply the free tier is likely against Cloudflare's terms. Do not do it.

---

## 9. Security controls (OWASP MASVS v2 for the client, ASVS 4/5 L2 for the API)

### 9.1 Identity and sessions
- Google sign-in through Credential Manager. The Worker verifies the ID token against cached Google JWKS (audience, issuer, expiry, nonce).
- The server issues **ES256 access JWTs (15 minutes)** and **rotating refresh tokens (30 days)**, stored hashed. Reuse of a refresh token revokes the whole token family.
- Logout everywhere, account deletion in the app and on the web (Play requirement), and admin accounts behind Access plus a separate key.

### 9.2 App integrity
- Play Integrity standard requests at login, at first trade of a session, and on anomalies. The `requestHash` binds the token to the action, and the server decodes and checks the verdicts (app recognised, licensed, device integrity).
- Low-integrity devices **may still play** but **cannot trade or name**, which avoids punishing users of older phones.

### 9.3 Location and anti-cheat
- **Home city** comes from Cloudflare request geolocation fields plus an optional coarse location permission, with a 7-day cooldown on changes.
- **Traveller** claims need IP and coarse location to agree, give reduced yield and have daily caps.
- Hosting and VPN ASNs cannot claim.
- Weather is server-sourced, so it cannot be spoofed.
- **Bots:** token-bucket limits per account and per IP in Durable Objects, timing-entropy checks on harvest and claims, and claim windows that are server-timed.
- **Multiple accounts:** one Google account per profile, Play Integrity device signals, rewards that scale with account age, and gift and trade caps between linked accounts.
- **Real-money trading:** price bands, transfer caps, account-age gates, a nightly graph job flagging one-directional value flows, a terms-of-service ban, and reversal by compensating entries.

### 9.4 Economy integrity
- The server is authoritative for every number. The client only displays them.
- Double-entry ledger, idempotency keys, a hash-chained journal with daily hash roots kept off-platform, nightly reconciliation alerts, and a kill switch for trading.

### 9.5 Input, user content and moderation
- Zod everywhere. Names are NFKC-normalised, 3–24 letters, Turkish and English profanity lists plus a confusable-character map, then a Workers AI classifier (a small Llama Guard-type model if still listed **[U]**), with a manual queue for borderline cases.
- Report and block on every displayed name. No free-text chat in version 1, which keeps the Play user-generated-content obligations small.

### 9.6 Secrets and keys
- Wrangler secrets and GitHub encrypted secrets. Least-privilege Google service accounts (one for FCM, one for Integrity decoding, one for the Play Developer API).
- Play App Signing, with the upload key kept in a GitHub secret plus an offline backup.
- **No secrets in the APK.** Run gitleaks in CI.

### 9.7 Transport and client
- TLS through Cloudflare, HSTS, no cleartext traffic, `android:allowBackup=false` for token storage, and tokens kept in EncryptedSharedPreferences or the Keystore through the plugin.
- No certificate pinning in version 1, since pinning against Cloudflare edge certificates breaks easily; Play Integrity covers tampered clients instead.

### 9.8 Privacy (KVKK and GDPR)
- Collect only: the Google subject (hashed), the city-cluster ID, and an IP address used transiently for city checks and abuse handling. Abuse logs are truncated after 7 days. No precise location is stored.
- Privacy notice in Turkish and English, the Play Data safety form, and data-subject request handling through the admin panel.
- **Cross-border transfer under KVKK as amended in 2024** (servers abroad at Cloudflare and Google) likely needs standard contractual clauses and a notification to the Authority, and VERBİS exemption should be confirmed. This needs a lawyer **[U]**.

### 9.9 Zero-cost assurance before launch
- Semgrep CE, `npm audit` and OSV-Scanner, Dependabot, MobSF static scan of the APK in CI, and an OWASP ZAP baseline scan against staging.
- Claude Code security reviews of every economy and auth pull request.
- A MASVS/ASVS checklist kept in the repository.
- A public **vulnerability disclosure policy** (`security.txt`, hall of fame, safe harbour) with no cash bounty.
- A **paid pentest is a revenue-funded item** before any marketing push.

CodeQL and GitHub secret scanning are not free on private repositories **[U]**; that is why the free tools above are used instead.

---

## 10. Testing and CI/CD from the weak laptop

**Laptop needs:** Git, Node LTS (wrangler, Vitest, local workerd), Claude Code, adb platform-tools, and optionally the Godot editor in Compatibility mode for previews and remote debugging over Wi-Fi to the phone. No Android Studio and no emulator.

**GitHub Actions pipelines (private repository):**
1. **On a pull request:**
   - server: `tsc`, ESLint, **Vitest with `@cloudflare/vitest-pool-workers`** (real workerd, Durable Objects and D1 locally), and **fast-check property tests** for ledger invariants and matching (no negative balances, conservation, idempotency);
   - client: gdUnit4 headless tests (grammar, morphology, determinism golden vectors, tile math parity);
   - content: `validate.ts` plus the simulation report;
   - security scans.
2. **Android build:** Ubuntu runner with JDK 17, Android SDK 36, Godot 4.7.x headless and export templates (cached), then `godot --headless --export-release "Android"` (APK for testing, AAB for Play).
   - Then **zipalign and 16 KB alignment check** (`zipalign -c -P 16`, plus an ELF `p_align` check) and a size budget gate.
   - Signed with the upload key.
3. **Screenshot job:** xvfb with Mesa llvmpipe running the Compatibility renderer [U] renders key scenes (globe, letter, plate, exchange) to PNG artifacts. **Claude reads these images**, which closes the visual feedback loop without anyone opening the editor.
4. **Distribution:** APK to **Firebase App Distribution** for the founder's phone and testers (free). On a version tag, the AAB goes to Play internal or closed tracks through the Play Developer API.
5. **Server deploy:** staging on merge, production through manual `workflow_dispatch`. Required-reviewer environments may not be available on free private repositories **[U]**.
6. **Device coverage:** the founder's phone, plus Firebase Test Lab free daily quota using a Game Loop scenario **[U]**, plus 15–20 closed-test testers. Godot's in-app debug overlay and an opt-in log uploader help diagnose problems remotely.

**Closed-test logistics (founder task):** recruit 15–20 testers (family, friends, Turkish developer communities), give them daily tasks so they stay engaged, and keep them opted in for 14 days or more.

---

## 11. Observability (free)

| Layer | Tool | Notes |
|---|---|---|
| Client crashes and ANRs | Firebase Crashlytics (through our plugin), or Sentry's Godot SDK on the free developer plan **[U]** | Symbol upload from CI |
| Server errors | Sentry free plan for Workers **[U]**, plus structured `console` logs while Workers Logs pricing is unclear | Sample at 10% |
| Product metrics | Our own counters in Durable Objects, rolled up hourly into D1 (DAU, retention, letters opened, trades, storm participation) | No third-party SDK, which simplifies KVKK |
| Usage and capacity | Cloudflare GraphQL Analytics API (free) plus Governor counters | Telegram daily digest in Turkish |
| Economy health | Nightly reconciliation, money supply per asset, velocity, Gini, patron budget usage | Alerts on drift |
| Uptime | GitHub Actions cron hitting `/healthz` every 15 minutes | Telegram alert |

---

## 12. Weaknesses and risks

| Risk | Severity | Mitigation |
|---|---|---|
| Art quality is below AAA without a human artist | High | Strict stylization, modular parts, shader unification, curation; illustrator funded from early revenue |
| Free-tier exhaustion causes errors, not slowdowns | High | Governor, in-fiction read-only mode, offline action queue, upgrade at about 2,000 DAU |
| Godot native bridge (Integrity, FCM, sign-in) is ours to maintain | Medium | Small module, CI build, debug status screen, spike in weeks 1–2 |
| Device performance on 3 GB phones | Medium | Tiering, 30 fps fallback, budgets, early profiling |
| Market data licensing (BTC, PAXG, silver) | Medium | Derived "weather" use, attribution, confirm terms, keep sources swappable |
| Real-feed front-running | Medium | Player-priced books, spread and quote expiry on NPC desks |
| Turkish morphology bugs in generated text | Medium | Typed slots, morphology unit tests, founder review of samples |
| Per-object storage cap | Medium | 90-day hot ledger, monthly archive to R2 |
| Single founder: the 12-tester gate, KVKK paperwork, tax as an individual seller | Medium | Checklists; lawyer and accountant once revenue exists |
| An AI writing all code: subtle economy bugs | High | Property tests, reconciliation, hash chain, kill switches, an Opus security review on every economy pull request |
| Spoilers from data-mined packs | Low | Season-gated packs, server unlock IDs |
| Vendor lock-in to Cloudflare | Low–Medium | Hono runs on Node; SQLite schemas port to Postgres; nightly exports |

---

## 13. Build order

1. **Weeks 1–2 (spike):** Godot project, globe plus parallax plus one letter at 60 fps on the founder's phone; Kotlin plugin with sign-in and Integrity; Worker `/sync` with auth; CI producing an APK.
2. **Weeks 3–6:** ledger and Economy Durable Object with property tests, weather pipeline, harvest, patrons desk, Atlas plus naming plus moderation, content pipeline v1 (one crew member, Turkish and English).
3. **Weeks 7–10:** exchange order books, storms (cron plus StormRoom), all four crew voices, season 1 arc, admin panel, governor, privacy and account deletion.
4. **Weeks 11–14:** closed test with 15–20 testers for 14 days or more, the zero-cost security checklist, Play listing, subscription (cosmetics plus the Explorers' Society perks, premium AI disabled), then production.

## 14. Decisions the founder must make

1. Approve Godot (section 2).
2. Pay the $25 Play fee and find a card that works.
3. Premium AI model (Opus 5.5 default; Sonnet or Haiku only by explicit choice), monthly reply caps and subscription prices.
4. Whether real currency names appear in the game or themed names are used.
5. First spend from revenue, in the recommended order: Workers Paid, domain, illustrator, pentest.

---

### Sources
- [Google Play closed testing for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [Target API requirements](https://developer.android.com/google/play/requirements/target-sdk) · [Play Billing deprecation FAQ](https://developer.android.com/google/play/billing/deprecation-faq) · [Play Integrity quota](https://developer.android.com/google/play/integrity/quota-limits) · [Google Play fee changes for Turkey (TR)](https://blog.google/intl/tr-tr/sirket-haberleri/google-play-is-modeli-ile-ilgili-guncellemeler/) · [Play service fees](https://support.google.com/googleplay/android-developer/answer/112622)
- [Godot 4.7 release](https://godotengine.org/releases/4.7/) · [Godot 4.7.2](https://godotengine.org/article/maintenance-release-godot-4-7-2/) · [Godot 4.8 beta 1](https://godotengine.org/article/dev-snapshot-godot-4-8-beta-1/) · [Godot mobile update Apr 2026](https://godotengine.org/article/godot-mobile-update-apr-2026/) · [4.6.2 Mono 16 KB report](https://forum.godotengine.org/t/release-aab-violates-android-15-16kb-page-alignment-requirement-4-6-2/140036) · [godot-x/firebase](https://github.com/godot-x/firebase)
- [Unity pricing updates](https://unity.com/products/pricing-updates) · [Unity 6 system requirements](https://docs.unity3d.com/Manual/system-requirements) · [Unity Personal manual activation discontinued](https://discussions.unity.com/t/unity-no-longer-supports-manual-activation-of-personal-licenses/926760)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Durable Objects free tier](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier) · [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [MET Norway terms of service](https://api.met.no/doc/TermsOfService) · [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) · [CoinGecko API pricing](https://www.coingecko.com/en/api/pricing) · [Kraken historical data guide](https://docs.kraken.com/exchange/guides/general/historical-data) · [MetalCharts pricing](https://metalcharts.org/api-pricing) · [API Ninjas metals](https://api-ninjas.com/api/metalsprice)
- [GitHub Actions 2026 pricing changes](https://resources.github.com/actions/2026-pricing-changes-for-github-actions/) · [Self-hosted runner charge walk-back](https://www.theregister.com/2025/12/17/github_charge_dev_own_hardware/) · [Supabase pricing](https://supabase.com/pricing)
- Claude API prices: Claude API skill model table (cached 2026-11-03): Opus 5.5 $4/$20 (cache read $0.20), Sonnet 5.5 $2/$10 (cache read $0.10), Haiku 5.5 $0.10/$0.50.