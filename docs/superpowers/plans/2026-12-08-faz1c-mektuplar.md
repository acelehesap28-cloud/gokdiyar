# Faz 1C — Mektuplar: Selin'in Şafak mektubu ve Kamp Ateşi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every morning the player reads a Dawn letter from Selin, written on the device from the real sky of their city (today's forecast windows, last night's harvest, Fog Silver tarnish) in natural Turkish or English, and every evening a Kamp Ateşi screen sums up the day with a note from Lin; letters never expire and never repeat for 60 days.

**Architecture:** Content is data: `content/letters/` holds JSON grammars per character, language and letter type (Tracery-style rules with tag conditions and typed slots such as `{city.name|loc}`), bundled into the app as assets. The app gets a small story engine in `lib/story/`: `tr_morph.dart` (Turkish suffixes), `grammar.dart` (seeded, condition-aware expansion with a no-repeat memory), `context.dart` (variables and tags built from `SyncState`). The server adds the few facts letters need to `/v1/sync` (day on the planet, the next hours' forecast types, today's harvest). A CI linter + fuzz test renders thousands of letters per build. Rendering costs the server nothing.

**Tech Stack:** Dart/Flutter (as 1B), JSON content, server TypeScript (as 1A). No new runtime dependencies.

**Spec:** `docs/design/04-oyun-sistemleri.md` §1.1, §3.4, §3.6, §3.7 (binding for letters); `docs/design/00-onayli-plan.md` §4.3, §5.1 (G1: 50 Turkish letters, ≥90 % natural to the founder). Roadmap: `docs/superpowers/plans/2026-12-07-faz1-yol-haritasi.md`.

## Global Constraints

- Letters are rendered on the device; the server only supplies facts. Seed = `hash(pseudonymous account code, local date, slot)` → same letter on every open.
- Length: Dawn letter 90–180 words (spec §3.7). Campfire screen lines ≤ 30 words each.
- No-repeat: a fragment is not reused for 60 days per player; openings and sign-offs 30 days (spec §3.7). Memory stored on the device.
- Consistency: the weather a letter names equals the server's (forecast/current); never mention a material the player didn't get; at most one P.S.
- TR and EN are written separately (not translated). Turkish suffixes on any inserted name go through `trSuffix` (vowel harmony, buffer letters, consonant assimilation, apostrophe for proper nouns).
- Banned in letters and notifications: loss/streak/guilt/countdown wording (shared list with 1B's notification test), real-money terms for in-game currencies, any face description of the crew.
- Letters never expire: rendered letters are kept in a local archive; absence is shown as story ("while you were away" when the player returns after ≥ 2 days).
- The crew in 1C: Selin writes the Dawn letter; Lin writes the cook's note on the Campfire screen. Other members appear only by name.

## Review Focus

1. A Turkish city or species name with an unusual ending (İzmir → İzmir'de, Trabzon → Trabzon'da, Bursa → Bursa'ya, Erzurum'u, "Kül Fenerböceği'ni") → correct suffix every time (Task 2 golden table).
2. A grammar path that leaves an unresolved slot or a raw `#rule#` in the text → never shipped (Task 5 fuzz).
3. The weather named in the letter disagrees with the sky the server reports → impossible by construction (Task 4 tags + Task 5 assertion).
4. Same player, same day, reopening the app → the identical letter; next day → different openings (Task 3 determinism + memory tests).
5. A player away for 5 days → one "while you were away" letter, not five, and nothing framed as loss (Task 6).

---

### Task 1: Server — facts letters need

**Files:** Modify `server/src/game/game.ts`, `server/src/feeds/feeds-do.ts`, `server/src/game/feeds-source.ts`, `server/openapi.yaml`; regenerate `apps/gokdiyar/test/fixtures/sync_*.json`; Test `server/test/game/sync.test.ts`, `server/test/routes/contract.test.ts`

**Interfaces:**
- `SyncResponse.player.dayOnPlanet: number | null` (= whole local days since `created_at` + 1)
- `SyncResponse.forecast: { start: number; type: WeatherType }[]` — the next 18 forecast hours of the camp city, classified (from the cached MET body; no extra MET call); `[]` when unavailable
- `SyncResponse.today: { harvested: Grant[]; drew: boolean }` — this local day's jar claims (sum per asset, from the ledger journal of the player's pseudonym) and whether the Steady Draw was taken
- `FeedsSource.forecast(city, now): Promise<WeatherHour[]>`; `FeedsDO.forecast(city, now)`
- [ ] Step 1: failing tests — `sync.test.ts`: `dayOnPlanet counts local days`, `forecast has the next hours`, `today sums this local day's harvest only`, `feeds down → forecast []`; contract validates the new fields. Step 2: RED. Step 3: implement. Step 4: suite green; regenerate the two app fixtures (dump test as in 1B). Step 5: commit `feat(server): mektuplar için gün, tahmin ve bugünün hasadı`.

