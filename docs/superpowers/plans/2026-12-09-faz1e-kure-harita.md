# Faz 1E — Küre ve Kamp Haritası Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player can leave the living camp scene for two more places:
- **Mistcoast camp map.** 127 hex tiles on an AI-painted map. Painted mist drifts over the tiles the player has not reached. Each daily discovery lifts the mist from the tile where it was found and from that tile's neighbours, and leaves a plate marker there. Tapping the camp tile goes back to the living scene; tapping a find opens its species page.
- **Planet globe.** A rotating AI-painted globe. Real UTC day and night, a Mistcoast camp marker, and "sky echoes" of the live weather in the 13 camp cities (the Mirror).

Both screens follow the Low, Medium and High quality tiers.

**Architecture:**
- **The map is content.** `content/map/mistcoast.v1.json` (127 tiles: id, axial q/r, biome, plus the pixel layout of the painted map) is produced once by a deterministic build script and committed. The server and the app read the same file, so no RNG is shared across languages.
- **Server, discovery.** The server chooses the tile at discovery time, inside the existing `Game.act` transaction, and stores it in a new nullable `field_find.tile` column. That adds no rows.
- **Server, sync and sky.** Sync gains `map.finds`, the latest find per tile. A new `GET /v1/sky` serves each camp city's current weather type. It reads FeedsDO through one new RPC and is cached at the edge for 10 minutes.
- **Art is made at build time only**, with the plate pipeline: FLUX.2 klein 4B, image-to-image from code-drawn guide images. That gives a top-down painted map and an equirectangular globe albedo. The founder approves both before they ship.
- **App screens.** Both are plain Flutter with a fragment shader each (`map.frag`, `globe.frag`) under `InteractiveViewer` and gesture detectors. Flame is not added (Ruling R1).

**Tech Stack:**
- Server: TypeScript strict, Hono, Durable Objects on SQLite, zod, vitest + `@cloudflare/vitest-plugin` + fast-check.
- App: Flutter, Riverpod 3, gen-l10n, fragment shaders.
- Build: Node 20 with `sharp` (already in `content/species/build`); Workers AI REST at build time only.

**Spec:**
- `docs/design/00-onayli-plan.md`:
  - §5.1 first line: "Mistcoast bölgesi küre + kamp haritası (~120 karo), Düşük/Orta/Yüksek katmanlar".
  - §3 lines 75–76: globe and expedition map.
- `docs/design/02-mimari-kod-oncelikli.md` §2.3 (globe: ray–sphere, albedo + height, real UTC sun, weather layer, 0.6/0.8 scale) and §3.5 (tiles generated once, pure function, only deltas stored).
- `docs/design/04-oyun-sistemleri.md` :596 (Mistcoast, hex tiles, 3 biomes) and :280 (the Mirror).
- `content/art/art-bible.md` v1.0. It overrides every "procedural painted albedo / watercolor" line in 00 and 02.
- Roadmap row 1E in `docs/superpowers/plans/2026-12-07-faz1-yol-haritasi.md`: "canlı sahnenin haritaya bağlanması".

## Global Constraints

- **Zero budget.**
  - Workers Free, Firebase Spark, GitHub Free.
  - 1E adds **no** Durable Object row writes per player-day: the tile is a column on the existing find row. A test pins this.
  - `/v1/sky` adds at most 1 FeedsDO request per 10 minutes per edge location.
- **Workers AI.** Build time only, within 10,000 neurons/day. 1E art gets at most 2,500 neurons on any day the plates also run.
- **Art bible §8.** No faces, people, text, letters, logos, flags or signatures. Art counts only after founder approval plus a `content/art/provenance.yaml` entry. Candidates go to the git-ignored `art-out/`.
- **The token.** The `.dev.vars` token is never printed, logged, committed or copied.
- **Copy.** TR and EN text is written natively, never translated. No pressure, streak, countdown or loss wording; reuse `bannedIn`.
- **Privacy.** Sky data is per city, never per player. No uid or pid appears in `map` or `/v1/sky`.
- **The server is authoritative for the tile.** The client only draws what sync says. The client re-derives the revealed set with the same rule as the server, and the two are checked against a shared fixture.
- **Flutter is not installed locally.** Dart RED and GREEN are observed in GitHub Actions only. Batch app commits; 1E budgets about 8 app CI runs.
- **Commits** end with the two attribution lines (`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, `Claude-Session: https://claude.ai/code/session_01UhE1nQSvueE8f6i2AXqt1y`).

## Review Focus

1. **Finds made before 1E have `tile = NULL`.** They must not crash sync, the map, or the revealed-set rule. They are simply absent from the map. Task 2 test.
2. **Every non-sea tile is already revealed.** Discovery must still succeed: it picks a repeat tile of the right biome, and no exception escapes. Task 2 test.
3. **`/v1/sky` fails, is slow, or returns stale data.** The globe still renders, without echoes or with stale ones, and shows no error dialog. Tasks 2 and 5 tests.
4. **A tap near a hex edge at 3× zoom.** It must open the tile under the finger, never a neighbour. Task 4 property test over random points.
5. **Globe seam and poles.** There must be no visible line at longitude ±180° and no pinched smear at the poles. Task 3 makes the albedo wrap seamlessly; Task 5 samples with wrap and fades the poles into ice. Checked on the founder's contact sheet.

## Rulings made while planning (orchestrator)

- **R1. No Flame.** `InteractiveViewer` + `CustomPainter` + `FragmentShader` cover camera, pan and zoom, tap targets and the living overlay with zero new dependencies. Cost if wrong: if MVP caravans or parallax need Flame, it can be added then without rewriting the tile logic.
- **R2. A shared map.** One Mistcoast map; every crew camps on tile 0. Tiles revealed are personal. Cost if wrong: if per-city regions are wanted, `mistcoast.v1.json` becomes one file per cluster and the schema is unchanged.
- **R3. Biomes follow the three live weathers.**
  - `marsh` ↔ fog, `forest` ↔ rain, `ridge` ↔ clear_night.
  - Plus `camp` (tile 0) and `sea` (never discoverable, west coast on rings 5–6).
  - Calm-day finds go to the biome of the species' own weather.
- **R4. Reveal rule.**
  - `revealed = {0} ∪ ring1 ∪ ⋃_{finds with tile t} ({t} ∪ neighbours(t))`, with sea tiles included when adjacent; this is pure.
  - **Pick rule:** among unrevealed non-sea tiles whose biome matches, take the lowest ring that has any, then `fnv1a32(pid|day|tile) % n` over them sorted by id.
  - Otherwise, any unrevealed non-sea tile by the same rule. Otherwise, all matching tiles (a repeat).
- **R5. Globe geography.**
  - Alien continents, generated procedurally and then painted; the grid is aligned with Earth's.
  - Mistcoast sits at 40.5°N, 29.0°E. The 13 city echoes sit at their real coordinates.
- **R6. Low tier.** Low runs the same shaders at 0.5 scale with a `uLow` flag: one noise octave and no echoes animation on the globe; a static mist image instead of drifting mist on the map. This replaces the CI-baked 64-frame sprite sheet (02 §2.3). Headless shader capture in CI is not available to us. Cost if wrong: if the ≈3 GB device misses 30 fps, revisit with a sprite sheet.
- **R7. Edge-cached sky.** `/v1/sky` instead of adding sky data to sync, so sync makes no extra DO call per app open.
- **R8. Gating.** Until the founder approves the map and globe art, the two header buttons are hidden by a build constant `kWorldArtApproved` (the same gating idea as draft species). Widget tests use test assets.

---

### Task 1: Mistcoast map content

**Files:**
- Create: `content/map/build/gen-map.js`, `content/map/build/gen-map.test.js`, `content/map/mistcoast.v1.json`, `content/map/fixtures/revealed.v1.json`
- Modify: `content/species/build/package.json` only if a test runner script is needed (reuse `node --test`).

**Interfaces:**
- **Produces `mistcoast.v1.json`:**
  ```
  {
    "version": 1,
    "seed": 19721,
    "radius": 6,
    "layout": { "size": 1024, "hexPx": number, "origin": [512, 512], "orientation": "pointy" },
    "tiles": [ { "id": 0, "q": 0, "r": 0, "ring": 0, "biome": "camp" }, ... 127 ]
  }
  ```
  - Ids are ordered by ring, then by angle clockwise from east; tile 0 is the centre.
  - `hexPx` is the largest pointy hex size such that radius 6 fits inside 1024 px with a 24 px margin.
- **Produces `art-out/map/guide.png`** (1024², flat biome colours, sea blue, camp ochre, thin dark hex lines). This is the img2img guide for Task 3.
- **Produces `revealed.v1.json`:** `[{ "finds": [tile ids], "revealed": [sorted ids] }]`, 6 cases. Golden cases for R4, consumed by Tasks 2 and 4.

- [ ] **Step 1: Write `gen-map.test.js`** (`node --test`). It asserts:
  - 127 tiles with unique ids 0..126.
  - Tile 0 is `camp` at (0,0).
  - Ring 1 contains marsh, forest and ridge.
  - Each of marsh, forest and ridge has ≥ 28 tiles.
  - Sea only on rings ≥ 5 and only where q < 0 (the west).
  - Every non-sea tile is reachable from 0 through non-sea neighbours.
  - Running the generator twice gives byte-identical JSON.
  - Every centre pixel computed from `layout` lies inside [24, 1000].
  - The fixture's revealed sets match `revealedSet()` exported from the script.
- [ ] **Step 2: Run `node --test content/map/build/`.** Expected: FAIL (the module is missing).
- [ ] **Step 3: Implement `gen-map.js`.**
  - Exports `tiles()`, `neighbours(id)`, `revealedSet(findTiles)`, `layout()`, `guidePng(path)`.
  - Biomes come from two seeded value-noise fields on (q, r) with the seed `19721`. Re-roll with seed+1 until the constraints hold; record the final seed.
  - When run as main, it writes the JSON, the fixture and the guide.
- [ ] **Step 4: Run the tests.** Expected: PASS. Also run `node content/map/build/gen-map.js` twice and check that `git diff --stat` is empty the second time.
- [ ] **Step 5: Commit** `feat(content): Mistcoast 127-tile map, reveal fixture, art guide`.

### Task 2: Server — tile at discovery, `map` in sync, `/v1/sky`

**Files:**
- Create: `server/src/game/map.ts`, `server/src/routes/sky.ts`, `server/test/game/map.test.ts`, `server/test/routes/sky.test.ts`
- Modify:
  - Game layer: `server/src/game/discovery.ts` (tile pick + column), `server/src/game/game.ts` (`map` in SyncResponse).
  - Feeds and routing: `server/src/feeds/feeds-do.ts` (`skyNow(now)` RPC), `server/src/index.ts` (route).
  - Contract: `server/openapi.yaml` → 0.4.0.

**Interfaces:**
- **Consumes:** `content/map/mistcoast.v1.json` and `content/map/fixtures/revealed.v1.json` (Task 1).
- **Produces, from `map.ts`:**
  - `MAP` (zod-parsed).
  - `biomeOf(weather: LiveWeather): Biome`.
  - `revealedSet(findTiles: number[]): Set<number>`.
  - `pickTile(revealed: Set<number>, biome: Biome, seed: string): number`.
- **Produces in discovery:** `Discovery` gains `tile: number`, and `field_find` gains `tile INTEGER` (via `addColumnIfMissing`, nullable).
- **Produces in sync:** `map: { version: 1; finds: { tile: number; speciesId: string; day: string }[] }`. Latest find per tile; NULL tiles are skipped.
- **Produces `GET /v1/sky`:** auth like `/v1/sync`. Response: `{ at: number; cities: { id: CityId; lat: number; lon: number; type: WeatherType | null }[] }`. Header: `Cache-Control: private, max-age=600`. Edge cache: `caches.default`, keyed by the 10-minute bucket, shared across users because the body has no user data.

- [ ] **Step 1: Write the failing tests.**
  - `revealedSet` equals every fixture case.
  - `pickTile` is deterministic and prefers the lowest ring of the matching biome.
  - Fallback to any unrevealed tile, then to a repeat when everything is revealed (Review Focus 2).
  - Discover stores the tile and the action result includes it.
  - Sync `map.finds` is the latest per tile.
  - A row inserted with `tile = NULL` (simulating a legacy find) leaves sync fine and the map without it (Review Focus 1).
  - The migration is a no-op on a second run.
  - The row-write budget test from 1D is unchanged (≤ 46 table rows per player-day).
  - `/v1/sky`:
    - Returns 13 cities with `type` from FeedsDO.
    - A FeedsDO exception gives 200 with all `type: null` (Review Focus 3).
    - 401 without auth.
- [ ] **Step 2: Run `cd server && npx vitest run test/game/map.test.ts test/routes/sky.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement the files listed above.** Import the JSON the way `species.ts` imports the catalog.
- [ ] **Step 4: Run `cd server && npx vitest run && npx tsc --noEmit`.** Expected: all pass, with 262 + the new tests.
- [ ] **Step 5: Commit** `feat(server): tile per discovery, map in sync, edge-cached /v1/sky`.

### Task 3: World art — painted map and globe albedo

**Files:**
- Create:
  - Map and globe build scripts: `content/map/build/globe-guide.js`, `content/map/build/paint.js`, `content/map/build/seam.js` and their `*.test.js`.
  - Shipped art: `apps/gokdiyar/assets/world/mistcoast.webp` (2048², upscaled from 1024 with sharp lanczos), `apps/gokdiyar/assets/world/globe_albedo.webp` (2048×1024), `apps/gokdiyar/assets/world/globe_height.webp` (1024×512, grey), `apps/gokdiyar/assets/world/mist.webp` (512², tileable mist for the map's Low tier).
- Modify: `content/art/provenance.yaml`.

**Interfaces:**
- **Consumes:** `art-out/map/guide.png` (Task 1); the `gen-plates.js` helpers for the token, the quota error (exit 3) and the request.
- **Produces:** the asset files above, with fixed paths, consumed by Tasks 4 and 5.

- [ ] **Step 1: Write the build tests.**
  - `globe-guide.js` gives a 2048×1024 equirect guide and a height map. Both are horizontally periodic: column 0 equals column 2047 after `seam.js`.
  - Land is about 35% ±5%.
  - The Mistcoast pixel (40.5°N, 29.0°E) is land within 3 px of a coastline.
  - `seam.js` makes any image wrap: the mean absolute difference between the first and last column is < 2/255.
  - `paint.js --dry-run` prints the prompts and planned neuron cost without calling the API.
- [ ] **Step 2: Run `node --test content/map/build/`.** Expected: FAIL.
- [ ] **Step 3: Implement the scripts.**
  - **Map.** klein 4B img2img (`input_image_0` = guide), prompt: "Top-down hand-painted fantasy cartography of a misty coastal wilderness, realistic light, magical dreamlike atmosphere; marshes where pale violet, rain forest where green, star-lit ridges where grey-blue, sea to the west; no text, no labels, no people, no frame". 2 seeds.
  - **Globe.** The same at 2048×1024 if the model accepts it, else 1536×768 upscaled. Prompt: an equirectangular painted planet map; colours from the guide. 2 seeds.
  - **Post-processing.** Run `seam.js` on the globe; write `art-out/world/*`; make a contact sheet.
- [ ] **Step 4: Paint and get approval.**
  - Run the tests: PASS.
  - Run `paint.js` on the first day the plates leave ≥ 1,500 neurons.
  - Look at every image (text, faces, frames, seam) and publish the contact sheet as a private artifact.
  - The founder picks; `import-world.js` copies the picks to the assets and writes provenance.
- [ ] **Step 5: Commit** `art(world): Mistcoast map and planet albedo (founder-approved)`.

### Task 4: App — camp map screen

**Files:**
- Create:
  - Code: `apps/gokdiyar/lib/world/hex.dart`, `apps/gokdiyar/lib/world/map_data.dart`, `apps/gokdiyar/lib/screens/map_screen.dart`, `apps/gokdiyar/shaders/map.frag`.
  - Tests: `test/world/hex_test.dart`, `test/world/map_data_test.dart`, `test/screens/map_screen_test.dart`.
- Modify:
  - Data and assets: `lib/model/sync.dart` (`MapView`), `tool/copy_content.py` (copy `mistcoast.v1.json` and the fixture to the assets and the test fixtures), `pubspec.yaml` (assets, shader).
- **Consumes:** the map JSON and fixture (Task 1), sync `map.finds` (Task 2), the world assets (Task 3), `SpeciesPage` and `PlateView` (1D), `QualityTier`.

**Interfaces:**
- **Produces in `hex.dart`:**
  - `Offset hexCenter(int q, int r, MapLayout l)`.
  - `int? tileAt(Offset p, MapData m)` (axial rounding).
  - `List<int> neighbours(int id)`.
- **Produces in `map_data.dart`:** `MapData.load()` and `Set<int> revealedSet(Iterable<int> findTiles)`.
- **Produces:** `MapScreen` with keys `map-tile-<id>` (semantics) and `map-camp`.

- [ ] **Step 1: Write the failing tests.**
  - `hexCenter` matches the JSON layout for 5 tiles.
  - `tileAt(hexCenter(t))` returns `t` for all 127 tiles.
  - Property test: 500 random points within 0.95 of a hex's inner radius map to that hex (Review Focus 4).
  - `revealedSet` equals every fixture case.
  - Widget tests:
    - A find marker appears on its tile.
    - Tapping it pushes `SpeciesPage`.
    - Tapping `map-camp` pops back.
    - Low tier builds no `FragmentShader` widget.
    - A NULL/absent `map` field in sync renders the map with only the start reveal.
- [ ] **Step 2: Push and watch CI.** Expected: FAIL (missing files).
- [ ] **Step 3: Implement.**
  - `InteractiveViewer` (scale 1–3, constrained) over a `Stack`:
    - The painted map image.
    - A `CustomPaint` with the `map.frag` overlay. Uniforms: time, a 128² revealed-mask image (hex polygons, blurred 2 px), the current weather type, the tier.
    - Ink hex outlines for revealed tiles.
    - Plate-thumbnail markers in circles.
    - The camp marker with a 4 s breathing glow.
  - Mist drifts 10–20 s per cycle and nothing jumps (art bible §3).
  - Respect reduced motion: stop the animation and keep a static mist.
- [ ] **Step 4: Push.** Expected: CI green.
- [ ] **Step 5: Commit** `feat(app): Mistcoast camp map with living mist and plate markers` (batched with Task 5 if CI runs are short).

### Task 5: App — planet globe

**Files:**
- Create:
  - Code: `apps/gokdiyar/lib/world/globe_view.dart`, `apps/gokdiyar/lib/world/sky_echo.dart`, `apps/gokdiyar/lib/screens/globe_screen.dart`, `apps/gokdiyar/shaders/globe.frag`.
  - Tests: `test/world/globe_test.dart`, `test/screens/globe_screen_test.dart`.
- Modify: `lib/net/api.dart` (`Future<SkyNow?> sky()`, never throws), `pubspec.yaml`.
- **Consumes:** `/v1/sky` (Task 2), the globe assets (Task 3), `lib/scene/sun.dart` (subsolar point from UTC), `QualityTier`.

**Interfaces:**
- **Produces in `globe_view.dart`:**
  - `GlobeView({required double yaw, required double pitch, required DateTime utc, required List<SkyEcho> echoes, required QualityTier tier})`.
  - `Vector3 latLonToUnit(double lat, double lon)`.
  - `({double lat, double lon}) subsolar(DateTime utc)`.
- **Produces in `sky_echo.dart`:** `SkyEcho(lat, lon, type, mine)`; at most 16 echoes are passed as uniforms.

- [ ] **Step 1: Write the failing tests.**
  - `subsolar` at the 2026-06-21 12:00 UTC solstice is within 0.5° of (23.44°N, ~0°E); at 2026-12-21 it is within 0.5° of (−23.44°, …).
  - `latLonToUnit` round-trips.
  - The echo list is capped at 16, and the player's city is always included.
  - Widget tests:
    - `sky()` returning null still builds the globe with zero echoes and no dialog (Review Focus 3).
    - The Mistcoast marker is present.
    - Drag changes the yaw.
    - Low tier sets the `uLow` uniform to 1.
- [ ] **Step 2: Push.** Expected: FAIL.
- [ ] **Step 3: Implement `globe.frag`.**
  - Geometry: ray–sphere intersection; the albedo is sampled with wrapped longitude; poles above |lat| 78° fade to painted ice (Review Focus 5); the height map gives relief shading.
  - Day and night: the sun vector comes from `subsolar`, with a soft terminator (twilight band about 6°) and a warm-to-violet night tint. The night side carries a faint bioluminescent glow along the Mistcoast coast.
  - Atmosphere and sky: a thin magical atmosphere rim and a slow star field behind the planet.
  - Echoes:
    - fog: a drifting pale veil;
    - rain: grey swirl;
    - clear_night: twinkle;
    - others: none.
    - The player's echo carries a faint thread arc to Mistcoast.
  - Scale and motion: 0.6/0.8 render scale (Medium/High) and 0.5 with `uLow`. Auto-rotate at 1 revolution per 90 s, and stop on reduced motion.
- [ ] **Step 4: Push.** Expected: CI green.
- [ ] **Step 5: Commit** `feat(app): living planet globe with real sun and sky echoes`.

### Task 6: Navigation, copy, gate and merge

**Files:**
- Modify:
  - App: `lib/screens/header_buttons.dart` (map and globe buttons behind `kWorldArtApproved`), ARB files (TR/EN: `mapTitle`, `globeTitle`, `mapCampHint`, `globeEchoMine`, `globeMistcoast`).
  - Docs: `docs/superpowers/plans/2026-12-07-faz1-yol-haritasi.md` (row 1E state).
- Create: `docs/faz1e-kapi.md` (a Turkish phone checklist: open the map, pinch, tap a find, return to camp; open the globe; check day and night against the real time; tier diagnostics fps on both screens).

- [ ] **Step 1: Write the widget tests.**
  - With `kWorldArtApproved` false, no map or globe button.
  - With it true, both push their screens.
  - `bannedIn` finds no banned words in the new ARB strings.
- [ ] **Step 2: CI RED, implement, then CI GREEN.**
- [ ] **Step 3: Final whole-branch review** (Opus `code-reviewer` with the Review Focus above), then one fix pass. Once the art is approved, flip `kWorldArtApproved`, build the tester APK, merge `faz1e` into main and push.