### Task 2: Turkish suffixes (`tr_morph`)

**Files:** Create `apps/gokdiyar/lib/story/tr_morph.dart`; Test `apps/gokdiyar/test/tr_morph_test.dart`

**Interfaces:** `enum TrCase { acc, dat, loc, abl, gen, ins }`; `String trSuffix(String word, TrCase c, {bool proper = true})` → the word with its suffix (apostrophe before the suffix when `proper`); `String trPlural(String word)`.
- Rules: last vowel decides back/front and rounded/unrounded; buffer `y` (acc/dat/ins), `n` (gen) after a vowel; `d→t` after voiceless consonants (ç f h k p s ş t) for loc/abl; proper nouns are not softened (Mehmet'e, Trabzon'u); acronyms/numbers out of scope (names restricted to letters, spec §3.7).
- [ ] Step 1: golden table test with ≥ 80 cases covering all 13 cities × 6 cases plus species-style compounds ("Kül Fenerböceği" → acc "Kül Fenerböceği'ni"), words ending in each vowel and in voiceless/voiced consonants, and `proper: false` ("kitap" → "kitabı" is out of scope: common nouns in content are written inflected by hand — the test asserts proper-noun behaviour only and documents this). Step 2: RED (CI). Step 3: implement. Step 4: GREEN. Step 5: commit `feat(app): Türkçe ek kuralları`.

### Task 3: Grammar engine

**Files:** Create `apps/gokdiyar/lib/story/grammar.dart`, `apps/gokdiyar/lib/story/seed.dart`; Test `apps/gokdiyar/test/grammar_test.dart`

**Interfaces:**
- Content JSON: `{ "id", "lang", "rules": { "name": [ { "text": "…", "when"?: ["fog", "!rain", "witness"], "id"?: "selin.dawn.open.07", "kind"?: "opening"|"closing"|"body" } ] } }`; `#rule#` expands a rule; `{path}` / `{path|acc}` inserts a variable (filters: `acc dat loc abl gen ins upper` — TR filters via `trSuffix`, EN ignores case filters); `{n:3-5}` a seeded number.
- `class Grammar { Grammar.fromJson(Map); String expand(String rule, LetterContext ctx, Memory mem, Rng rng); }` — chooses only options whose `when` tags all hold (`!tag` = must not hold); prefers options not used within their window (60 days body, 30 days opening/closing); records used ids in `Memory`; throws `GrammarError` on an unknown rule or variable (so fuzz catches it).
- `class Rng` — xorshift32 seeded by `fnv1a32(String)`; `int next(int n)`.
- `class Memory { Map<String, String> lastUsed /* id → yyyy-mm-dd */; bool fresh(id, kind, today); void use(id, today); toJson/fromJson }`.
- [ ] Step 1: failing tests — `same seed → same text`; `when tags filter options`; `fresh options preferred, falls back when all used`; `memory roundtrip`; `unknown variable throws`; `|loc filter uses trSuffix in tr, nothing in en`. Step 2–4: RED → implement → GREEN. Step 5: commit `feat(app): mektup dilbilgisi motoru`.

### Task 4: Letter context from the server state

**Files:** Create `apps/gokdiyar/lib/story/context.dart`; Test `apps/gokdiyar/test/letter_context_test.dart`

**Interfaces:** `class LetterContext { final Map<String, Object> vars; final Set<String> tags; Object? lookup(String path); }`; `LetterContext dawnContext(SyncState s, Locale l, DateTime localNow)`; `LetterContext campfireContext(SyncState s, Locale l, DateTime localNow, {required int daysAway})`.
- Vars: `day`, `city.name`, `region.name` ("Sis Kıyısı"/"Mistcoast"), `yield.<material>` (formatted from `jars`/`today.harvested`), `forecast.first` (localized weather word), `fog.tarnishing`, `crew.*.first` (Selin, Amara, Mateo, Lin).
- Tags: today's dominant forecast type (`fog`/`rain`/`clear_night`/`clear`), `witness`, `jars_full` (pending ≥ 1 unit), `tarnish` (tarnishing > 0), `flask_owned`, `draw_taken`, `first_week` (day ≤ 7), `away` (daysAway ≥ 2), `night_was_clear`, `morning`/`evening`.
- [ ] Step 1: failing tests from the two fixtures and hand-built states: `fog forecast → fog tag only` (exactly one weather tag), `no tarnish tag without tarnishing fog`, `yields formatted in the locale`, `away tag after 2 days`. Step 2–4. Step 5: commit `feat(app): mektup bağlamı`.

### Task 5: Selin's Dawn letter content (TR + EN) + linter + fuzz

**Files:** Create `content/letters/selin/dawn.tr.json`, `content/letters/selin/dawn.en.json`, `content/letters/README.md` (voice sheet: precise, dry humour, ink purist; her mother was Expedition Zero's cartographer — hinted, never explained in Act 0); Modify `apps/gokdiyar/pubspec.yaml` (assets `content/letters/` copied into `assets/letters/` by a CI step or symlink-free copy script `tool/copy_content.py`); Test `apps/gokdiyar/test/letters_lint_test.dart`, `apps/gokdiyar/test/letters_fuzz_test.dart`

- Content shape per language: ≥ 150 options in total — salutes (8+), weather openings per tag (fog/rain/clear_night/clear: 10+ each), mirror lines (the real city's sky ↔ the planet, 10+), route/day lines (15+), crew asides (Amara, Mateo, Lin: 15+), harvest P.S. per material + none (12+), tarnish/flask lines (6+), first-week lines (6+), away lines (6+), sign-offs (6+). Every option has an `id`.
- Linter (test): valid JSON schema; every `#rule#` and `{var}` resolvable against `dawnContext` keys; ids unique; no banned words (shared list + "yüz", "face" as crew description); TR options contain only Turkish letters for inserted slots via filters; no English words in TR files (small denylist).
- Fuzz (test): for each language × 6 tag profiles × 3,000 seeds: no `#`, `{`, `}` left; 90–180 words; weather words consistent with the profile; repetition: over 60 consecutive simulated days with memory, no body fragment repeats.
- [ ] Step 1: write linter + fuzz tests against an empty grammar (RED). Step 2: author content until GREEN. Step 3: generate `docs/letters/ornekler.html` — 50 Turkish + 10 English sample letters across profiles (script `tool/sample_letters.dart` run in CI as a test that writes the file? no: a Dart CLI via `dart run` in CI uploads it as an artifact) → publish as an Artifact for the founder (G1 reading check). Step 4: commit `feat(content): Selin'in Şafak mektupları (TR/EN), denetim ve rastgele deneme`.

### Task 6: Campfire v1 (evening recap) + Lin's notes

**Files:** Create `content/letters/lin/campfire.tr.json`, `content/letters/lin/campfire.en.json`, `apps/gokdiyar/lib/story/campfire.dart`; Test `apps/gokdiyar/test/campfire_test.dart`

**Interfaces:** `class CampfireRecap { final List<String> sky; final String crewLine; final String cookNote; final List<String> trades; final String tomorrow; }`; `CampfireRecap buildCampfire(SyncState s, Grammar lin, Grammar selin, LetterContext ctx, Memory mem, Rng rng)`.
- Sections (spec §3.6 v1): today's sky (windows of the last 24 h in words), materials gathered today, Selin's two evening lines, patron payments today (none yet → omitted), tomorrow (first forecast type), Lin's note (40+ notes per language, recipe or memory lines). Choice card: deferred (needs crew memory; ruling).
- [ ] Step 1: failing tests (`recap uses today's harvest`, `no trades section when none`, `away after 5 days → one recap with the away line`). Step 2–4. Step 5: commit `feat(app,content): Kamp Ateşi v1`.

### Task 7: Letters in the app — reader, archive, badges

**Files:** Create `apps/gokdiyar/lib/screens/letters.dart`, `apps/gokdiyar/lib/story/archive.dart`; Modify `lib/screens/camp.dart` (a "Selin'den mektup" card with unread badge after 08:00; "Kamp Ateşi" card after 20:30), ARB; Test `apps/gokdiyar/test/letters_screen_test.dart`

**Interfaces:** `class LetterArchive { LetterArchive(SharedPreferences); Future<String> dawnFor(DateTime localDate, Future<String> Function() render); List<ArchivedLetter> all(); }` (renders once per local day, stores text; oldest kept ≥ 365 days); reader uses Caveat for Selin's handwriting, Manrope for headers.
- [ ] Step 1: failing tests (`letter for today renders once and is stable across restarts`, `before 08:00 shows yesterday's letter`, `archive lists newest first`, `unread badge clears on open`). Step 2–4. Step 5: commit `feat(app): mektup okuyucu ve arşiv`.

### Task 8: Review, phone check, merge

- [ ] Independent review (story engine correctness + content/i18n lens). Fix Critical/Important with RED→GREEN.
- [ ] TESTER APK on the phone: Dawn letter readable, Kamp Ateşi after 20:30 (or via a debug clock in tester builds), screenshots.
- [ ] Publish the sample-letter page for the founder's G1 reading check; merge `faz1c` → `main`; push.

---

## Review amendments (workflow wf_7d79e0aa-c8f, binding over the task text above)

1. **Compound names (izafet).** `trSuffix(word, case, {compound = false})`: compound names ("Sis Kıyısı", "Kül Fenerböceği", "Cam Bataklığı") take `n` as the buffer for every case (Kıyısı'nı/'na/'nda/'ndan/'nın, Fenerböceği'ni). Context vars carry `TrName(text, compound)`. Golden table adds all 6 cases for Sis Kıyısı, Kül Fenerböceği, Cam Bataklığı, Dubai, and voiceless endings (Mehmet'te, Göktürk'ten). Vowels â/î/û and capitals I/İ count for harmony. Golden table ≥ 100 cases in 1C; the approved plan's 500+ is due with the 4-character crew (Phase 2) — ruling.
2. **City names per language.** The app keeps a per-language display table keyed by city id (TR: İstanbul, Ankara, …, Bergen, Dubai, Londra, Singapur; EN: Istanbul, Ankara, Izmir, …, London, Singapore). Golden cases use the TR exonyms.
3. **Typed variables.** Case filters are allowed only on `TrName` variables; the linter rejects `|acc` etc. on numbers, yields or weather words. Weather words are written inflected by hand, gated by tags. Authors' rules go in `content/letters/README.md` (no plural after numerals, never suffix a number).
4. **Weather tags.** All seven server types plus `unknown` (empty forecast) map to tags: `fog rain clear_night heat frost wind none unknown` (exactly one per letter, from the first forecast hours). Content has openings for every tag; fuzz profiles cover every tag.
5. **Repetition (scope rule).** 1C content volume follows the approved plan §5.1 (~150 fragments per language for Selin). The fuzz asserts per profile: a fragment never repeats while a fresh option exists in its slot, the engine falls back to the least-recently-used option, and no repeat happens within `N` days where `N` = options in that slot for the profile. Reaching the 60-day window (spec §3.7, ~600 per character) is Phase 2 content work — recorded in the ledger.
6. **Banned words.** Move the list to `lib/story/banned.dart` as word-boundary/stem regexes shared by letters and notifications; the digit ban stays notification-only; face descriptions are caught by targeted patterns (yüzü, yüzünde, gözleri, "her face", "his face"); positive controls ("Hava serin.", "Bu yüzden", "closer to the ridge") must pass.
7. **Time zones.** Day keys, seeds, memory and archive use the camp-local day from the server (`draw.day`); the 08:00 / 20:30 display gates use device time (like the notifications). `dayOnPlanet` is in the camp city's zone.
8. **Determinism.** `Memory.fresh` treats `lastUsed == today` as fresh (re-rendering the same day is idempotent); memory is saved in the same write as the archive entry; the Campfire recap is archived per day too. `daysAway` = days between the last archived letter's day and today, passed to both contexts.
9. **Assets in CI.** `tool/copy_content.py` copies `content/letters/` into `apps/gokdiyar/assets/letters/` before `flutter pub get` in every app.yml job; `content/letters/**` is added to app.yml path filters; the copy is git-ignored.
10. **Sample page.** Generated by a flutter test (`test/tool/sample_letters_test.dart`, writes `build/ornekler.html` when `SAMPLES=1`), uploaded as a CI artifact, then published as an Artifact for the founder. The founder's reading verdict is collected before the 1C merge counts toward G1 (merge itself is not blocked; G1 is).
