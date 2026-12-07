> Kaynak: tasarım workflow'u wf_a0acc293-ed5 (7 Aralık 2026). Ham tasarım belgesi; bağlayıcı olan onaylı plandır (00-onayli-plan.md) ve jüri kararıdır (01-juri-karari.md).

# Gokdiyar: Game Systems Design (Economy and Story)

*Read-only design deliverable, 2026-12-07. Facts that decide an outcome were checked on the web and are marked [V], with sources at the end. Facts I could not check are marked [U]. Figures given in the brief (the Claude prices) are marked [Brief].*

---

## 0. Design thesis and the five rules every system obeys

**Thesis.** The game's world explains its economy, and its economy is its story. The planet's ancient vanished civilization (the Hushed) fell because they hoarded the sky. Every economic rule in the game is a piece of lore: materials tarnish, value has to flow between climates, and markets show up only as weather. The central mysteries are uncovered by the same cross-climate cooperation that the economy rewards. Players therefore never feel "the story part" and "the economy part" as two separate apps.

**Five non-negotiable rules.** These are the guardrails for every feature below.

1. **Nothing in the economy is sold for real money.** No currencies, materials, gear, outposts, naming rights, speed-ups or random items are for sale. Real money buys only cosmetics, collection features, extra story and later premium AI. This one rule removes most gambling and virtual-currency exposure in all five jurisdictions.
2. **Nothing of value is decided by chance at purchase time.** Harvest yields follow real weather deterministically. Tile contents are fixed when a tile is generated. No paid randomness exists.
3. **Zero marginal cost per free user.** Text and art are assembled on the device from content packs authored at build time plus a small daily state file the server signs. The server does only economic arithmetic, in batches.
4. **Server-authoritative value.** The client is a renderer. The server computes every yield, price and balance and records it in a double-entry ledger.
5. **No pressure mechanics.** No streak loss, no expiring letters, no countdown offers, no pay-to-skip. Absence costs at most a small bonus, never your stock.

### 0.1 How the free-tier budget shapes game design

The game systems are shaped to fit free quotas. These choices are also good design.

| Free-tier fact | Limit | Game-design consequence |
|---|---|---|
| Workers Free: 100,000 requests/day, 10 ms CPU per invocation [V] | ~6,000 DAU if each user makes ≤15 requests/day | Client pulls one signed **Daily Bundle** per session and submits actions in batches. No real-time order book. |
| Same | CPU is tight | The Exchange clears as an **hourly batch auction (the "Exchange Bell")**. One computation serves all orders. It also removes bot sniping and high-frequency trading. |
| Workers AI free: 10,000 Neurons/day; FLUX.1 schnell is about 9.6 Neurons/step [V] | ~1,000 image steps/day | FLUX runs only at **build time** in daily CI batches to make texture and part libraries. It never runs per user. |
| D1 free: 500 MB per database, 10 databases, daily row limits enforced since 2026-09-01 [V] | Storage-light world | A tile is stored as a ~200-byte record (seed, biome, species IDs, discoverer, name IDs). Art and text are regenerated from the seed on the device. |
| Durable Objects on Free: SQLite-backed only, 5 GB total, 1 GB per object [V]; daily request quota [U, believed ~100k/day] | One object per market, region or company | Serializable markets and ledgers per shard. |
| Play Integrity: 10,000 requests/day by default [V] | Integrity checks are costly | Check at login and before high-value actions (trade, relocation, naming). Cache the verdict for 6 hours. Request a quota increase once the app is published (requires a linked project) [V]. |
| MET Norway: commercial use allowed under CC BY 4.0; attribution, an identifying User-Agent and a "derived product" notice are required; heavy traffic must be agreed with MET [V] | Requests scale with the number of cities, not users | Weather is fetched per city cell per hour, cached server-side and respecting the `Expires` header. Open-Meteo's free tier is **non-commercial only**, so it is excluded [V]. |

Consequence: the game has three heartbeats. **Hourly** (Exchange Bell, weather refresh), **thrice daily** (letters) and **daily** (Almanac, recap, market-nature update). The quota and the fiction lead to the same design.

---

## 1. Daily rhythm

### 1.1 The day, in local time

| Time | Beat | Delivered how | Content |
|---|---|---|---|
| 07:30 | **Dawn Letter** (cartographer or scout) | Push (default ON, one of two) | Today's route, the sky forecast for your camp from the real MET forecast, which sky windows are likely today, a story hook |
| any time | **Sky Windows** | In-app; optional push only for rare windows, max 3/week | Real weather opens a window. Your crew fills **Sky Jars** automatically. |
| hourly at :00 | **Exchange Bell** | In-app badge only | Batch auction clears; your fills appear |
| 12:30 | **Field Letter** (botanist) | In-app (no push) | A watercolor naturalist plate of a species found today, field notes, patron interest |
| 18:30 | **Camp Letter** (cook) | In-app (no push) | Camp sketch, crew mood, relationship scenes, a choice card |
| 20:30 | **Campfire** (evening recap) | Push (default ON, two of two) | The day in one screen (see 3.6) |
| rolling | **Patron Offers** | In-app | 3 personal contracts per day plus company and world contracts |

Letters never expire. A player who is away for four days comes back to a bundle: "While you were away," with the crew writing fewer, longer letters. Absence is shown as story, not as loss.

### 1.2 Sky windows and Sky Jars (curiosity without punishment)

- A **window** is any run of at least 60 minutes of a weather type at the player's camp city, from the server's hourly MET data.
- Jars fill automatically and hold **24 hours** of harvest. Opening the app twice a day loses nothing.
- **Witness bonus.** Opening the app *during* a live window gives +20% on that window and a short live scene (fog creatures drifting through camp, star creatures on a clear night). The reason to open is curiosity and beauty, not fear.
- The **Dawn Letter** forecasts the day's likely windows, so people plan instead of polling.

### 1.3 Notification policy (written into code as hard limits)

- At most **2 default pushes/day** (Dawn Letter, Campfire). Every category can be switched off on its own.
- Rare-window alerts ("Fog is rolling into camp, and the fog moths are out") are opt-in, capped at 3/week, and sent only when the window has a unique creature.
- Quiet hours 22:00–08:00 local by default. These can be changed but never overridden by the game.
- Never sent: "you'll lose…", streak reminders, "your friend needs you", sale countdowns, re-engagement guilt.
- The Android 13+ notification permission is requested in context on day 2, after the player has seen what a Dawn Letter is.
- A "Digest mode" option sends one push per day at a chosen time.

### 1.4 Session shapes

**2 minutes (the commute).** Open the Dawn Letter (40 s, voiced in the cartographer's style), tap Jars to collect (5 s), accept or decline one patron offer (20 s), glance at the Almanac strip ("Gold River rising, Electric Sea calm"). Done. Every day must be satisfying at this length.

**10 minutes (lunch).** Read the Field Letter and its plate, propose a name for a new species, craft one component, post 2–3 orders for the next Exchange Bell, pick tomorrow's route on the hex map (expeditions run 4–12 real hours while you're away), send one sky gift to a pen-pal in another climate.

**45 minutes (evening or weekend).** Plan a multi-climate expedition and source missing materials across the Exchange. Negotiate a company contract. Contribute to a world storm event. Work on the community Glyph puzzle (Hushed glyph fragments that can only be completed by pooling finds from 4 climates). Browse the Atlas. Manage an outpost or caravan route (v1.1). Answer the Camp Letter's choice card, which steers the next arc beat.

---

## 2. Economy

### 2.1 The six sky materials and their weather rules

Materials are triggered by **absolute weather type**, so snow is snow: this creates real geographic scarcity and real trade. The **amount** is scaled by **local rarity**, so no region is starved or flooded.

| Material | Trigger (from MET hourly data) | Lore | Physical trait (a sink) |
|---|---|---|---|
| **Fog Silver** | Fog symbol, or relative humidity ≥95% with low cloud | Silvery crystals that condense from fog onto the Sky Lattice | **Tarnishes** 2%/day after 7 days unless stored in a Fog Flask |
| **Rain Glass** | Precipitation ≥0.5 mm/h, liquid | Silica-laden rain fuses into glass beads | **Fragile**: fixed 3% loss in caravan transport, reducible with packing |
| **Sun Amber** | Temperature ≥ the city's 85th percentile for the month **and** ≥24°C | Resin the heat-trees weep | Stable |
| **Frost Quartz** | Snow, sleet, hail, or temperature ≤ −2°C | Cold crystallizes the Lattice | Stable. **Hail** in a tropical storm also yields it: a rare tropical source |
| **Wind Thread** | Gusts ≥ the city's 85th percentile and ≥10 m/s | Spun fibres from airborne spores | Frays 1%/day when stored over 14 days |
| **Star Salt** | Cloud cover ≤20% between local astronomical dusk and dawn | Salt that precipitates under open stars | Stable; the most "patient" material |

### 2.2 Climate balancing formula (no starved or flooded regions)

For each city cell *c*, material *m* and calendar month:

- `F_local(c,m)` = hours of the trigger in the trailing 90 days, smoothed. This is self-calibrating from our own cached MET pulls. Before 90 days of data exist, it is bootstrapped from a Köppen-class prior table authored at build time.
- `F_ref(m)` = the global median of `F_local` across active cities.
- **Yield per window-hour** = `B_m × clamp((F_ref / F_local)^0.6, 0.5, 4.0)`

With α = 0.6, monthly output grows with frequency^0.4. A city with 10× more rain hours gets about **2.5×** more Rain Glass, not 10×. A rare rain in Riyadh pays up to 4× per hour, making it an event.

**Three more stabilizers:**
1. **Steady Draw.** Every player gets 4 units/day of their city's top two signature materials, plus 1 unit/day of a weekly rotating "trade-wind" material. No one is ever at zero during a two-month drought.
2. **City value budget.** Every month the server computes each city's expected output in **Sky Value Units** (SVU, an internal accounting unit that players never see). It rescales `B_m` per city so that **expected monthly SVU lies within 85–115% of target** (the starting target is 3,000 SVU/month for an engaged player).
3. **House floor and ceiling.** The House (an NPC) always buys at 0.4× and sells at 2.5× the season reference price. A player in Singapore can always get Frost Quartz, only expensively. The ceiling also caps the value that real-money traders (RMT) can extract.

**Illustrative monthly signature (December; numbers are design targets, not measurements):**

| City | Fog | Rain | Sun | Frost | Wind | Star |
|---|---|---|---|---|---|---|
| Istanbul | mid | high | none | low | high | low |
| Riyadh | rare | rare (4× yield) | high | none | mid | very high |
| Bergen | mid | very high | none | mid | high | rare |
| Singapore | rare | very high | high | hail only | low | low |
| São Paulo (southern summer) | low | high | high | none | low | mid |

**Hemisphere seasons create an economic cycle.** Northern players flood Frost Quartz in January and starve it in July; the south mirrors this. Seasonal price cycles appear naturally. Frost Quartz is stable, so storing it across seasons is a legitimate warehouse game, kept in check by warehouse rent.

### 2.3 Crafting chains (example recipes)

**Tier 1, components (craft time 10–60 minutes):**

| Component | Recipe | Use |
|---|---|---|
| Fog Flask | 3 Fog Silver + 1 Rain Glass | Stops tarnish for 30 days (holds 20 Fog Silver) |
| Glass Lens | 4 Rain Glass + 1 Sun Amber | Optics |
| Amber Resin | 3 Sun Amber | Sealant |
| Frost Weave | 2 Frost Quartz + 2 Wind Thread | Insulation |
| Star Ink | 2 Star Salt + 1 Fog Silver | Cartography, night work |
| Wind Rope | 4 Wind Thread | Climbing, storm walls |
| Packing Straw | 2 Wind Thread + 1 Sun Amber | Cuts caravan breakage from 3% to 1% |

**Tier 2, expedition gear (has durability: 10 expeditions, repaired with 30% of its inputs):**

| Gear | Recipe | Climates needed | Unlocks |
|---|---|---|---|
| Storm Cloak | 2 Frost Weave + 1 Amber Resin + 2 Wind Rope | cold, wind, heat | Ridge and storm tiles |
| Star Lantern | 1 Glass Lens + 2 Star Ink + 1 Amber Resin | rain, heat, clear night, fog | Night caves and star-creature tiles |
| Marsh Boots | 2 Amber Resin + 1 Frost Weave + 2 Rain Glass | heat, cold, wind, rain | Glass Marshes |
| Theodolite | 2 Glass Lens + 1 Star Ink + 1 Wind Rope + **40 S£ Society licence** | 5 climates plus a patron currency | Long-range survey (reveals 7 tiles) |
| Herbarium Press | 1 Glass Lens + 2 Frost Weave + **35 A€** | rain, cold, wind | Botanical plates are worth +30% to the Euro Academy |

**Tier 3, expedition kits (consumed per major expedition):**
- *High Fog Expedition Kit* = Storm Cloak (used, −1 durability) + Star Lantern (used) + Theodolite (used) + 4 Cook's Rations + 1 Caravan Permit (25 F$).
- *Cook's Ration* = 1 planet-native forage (from expeditions) + 1 Sun Amber + 1 Rain Glass. The cook's recipe book unlocks better rations through story.

A single Tier 3 kit needs, all told, materials from **all six weather types and at least two currencies**. A solo player in one city cannot be self-sufficient. This is the daily trade engine.

### 2.4 Currencies and patrons

Five in-game currencies, deliberately named so they are never confused with real money:

| Currency | Symbol | Issuer (patron) | Unit scale | Patron's specialty premium |
|---|---|---|---|---|
| Sky Sterling | S£ | Sterling Society | 1 S£ tracks GBP | Maps and route surveys +30% |
| Academy Euro | A€ | Euro Academy | 1 A€ tracks EUR | Botanical plates +30% |
| Fund Dollar | F$ | Dollar Geographic Fund | 1 F$ tracks USD | Logistics and caravan records +30% |
| Frontier Gold | mil | Frontier traders | 1 mil tracks 1/1000 troy oz of gold | Mineral and outpost surveys +30% |
| Cartographers' Sats | sat | Free Cartographers | 1 sat tracks 1e-8 BTC | Night-sky and sea records +30% |

Every currency screen carries the note "in-game unit, no cash value". The BTC ticker and real currency codes are never used for balances.

**Example Season 1 patron price list for a common Species Survey** (illustrative rates: GBP 1.30, EUR 1.15 USD, gold $4,000/oz, BTC $100,000 [U, illustrative only]):

| Sterling | Academy | Fund | Frontier | Free Cartographers |
|---|---|---|---|---|
| 12 S£ (≈15.6) | 14 A€ (≈16.1) | 15 F$ | 4 mil (≈16) | 15,000 sat (≈15) |

Each survey can be sold **once, to one patron**. The interesting decision is to whom: specialty premiums, this week's bounties, the cross-rate, which patron's shop you need to buy from, and your **patron reputation**, which also changes which story dispatches you receive.

**Each patron's shop sells items unique to it, priced in its own currency and fixed for the whole season:**
- Sterling Society: Theodolite licence 40 S£, Society rank dues, chart paper.
- Euro Academy: Herbarium Press licence 35 A€, glassware, lab upgrades.
- Dollar Fund: Caravan Permit 25 F$/trip, pack trundlers, warehouse slots.
- Frontier traders: outpost claim 60 mil, picks, outpost upkeep.
- Free Cartographers: secret route charts 20,000 sat, star-name rights for constellations you chart (cosmetic), sea charts.

**Patron demand curve (faucets scale with players, not with bot effort):**
`price_t = base × clamp((target_supply_7d / actual_supply_7d)^0.5, 0.6, 1.5)`
`target_supply` is proportional to weekly active players. When everyone sells fog species to the Academy, the Academy pays less and the Fund's bounty looks better.

### 2.5 The Sky Exchange and the peg

**Structure.**
- **Six material markets.** Each is one liquidity pool, quoted internally in Fund Dollars and **displayed in all five currencies** at the current fixing.
- Orders can be placed in any currency; they are converted at the fixing plus a 1% conversion fee.
- **Exchange Bell: an hourly uniform-price batch auction.** All orders submitted during the hour clear at one price that maximizes volume. Matching is **anonymous**, so players cannot direct a trade to a specific buyer.
- **Offer Board.** A fixed-price "sell-now" board for impatient sellers, filled at the next Bell.
- **Price band:** ±25% of the 7-day volume-weighted average price. Orders outside the band are rejected.
- **Fee:** 1.5%, **burned** (a sink). At most 20 open orders per account.

**Currency conversion (the only foreign-exchange route).** The House converts at the **daily fixing ± 1.5% spread**, with a per-account cap of 300 F$-equivalent per day. There is **no player-to-player currency market**, so no FX speculation venue exists.

**How the peg tracks reality without enabling arbitrage of real markets:**
- **Fixing** = the 30-day moving average of the real reference (ECB/Frankfurter for EUR/GBP/USD; the gold proxy and BTC daily closes from public sources [U on ToS]), lagged by one day.
- **Daily change capped at ±1% (FX, gold) and ±2% (sats).**
- **Why arbitrage is pointless:**
  1. No value ever leaves the game, so there is nothing real to win.
  2. Because the fixing is a lagged 30-day average with a daily cap, the most anyone can predict is a 1–2% drift, which the 1.5% spread plus the daily cap mostly cancels.
  3. Purchasing power comes mainly from **season-fixed patron price lists and player-driven material prices**, not from holding a currency.
  4. There are no instruments at all: no futures, shorting, leverage, interest or staking.
- **What players do feel** is the slow drift ("the Free Cartographers' sats buy 18% more Sterling gear than last month"). That is a *weather* of purchasing power across patrons. It supplies the sense of a multi-currency world, and it deliberately rewards *planning purchases*, not *trading*.
- **Turkish lira sensitivity.** TRY is **not** one of the in-game currencies and is never mapped to nature. A constantly "falling" lira shown as a drought would read as a joke about real hardship. Store prices in Turkey are in TRY through Google Play, and nothing else touches it.

### 2.6 Markets as nature (supply effects, not speculation)

| Planet feature | Real input (lagged, smoothed) | Effect when high | Effect when low | Cap |
|---|---|---|---|---|
| **Gold River** (stage 1–5) | 20-day % change in gold | Flood: **Gold Silt** deposits on riverbank tiles (a reagent for frontier gear and outpost upgrades); fords close, caravans take +1 day | Low water exposes **riverbed relics**: Hushed artifacts, which are *story items* | ≤5% of global material inflow |
| **Electric Sea** (storm 0–5) | BTC 7-day realized volatility percentile (**magnitude, not direction**) | Storm: sea routes close; after it passes, **Volt Pearls** wash ashore; a world co-op event triggers at level 5 | Calm: cheap sea caravans; bioluminescent **Calm Bloom** species appear | ≤5% |
| **Silver Fens** (v1.1) | 30-day silver trend | Mist level: bonus Fog Silver in the Fens region only | Dry fens reveal fen-bottom fossils (story) | ≤3% |
| **Trade Winds** (v1.1) | EUR/USD and GBP/USD daily moves | Caravan time between the Academy and Fund ports changes by ±10% | (symmetric) | time only |

**Anti-speculation design:**
- **Symmetric.** Both directions give something (floods yield silt, low water yields relics), so there is no "good" price direction to hope for.
- **Lagged and published 24 hours ahead** in the **Sky Almanac**. Everyone has the same information, so knowledge of real markets gives no edge.
- **Driven by volatility for BTC.** Calm and storm each have their own rewards.
- **Small.** All market-nature materials together are at most 10–13% of inflow. They flavour the economy but don't drive it.
- **No player instrument references a real price.** You cannot bet on a storm, pre-buy silt or hold "river shares".
- The language never says "gold is up". It says "the river is high". Real prices are not shown in the game, only the planet's state. This also keeps the game clear of redistributing licensed market data [U on each source's ToS].

### 2.7 Outposts and caravans (v1.1)

- **Outposts.** Claimed on discovered tiles for 60 mil. They produce one **planet-native material** per day (Ember Moss, Bone Coral, Lattice Dust; needed for Tier 3) and act as caravan waypoints and local markets. Weekly upkeep is 8 mil plus 5 Wind Rope-equivalent. After 28 days unpaid, with three in-game notices, the claim lapses back to wilderness; stored items move to the owner's main camp.
- **Caravans.** Physically move goods between outposts and company warehouses. They take 1–3 real days depending on route, Trade Winds, Gold River fords and Electric Sea storms. Breakage is a fixed, deterministic percentage, never random. Caravans are publicly visible on the map: watching caravans is a pleasure in itself and makes RMT transfers conspicuous.
- **Tolls.** A company that owns a waypoint outpost may charge a toll of up to 2%, half of which is burned.

### 2.8 Guilds and trading companies (v1.1)

- **Company charter.** At least 3 founders from at least 2 different climate zones; up to 30 members. A one-time charter fee of 50 S£ + 50 A€ + 50 F$ (a multi-currency sink).
- **Company ledger.** A shared warehouse, a double-entry company account, member contribution records and role permissions (quartermaster, caravan master).
- **Company contracts.** World patrons post bulk contracts. Example: *"Euro Academy: 400 Frost Weave + 200 Glass Lens in 10 days → 3,000 A€ + a company plate in the Atlas."* Only companies spanning climates can fill them efficiently.
- **No tradable shares, dividends or IPOs.** Those become speculation and securities-like. Rewards are split by recorded contribution.

### 2.9 Sources and sinks (anti-inflation)

**Sources (faucets):** sky windows; Steady Draw; expedition forage; patron payments for data (the main currency faucet, demand-curved); contract rewards; world-event rewards; small crew gifts in letters (cosmetic or story items, rarely materials).

**Sinks:** crafting consumption; gear durability and repair; Exchange fees (1.5%, burned); House FX spread (1.5%); Fog Silver tarnish; Wind Thread fraying; Rain Glass breakage; caravan permits and tolls; outpost upkeep; warehouse rent beyond base storage; patron licences; company charters; an Atlas filing fee for a naming proposal (2 S£, refunded if rejected); **prestige sinks** (commissioning a public monument or field station in the Atlas with a moderated name plaque, which is pure conspicuous consumption); season-end **Society Gala** donations to community projects (story gates).

**Control targets (all levers are database config, tunable without an app update):**
- Season sinks ≥ 90% of faucets.
- **Sky Price Index** (a basket of the six materials) drifts within ±5% per season.
- Money supply per weekly active player grows ≤ 3% per month.
- Wealth Gini monitored, with a soft alert above 0.65.
- Levers: patron base prices, the demand-curve exponent, fees, House floor and ceiling, recipe costs, tarnish rates.

**Seasonal partial reset.** Season contracts, bounties and leaderboards reset each season. Permanent things persist: Atlas names, ranks, cosmetics, crew memory, outposts. Currencies carry over, but each new season's patron catalog introduces new must-have sinks.

### 2.10 Anti-bot, anti-multi-account, anti-RMT: economic design first, detection second

Make abuse unprofitable before trying to catch it.

| Threat | Economic design | Detection and enforcement |
|---|---|---|
| **Bots farming** | Value comes from *real weather time*, not clicks: a bot cannot make it rain. Patron demand curves mean extra volume lowers the price. Daily patron sale cap of 15 surveys per account. Diminishing returns after the daily expedition quota. | Rate limits; behaviour timing analysis; Play Integrity at login and before trades |
| **Multi-accounting** (one person, many cities) | 7-day **probation** for new accounts: can harvest and craft, cannot trade or gift. Gear is **bound on equip**. Naming credit is non-transferable. Value per account is capped by real weather, so 10 accounts means 10× the tapping for a modest gain. | Device and install fingerprint from Play Integrity; accounts sharing a device are linked and their trades restricted; weekly counterparty-graph Sybil analysis |
| **Location/weather spoofing** | Weather is fetched **server-side**, so it cannot be spoofed. Camp city is chosen manually; **relocation once per 30 days with 72 h "packing"** (no harvest); rarity normalization makes every city worth about the same per month, so spoofing changes the mix, not the amount. **Field Trip** mode for real travellers: 2/month, 50% yield, coarse location + IP country consistency. | IP-country soft check; flag frequent relocators |
| **Real-money trading** | **Anonymous batch matching** (cannot target a buyer). No direct currency gifts. Price bands ±25%. House ceiling 2.5× caps what RMT buyers would pay for anyway. Prestige (names, ranks, Atlas credit) is non-transferable, which is what RMT buyers usually want. Directed trades only between friends of ≥14 days, ≤200 F$-eq/week, within band. Caravans visible. | Flags: band-edge fills in thin hours, one-way value flows, a new account receiving goods from many sources; ToS ban on RMT; reversal through the ledger (compensating entries, never deletion) |
| **Exploits** | Every value change is a double-entry ledger transaction with an idempotency key; one Durable Object per market serializes it | Nightly invariant check: the sum of all accounts plus House accounts equals cumulative faucets minus sinks. Mismatch triggers an auto-freeze of the affected market. |

---

## 3. Story

### 3.1 World bible core

**The planet.** Gokdiyar (from Turkish *gök*, "sky", and *diyar*, "land"). A world with a slow, dense atmosphere threaded with the **Sky Lattice**: floating mineral spores that crystallize weather into matter. This is the in-world explanation for sky materials. There are no sapient natives today. The tone is wonder, naturalism and melancholy curiosity, not conquest.

**Explorers' Code (the in-world ethic):** *"We map; we do not take. What the sky gives, it gives again."* This deliberately avoids colonial framing. Outposts are "camps", claims are "stewardship" and expire, and harvest is renewable.

**The Hushed.** A vanished civilization that built **Lantern Spires** and wrote **Weather Glyphs**: they spoke in weather. Their ruins are found by players and pieced together collectively.

**Expedition Zero.** The first Earth crew, 12 years ago, vanished. Their letters are found in cairns and ruins: an authored, collectible story layer.

**The Mirror.** The Lattice resonates with distant skies: each crew's region takes on the weather of its patron-explorer's real sky (the player's city). The Hushed "tuned" two great features to listen to other worlds: the **Gold River** listens to what people *keep* (treasure), and the **Electric Sea** to what people *fear and wager* (volatility). Lore therefore says outright that markets are weather to be observed, not bet on. The game's no-gambling ethic is part of its mythology.

### 3.2 Central mysteries and their multi-season resolution

| Season | Title | Central question | What is revealed | Economic tie-in |
|---|---|---|---|---|
| S1 | **The Fog Letters** | Who builds the cairns? Did Expedition Zero survive? | The cairns are Expedition Zero's; their last letter: "The sky here is not weather. It is listening." | Fog Silver, Fog Beacon community build |
| S2 | **The Listening Sky** | Why does the planet mirror our skies? | Glyphs reveal that the Spires were built to *learn from other worlds* | Glyph fragments need 4 climates to assemble |
| S3 | **The Drowned Ledger** | Where did the Hushed go? | Gold River relics are Hushed ledgers: they **hoarded the sky** until the Lattice starved; their civilization collapsed | Lore justifies tarnish and anti-hoarding sinks; a community "flow" project |
| S4 | **The Long Shadow** | What wakes the Spires? | Tied to the **real total solar eclipse of 2 August 2027** (path: southern Spain, North Africa, Egypt, Saudi Arabia; up to 6 min 23 s of totality [V]). Spires light; Expedition Zero is found. | Worldwide co-op eclipse event |
| S5+ | **The Mirror Turns** | Does the mirror go both ways? | The planet learns from the *community's* choices: cooperation calms the in-game sea (never claimed to affect real markets) | Community behaviour shapes future seasons' nature |

The final truth is never fully stated. Community theories are part of the pleasure, and an official "Theories" board (structured, moderated) is planned for v1.5.

### 3.3 Season structure: gates with fallback dates

- **10-week seasons, 5 acts.** Each act opens when the community reaches a goal (a **gate**) or on a **fallback date**, whichever comes first. The story never stalls.
- **Both outcomes become canon.** Meeting the gate early gives the "bright" variant; reaching the fallback date gives a "dim" variant (for example, the Fog Beacon is half-lit, and Act V is played in a weaker light with different letters). The community's history is recorded permanently in the **Chronicle**. Consequences are meaningful but never punishing.
- **A week-11 interlude.** Rest and recap week, a printable season Chronicle, crew holiday letters.

**Example: Season 1, "The Fog Letters" (10 weeks):**

| Act | Weeks | Story | Community gate (fallback) |
|---|---|---|---|
| I. Landfall | 1–2 | Crews land on the Mistcoast. First species named. The cartographer finds a strange cairn. | 10,000 species named (day 15) |
| II. The Glass Marshes | 3–4 | Rain fills the canyons. Hushed glyph stones are found, each fragment appearing only under a specific weather. | 30 glyphs assembled from fragments of 4 climates (day 29) |
| III. Expedition Zero | 5–6 | The cairn letters are deciphered. The cartographer realizes her mother was Expedition Zero's mapmaker. | First Expedition Zero letter set completed by 1,000 players (day 43) |
| IV. Storm on the Electric Sea | 7–8 | A storm: either market-driven (level 5) or a scheduled storm if none comes. The co-op wall build. | 2M Wind Rope-equivalent donated in 72 h (fixed date) |
| V. The Fog Beacon | 9–10 | The beacon is built. Its light reveals a Lantern Spire across the sea. The cliffhanger letter. | Beacon: 2M Fog Silver + 500k Star Salt (day 68) |

### 3.4 The crew: characters, arcs, relationships, memory

**MVP roster: 2 authored characters per role (8 total).** The player picks 4. Each player's crew is *their* instance: the same characters, but with an arc that progresses individually. A roster of 4 per role is planned for v1.5.

| Role | Character A | Character B |
|---|---|---|
| Cartographer | **Selin Aydın** (Istanbul). Precise, dry humour, ink purist. Arc: her mother was Expedition Zero's cartographer; obsession turns into peace. | **Rhys Calloway** (Cardiff). Theatrical, a meticulous liar about small things. Arc: owes the Sterling Society a debt and must choose between patron and crew. |
| Botanist | **Dr. Amara Okoye** (Lagos and London). Rhapsodic, loves Latin names. Arc: discovers plants respond to the crew's moods; must choose between sending samples to the Academy and keeping them alive. | **Jun Morikawa** (Sapporo). Quiet, patient, haiku-length notes. Arc: is going blind slowly; learns to "see" by sound and smell. |
| Scout | **Mateo Quispe** (Cusco). Restless, laconic, brave. Arc: an injury in Act III; learns to rely on others. | **Freya Lindqvist** (Tromsø). Joyful risk-taker. Arc: guilt over a lost partner on Earth; the Electric Sea storm is her test. |
| Cook | **Lin Bao** (Penang). Philosopher of the camp, keeps the recipe book as the crew's memory. Arc: knew Expedition Zero; this is his last expedition. | **Hamid Karimi** (Herat and Lyon). Gruff, generous, a former soldier who now feeds people. Arc: reconciling his past through care. |

**Relationships.** A pair matrix of trait tags (for example `rival`, `protective`, `mentor`, `shared-history`). About 12 authored pair-modules cover the key pairs (for example Selin–Lin share history; Selin–Mateo move from friction to respect; Amara–Lin keep a shared garden). Other pairs use the generic grammar, steered by tags. Romance stays crew-to-crew, gentle and optional. Characters never pursue the player romantically: this is an adult audience, but not that kind of game.

**Per-player crew memory** (a few kilobytes per player):
- `trust[member]` from 0 to 5 (grows through choice cards, shared expeditions, honouring requests).
- `bonds[pair]` from −2 to +3.
- `facts`: an append-only list of salient events, for example `{t: day41, kind: named_species, ref: sp_88213, by: player}`, `{kind: injury, who: mateo, day: 33}`, `{kind: choice, id: s1a3_samples, value: keep_alive}`.
- `callbacks_used`: a no-repeat history.
- **Arc beats unlock when `season_act ≥ N` AND `trust ≥ T` AND the trigger facts exist.** The story responds to *you* and also stays synchronized with the world.

### 3.5 World events

| Event | Trigger | Gameplay |
|---|---|---|
| **Electric Sea storm** | BTC volatility percentile ≥ 90 (lagged), or scheduled if none for 5 weeks | 72 h world co-op: build storm walls with Wind Rope and Frost Weave. Volt Pearls afterward for everyone who contributed anything (no ranking requirement). |
| **Gold River flood / low water** | Gold 20-day change, stage 5 or 1 | Silt deposits or relic exposure along the river |
| **Resonance** | ≥30% of active player cities share the same weather type in the same hour (for example, a continental storm) | A rare "resonance creature" appears for all; a lore fragment |
| **Great Migrations** | Scheduled, following real hemisphere seasons | Species migrate across regions; northern and southern players see different phases |
| **Meteor showers** | Real astronomical calendar (Perseids in August, Geminids in mid-December [U on exact peak dates each year]) | Star Salt bonus on clear nights; star creatures |
| **Eclipses** | Real eclipses (2 Aug 2027 total [V]; others from NASA catalogs [U]) | Spire awakenings, season climaxes |

No religious or national holidays drive game events. Players may opt in to a "local calendar greeting" pack.

### 3.6 Campfire: the evening recap

One screen, assembled from data at zero cost:
1. **Today's sky**: windows opened, materials gathered, a witness-bonus scene thumbnail.
2. **The crew today**: two lines from each member (from the grammar), with a mood icon.
3. **Your trades**: Exchange fills and patron payments.
4. **The world**: progress meters for the community gate; the day's top 3 Atlas names worldwide (moderated); a Chronicle line.
5. **Tomorrow's Almanac**: Gold River stage, Electric Sea forecast, likely sky windows.
6. **The cook's note**: a recipe or memory line.
7. **One choice card** that shapes tomorrow (for example: "Mateo wants to try the ridge before the fog lifts. Let him / Ask him to wait for Selin").

### 3.7 Procedural letters: varied and consistent at zero runtime cost

**Content pipeline (build time, driven by Claude Code):**
1. **World bible.** Markdown in the repository: lore, voice sheets, style rules, the forbidden list.
2. **Canon database.** YAML facts compiled into a canon table of `(id, subject, predicate, object, season_visible, source)`.
3. **Fragments.** Written per character, language, weather, biome, mood and beat type. Claude Code authors them; an automatic linter checks length, banned words, that canon references resolve, voice tags and Turkish suffix slots; the founder spot-checks Turkish. MVP target: **~600 fragments per character per language** (8 characters × 2 languages ≈ 9,600 fragments).
4. **Grammars.** Tracery-style JSON with conditions, compiled into versioned content packs on R2 or Pages, downloaded once, delta-updated.
5. **The device** renders letters from `seed = hash(player_id, local_date, slot)`, the signed Daily Bundle (weather, yields, market-nature state, new species IDs, memory deltas) and the content pack. The server CPU used is zero.

**Consistency rules (in code):**
- A fragment references only canon facts with `season_visible ≤ player_known_level`, which prevents spoilers.
- State coherence: an injured character cannot climb; an extinct or migrated creature is not seen; the weather in the letter equals the server weather.
- No-repeat window: a fragment is not reused for 60 days per player. Openings and closings, 30 days.
- At most one callback and at most one arc beat per letter.
- Length: 90–180 words in the Dawn and Field letters, up to 250 in the Camp letter.

**Variety math.** 3 letters/day × 60 days × ~5 fragments = 900 uses per 60 days across 4 characters, about 225 per character. With weather skew (fog-heavy cities draw fog fragments), about 2.5× headroom is needed: **~600 per character** is enough for the MVP. Expand by about 200 per season.

**Turkish morphology (critical).** Player-given names inserted into Turkish text need suffixes chosen by vowel harmony and the final consonant (accusative `-(y)ı/i/u/ü`, dative `-(y)a/e`, locative `-da/de/ta/te`, genitive `-(n)ın…`), plus an apostrophe for proper nouns. Implement `tr_suffix(name, case)` in code. Grammars use slots like `{species.name|acc}`. Names are restricted to Latin script plus Turkish letters at the MVP so that the rules always apply.

#### Sample grammar (Dawn Letter, cartographer, fog)

```json
{
  "letter.dawn.cartographer": [
    "#header#\n\n#salute#\n\n#weather_open# #mirror_line#\n\n#route_line# #crew_aside#\n\n#[if:market_note]market_line# #[if:arc_ready]arc_beat#\n\n#signoff#\n\n#ps_yield#"
  ],
  "header": ["Day {day}, {region.name}, camp at {camp.place.name}"],
  "salute": ["Captain,", "Captain, good morning,", "Captain. Early, I know."],
  "weather_open[fog]": [
    "The fog came down off the ridge before dawn and swallowed half the ink on my map.",
    "Fog again. The compass needle sulks in it, and so do I.",
    "We woke inside a cloud; Lin says it tastes of iron."
  ],
  "mirror_line[fog]": [
    "Your sky did this, they tell me. Somewhere over {player.city} it is grey and wet. Here it means {place.fogbiome.name} is breathing again."
  ],
  "route_line": [
    "We'll make for {route.next.name} today, {route.km} km by my reckoning, unless {crew.scout.first} finds another shortcut that costs us a boot."
  ],
  "crew_aside[callback:named_species, member:botanist]": [
    "{crew.botanist.first} wants to go back for your {callback.species.name}, which you named on {callback.weekday}. She has drawn it {n:3-5} times and says the last one is finally honest."
  ],
  "market_line[gold_river:rising]": [
    "The river is up a hand's width since yesterday. The frontier traders swear it's the gold in it. I only measure it."
  ],
  "arc_beat[selin.s1.a1.cairn]": [
    "One more thing. In the lee of {route.next.name} I found a cairn built the way my mother built them: three flat stones and a pointer. I am not going to make anything of it yet."
  ],
  "signoff": ["Selin"],
  "ps_yield[fog]": ["P.S. Fog Silver in the jars this morning: {yield.fog} measures. Keep a flask for it; it tarnishes."]
}
```

#### Rendered output (player in Istanbul, foggy morning, day 41, trust 3, Gold River stage 4)

> **Day 41, Mistcoast, camp at the Heron Steps**
>
> Captain, good morning,
>
> The fog came down off the ridge before dawn and swallowed half the ink on my map. Your sky did this, they tell me. Somewhere over Istanbul it is grey and wet. Here it means the Glass Marshes are breathing again.
>
> We'll make for the Weeping Shelf today, 6 km by my reckoning, unless Mateo finds another shortcut that costs us a boot. Amara wants to go back for your Ashwick Lanternmoth, which you named on Tuesday. She has drawn it four times and says the last one is finally honest.
>
> The river is up a hand's width since yesterday. The frontier traders swear it's the gold in it. I only measure it. One more thing. In the lee of the Weeping Shelf I found a cairn built the way my mother built them: three flat stones and a pointer. I am not going to make anything of it yet.
>
> Selin
>
> P.S. Fog Silver in the jars this morning: 14 measures. Keep a flask for it; it tarnishes.

**Trace.** `seed=hash(u_7f2…, 2026-12-07, dawn)` selected opening #1 (last used day 0, allowed), the callback was the most salient unused `named_species` fact of the last 7 days, the market line fired because the Gold River stage rose ≥1 day over day, and the arc beat fired because S1 Act I with trust ≥ 2 made `selin.s1.a1.cairn` eligible. The 14 measures come from the server-signed bundle.

**Turkish example.** `"{crew.botanist.first}, {callback.species.name|acc} yeniden çizmek istiyor"` with the name "Kül Fenerböceği" renders as "…Kül Fenerböceği'ni yeniden…". `tr_suffix` picks `-ni` from the last vowel *i* and the final vowel.

### 3.8 Premium AI letters (v1.5, funded by subscriptions)

**How they build on the same canon.**
- The prompt holds a **cached static prefix**: the character voice sheet, the world-bible slice, style rules and a JSON output schema.
- A **dynamic block** holds the player's memory facts, today's Daily Bundle and eligible canon fact IDs.
- The output is JSON: `{paragraphs[], canon_refs[], mood, choice_card}`. A validator rejects any reference to a canon ID that doesn't exist or isn't eligible, plus length violations and banned terms. On rejection, the procedural letter is used instead. The player never sees a failure.
- The AI letter **replaces** that day's procedural letter (it does not add to it) and is labelled "Written with AI help". This anticipates transparency expectations such as the EU AI Act Art. 50, applicable from Aug 2026 [U on whether it strictly applies here; label anyway].

**Prompt-injection safety.** Player-given names **never reach the model**. The model sees opaque tokens and structured descriptors (`{{species:88213}}`, "a pale nocturnal moth, named by the player") and names are substituted after generation. The only user free text that reaches the LLM is the premium "Write to camp" message (≤280 characters). It goes through moderation first (a blocklist plus a classifier), sits in a delimited data block marked as untrusted, the model has no tools, the prompt contains no secrets, output is schema-constrained and validated, and each player has a monthly budget cap.

**Cost per subscriber.** Assumptions [U, estimates]: per letter, a 6,000-token cached prefix, 1,200 dynamic input tokens, 700 visible output tokens and about 1,000 thinking tokens (Opus 5.5 thinking cannot be disabled; default effort medium) [Brief]. Cache-read prices for Sonnet and Haiku are not in the brief; I assume 10% of input [U]. Batch jobs are assumed not to get cache hits (conservative).

| Model [Brief prices] | Real-time letter (cached) | Nightly batch letter | Monthly: 30 batch letters + 20 real-time "Write to camp" replies |
|---|---|---|---|
| **claude-opus-5-5** (default) | ~$0.040 | ~$0.031 | **~$1.73** |
| claude-sonnet-5-5 | ~$0.021 | ~$0.016 | ~$0.88 |
| claude-haiku-5-5 | ~$0.0016 | ~$0.0008 | ~$0.06 |

**Net revenue per subscriber after store fees.** Google Play subscriptions: Turkey and other non-EEA/UK/US markets 15%; EEA/UK/US 10% + 5% billing fee (15% total) since 30 June 2026 [V]. VAT/KDV assumed at ~20%.

| Tier | Price | Net per month | Opus AI cost share |
|---|---|---|---|
| Explorers' Society, global | $4.99/mo | ≈ $3.54 | 49%, so AI is **not** included |
| **Society Patron, global (AI tier)** | $7.99/mo | ≈ $5.66 | **31%** with Opus (16% with Sonnet) |
| Society Patron, Turkey | 149.99 TRY/mo (illustrative) | ≈ 106 TRY ≈ $2.4 [U on exchange rate] | 72% with Opus (37% Sonnet, 2.5% Haiku) |

**Founder decision, flagged and not chosen silently.** At full volume, Opus 5.5 is viable only on the global AI tier. For Turkey there are three options:
- (a) Opus with a lower quota: 10 AI letters + 10 replies per month ≈ $0.71, about 30% of net.
- (b) Switch to Sonnet 5.5: about half the cost, with some loss of prose quality.
- (c) Haiku 5.5: nearly free, with a noticeable loss of quality.

The recommended default keeps **Opus with quotas** and enforces a hard **per-user monthly AI budget** in code. A lower effort setting might also cut thinking tokens [U].

### 3.9 Naming rules and moderation

- **Who names.** The first discoverer of a species or place. Co-expedition discoverers share credit, and the expedition leader proposes the name.
- **Format.** A common name of 3–28 characters, plus an optional build-time-generated Latin binomial whose epithet the player may pick from 5 suggestions. Latin script and Turkish letters only at the MVP; no digits, URLs or emoji.
- **Forbidden.** Profanity and slurs (multilingual blocklists; check the licence of any third-party list [U]); names of living or recent real people (only a curated list of historical naturalists is allowed); brands; politics, religion and national or territorial claims; sexual content; references to drugs or gambling; impersonation of staff.
- **Pipeline.**
  1. Automatic check: blocklist, homoglyph normalization, and a classifier (the Workers AI free allocation is enough for text classification at this volume [U on the model's availability]).
  2. **Provisional**: visible to the discoverer and friends only.
  3. **48-hour community report window** plus moderator review (the founder plus trusted volunteer moderators with in-game cosmetic titles).
  4. **Permanent.**
- **On rejection.** A deterministic fallback name is generated, and **the discoverer keeps credit** and can re-propose once.
- **After approval.** Names are immutable except for moderation, which records a statement of reasons and keeps an appeal path (needed for DSA notice-and-action).
- **Play UGC policy compliance.** Terms must be accepted before the first name proposal, with in-app reporting of names and players and blocking of players [V].

### 3.10 Cultural sensitivity (global audience)

- A diverse crew with no national stereotypes. Characters' home cities give texture, not jokes.
- No real religions, flags or territorial disputes in the lore. Patrons are fictional institutions.
- Alien food only. Lin's and Hamid's recipes avoid real pork and alcohol by default, keeping the food universal.
- No gambling imagery anywhere: no dice, cards, slots, wheels or confetti-burst reward reveals.
- No colonial framing (see the Explorers' Code; expiring stewardship).
- No real currency's hardship turned into flavour (the TRY rule).
- Localization is authored, not machine-translated at runtime. Turkish and English are written natively. Later languages each get a native reviewer, funded from revenue.
- Notification quiet hours are respected everywhere. An optional "gentle mode" reduces evening notifications.

---

## 4. Progression, retention and the social layer

### 4.1 Progression (horizontal more than vertical)

- **Society Rank** (Novice Surveyor up to Fellow), earned through discoveries, contracts and contributions. Never purchasable. Unlocks new patron catalogs and regions.
- **Paths** (choose two, respec once per season): *Cartographer* (survey range, map value), *Naturalist* (plate quality, botanical value), *Quartermaster* (crafting efficiency, −10% inputs at mastery), *Trader* (more open orders, +1 caravan). Every bonus is ≤10–15%, so mastery is felt without power creep.
- **Crew trust**: unlocks arc chapters and side stories, not economic power.
- **Atlas legacy**: species, places and monuments credited to you forever. This is the deepest long-term motivation.
- **Catch-up.** A 30-day "Corps stipend" for new players (a small Steady Draw boost). New regions open each season so latecomers can still be first discoverers. The world is unlimited in tiles.

### 4.2 Retention without dark patterns (explicit list)

| Do | Never |
|---|---|
| Curiosity hooks: live weather scenes, new species, the Almanac | Streaks with loss, login calendars that reset |
| Letters accumulate; a "While you were away" bundle | Expiring rewards that create FOMO |
| Long event windows (≥72 h, any time zone) | Hourly-only events, "last chance" pushes |
| Choice cards that steer story | Social guilt ("your team needs you") |
| A completion journal you own | Pay-to-skip timers |
| Crew "rest days" written into the story | Variable-ratio paid rewards |
| An honest monthly "Your season" summary | Personalized discounting based on behaviour |

Measure **healthy** metrics: D30 retention, sessions per week, the share of players who read their letters, and community gate participation. Do not optimize session length.

### 4.3 Social layer

- **Friends** via code or QR. Friendship of ≥14 days enables directed trades within the caps.
- **Pen-pals across climates** (opt-in matchmaking with a player in a different climate). One small sky gift per day each way (2 units of their signature material, bound and not resellable). This is the most direct way to feel "my rain is your treasure".
- **Structured communication only at the MVP.** Localized preset phrases, stamps, trade offers and the choice-card responses. **No free chat** at the MVP: it removes most of the moderation load and UGC risk at zero budget. Company notice boards with moderated free text come in v1.1; text there is filtered and reportable.
- **Co-expeditions ("rope teams").** 2–4 players from different climates. The expedition requires one gear piece per climate. All members share discovery credit, and the Atlas lists co-discoverers.
- **Companies** (2.8), **world events** (3.5), and a **community Chronicle**.
- **Absent friends never block you.** A co-expedition member's AI crew covers for a missed day.

---

## 5. Monetization (fair at zero budget)

### 5.1 Explorers' Society subscription (from MVP launch)

Valuable **before** any AI letters exist, and **outside** the economy:

| Benefit | Server cost |
|---|---|
| **Camp Tales**: two authored side stories per week per crew member (deeper arcs, Expedition Zero fragments in full, the cook's recipe memories) | 0 (content pack) |
| **The Night Letter**: a 4th daily letter, procedural, from the rotating crew member | 0 |
| **Field Journal**: high-resolution renders of your discovered species plates (rendered on the device), journal layouts, wallpapers, a printable season Chronicle PDF | 0 |
| **Atlas Pro**: time-lapse of your tiles, species family trees, your discovery history, patron reputation graphs | ~0 (precomputed) |
| A monthly cosmetic: journal paper, ink colour, wax seal, crew outfit | 0 |
| **Society Salon**: vote between two pre-written directions for an upcoming side story | ~0 |
| A supporter seal on your Atlas entries | 0 |

**Not included:** materials, currency, storage, jars, order slots, speed or anything tradable.

**Suggested prices** [U on Play price tiers in TRY]: Turkey ~79.99 TRY/mo or 699.99 TRY/yr; global $4.99/mo or $39.99/yr. **Society Patron (v1.5)** adds premium AI letters and "Write to camp" at $7.99, or the Turkey-equivalent with quota (see 3.8).

### 5.2 Cosmetics (direct purchase, priced in real money, no virtual currency)

Camp themes, tent styles, map styles, journal bindings, crew outfits, wax seals and stamp designs, Exchange Bell sounds. Priced $0.99–4.99 or local equivalents, **shown in real money**, with no premium currency. That sidesteps the EU CPC principles on in-game virtual currencies, which target currencies bought with real money, by not having one [V]. Never randomized.

### 5.3 Print shop and discoverer royalties (after a company exists)

- Posters of species you named, and later the **yearly printed Atlas**, through a print-on-demand partner that handles payment and fulfilment [U on the partner's terms and countries].
- **Royalties.**
  - Phase 1: print credit or a charity donation in the discoverer's name, which avoids payouts, tax handling and KYC.
  - Phase 2: real-money royalties only once there is a company, a payout partner and tax handling, capped and paid only on **physical product sales**, never on in-game activity.
- **Risk to flag.** Real-money royalties make names worth money, which creates an incentive to multi-account. Keep naming bound to accounts that are verified and in good standing, and pay royalties only above a minimum account age and trust level.

### 5.4 Sponsored seasons (v2)

Brand-safe sponsors such as natural history museums, science institutions and outdoor gear makers. A sponsor may name a patron expedition or fund a season's printed Atlas. It gets **no presence in the economy**, and every placement is disclosed as advertising (TR Advertising Board, EU UCPD and FTC endorsement norms) [U on details].

### 5.5 Never sold

Currencies; materials; gear; outpost claims; naming rights or discovery priority; Atlas credits or ranks; Exchange advantages (slots, fees, priority); time skips; randomized items of any kind; crew trust or arc progress; base-story gates; storage that relieves time pressure; personal data. **No ads** in v1, to protect the premium tone.

### 5.6 Revenue path at zero budget

- 10,000 MAU at 3% conversion is 300 subscribers, at about $2.5 average net (Turkey-heavy), so roughly **$750/month**.
- At that level costs are paid from revenue: Workers Paid (~$5/mo [U]), a database upgrade, the Apple developer fee for iOS ($99/yr [U]), a native reviewer for the next language, and a pentest.
- **Turkish tax route to check with an accountant [U].** Income Tax Law Art. 20/B (the regime for app developers and content creators: a dedicated bank account, withholding tax, an exemption below a threshold) may let the founder earn Play revenue before forming a company.
- Google Play payout availability for an individual in Turkey [U]; verify in Play Console.

---

## 6. Legal guardrails

**Overall.** The core design (no purchasable value, no paid chance, no cash-out, no tradable prestige, prices in real money, no virtual currency for sale) places the game outside gambling in all five jurisdictions and minimizes consumer-law exposure on virtual currencies. *This is design guidance, not legal advice. Budget a local lawyer's review from early revenue.*

| Jurisdiction | Key rules | Our posture |
|---|---|---|
| **Turkey** | Gambling under TCK Art. 228 and Law 5326 Art. 34: games played for gain where win or loss depends on luck. Law 7258 concerns sports betting. Virtual items with no real-world monetary value are generally not gambling, but item transfer that enables real-money payment is a key risk [V]. **Law 7578 (Official Gazette 1 May 2026) amended Law 5651 with game definitions**: platforms must not offer games without an age rating, must provide parental controls for paid transactions, and foreign platforms with >100k daily accesses need a local representative; fines TRY 1–10M then 10–30M [V]. Effective date for the game provisions per a secondary source: Nov 2026 [U]. KVKK: since Law 7499, cross-border transfers need e.g. Board standard contracts, **notified within 5 business days**, with fines TRY 50k–1M; consent is no longer a permanent basis after 1 Sept 2024 [V]. Crypto-asset law (Law 7518, 2024) [U]. Consumer law 6502 and the distance-contracts rules on digital content [U]. | No cash-out; anonymous trading; RMT banned and engineered against. IARC age rating through Play (expect 12+ or 16+ with trading and UGC; target the audience as **18+**). Parental controls are mainly the platform's (Play's) duty. **Action:** sign and notify the KVKK standard contracts with each processor that hosts data abroad (Cloudflare, Google/Firebase, Supabase); this is a real zero-cost paperwork item that is easy to miss. City-level location only, chosen manually. In-game "sats" are never described as crypto assets. |
| **EU** | UCPD; Consumer Rights Directive (withdrawal right waiver for digital content needs express consent and acknowledgement); Digital Content Directive; **CPC Network Key Principles on in-game virtual currencies (21 March 2025)**: soft law, covering currencies bought with real money; transparent real-money pricing, no obscuring through multiple currencies [V]. DSA notice-and-action for UGC (some obligations reduced for micro and small enterprises) [U on details]. GDPR. AI Act Art. 50 transparency [U on applicability]. Belgium treats paid loot boxes as gambling [U, well known]. A possible Digital Fairness Act [U on status]. | No virtual currency sold; real-money prices only; no loot boxes; moderation with statements of reason; GDPR basics (privacy notice, data minimization, export and deletion, DPA with processors); AI letters labelled. |
| **UK** | Gambling Act 2005: a prize must be money or money's worth; non-cashable items generally are not [U, well established]. In 2022 the government declined to legislate on loot boxes and industry principles followed [U]. CMA has direct fining powers under the DMCC Act 2024 [U]. **Online Safety Act 2023**: user-to-user services where users encounter other users' content (Atlas names, company boards) may be in scope, requiring illegal-content and children's-access risk assessments [U on scope]. | Same posture. Prepare a short OSA risk assessment (free, documentation only). Age gate at 18+. |
| **US** | State gambling = prize + chance + consideration. *Kater v. Churchill Downs* (9th Cir. 2018) treated virtual chips as a "thing of value" under Washington law [U, recalled], so avoid any paid chance at all. FTC dark-patterns enforcement (Epic 2022; HoYoverse/Genshin 2025 settlement on loot boxes and virtual currency [U, recalled]). State auto-renewal laws (clear terms, easy cancel). COPPA if any under-13 audience. | No chance and no prize, so no gambling. Clear subscription terms before purchase; cancel through Play; target audience 18+. |
| **Google Play** | Play Billing for digital goods and subscriptions; virtual currency usable only within the title [V]; loot-box odds disclosure (n/a) [V]; **UGC policy**: terms accepted before UGC, in-app reporting and blocking, ongoing moderation [V]; AI-generated content needs in-app reporting [V]; Data safety form; account deletion in-app and via web [U on current wording]; **personal accounts created after 13 Nov 2023 need a closed test with ≥12 testers opted in continuously for 14 days before production** [V]; one-time $25 registration fee [Brief]. | All IAP through Play Billing. Report buttons on every name, plate and AI letter. Manual city selection with optional coarse location only, so no background location. Plan the 12-tester closed test as a "Founding Explorers" community (see 7). |

**Market-data licensing.**
- MET Norway: CC BY 4.0, commercial use allowed, attribution and "derived product" notice required [V].
- ECB rates via Frankfurter, which also carries TCMB as a provider [V for availability; U on reuse terms].
- BTC, gold proxy (PAXG) and silver from public exchange or free APIs: **ToS unverified [U]**. Mitigations: show only smoothed, lagged *in-game planet states*, never raw prices, and keep two alternative sources per feed in config.

---

## 7. Staged delivery

### MVP (public launch in Turkey after the closed test): smallest slice that is already deep in both

**World and story:**
- One region, the **Mistcoast**: about 400 hex tiles near spawn, generated on first reach, 3 biomes.
- **Season 1 "The Fog Letters"** with all 5 acts, gates and fallbacks.
- **8 authored crew characters** (pick 4), with arcs for S1 and 12 pair-modules.
- **3 letters/day plus Campfire**, procedural, in Turkish and English, ~600 fragments per character per language.
- The Expedition Zero letter collection and the community Glyph puzzle (cross-climate).
- Atlas with naming and a moderation queue. About 120 species body plans built from modular parts with a watercolor shader, giving thousands of variants.

**Economy:**
- All **6 sky materials** live from MET Norway, with rarity normalization, Steady Draw, and the House floor and ceiling.
- Recipes: 7 components, 5 gear items, 2 kits.
- **All 5 patrons and currencies**: patrons are data, not code. Demand curves; season price lists.
- **Exchange Bell** (hourly batch auction), the Offer Board, and House FX at the capped smoothed fixing.
- Market-nature: **Gold River and Electric Sea** plus the Sky Almanac.
- Double-entry ledger, nightly invariants, probation, price bands, anonymous matching, Play Integrity, relocation rules.

**Social:** friends, pen-pal gifts, structured phrases, Electric Sea co-op storms. No free chat; no companies yet.

**Money:** Explorers' Society subscription (Camp Tales, Night Letter, Field Journal, Atlas Pro, monthly cosmetic) and about 10 cosmetic items.

**Closed test.** 14+ days with ≥12 testers continuously opted in [V]. Recruit ~25 "Founding Explorers" (friends, family, Turkish Android communities) to allow for drop-outs. They earn a permanent Founding seal and their names in the S1 Chronicle.

**Why this is "deep" already.** Trading across six climates is required from day one; the 5-currency patron decision repeats daily; the community gates make the story collective; the crew remembers you; and real-world markets visibly breathe through the planet.

### v1.1 (about +8 weeks)
Companies with ledgers and contracts; **outposts and caravans**; planet-native materials; Silver Fens and Trade Winds; Season 2 "The Listening Sky"; rope-team co-expeditions; company notice boards (moderated text); Resonance and Migration events; a richer Campfire; cosmetics shop expansion; Atlas monuments (prestige sink).

### v1.5 (mid-2027)
- **Society Patron tier with premium AI letters and Write-to-camp** (Claude; nightly Batch for letters; quotas per region; the model choice is the founder's decision per 3.8).
- Roster of 4 per role; global launch languages (for example Spanish, German, Arabic with right-to-left layout), each funded from revenue for native review.
- Season 3 "The Drowned Ledger".
- **The Long Shadow eclipse event on 2 Aug 2027** [V] as the global marketing beat.
- Theories board; first company formation, then the print shop pilot (posters, royalties as print credit).
- iOS through Codemagic once the Apple fee is covered by revenue [U on fee].

### v2 (2028)
A second continent across the Electric Sea; the community-built **Lantern Spire** megaproject (multi-week, multi-company, cross-climate); the **yearly printed Atlas**; sponsored seasons; real-money royalties phase 2 (company, payout partner, caps); S5 "The Mirror Turns"; deeper company tools (route contracts, waypoint networks); accessibility audio narration if a free or licensed TTS route exists (Claude does not generate audio).

---

## 8. Open risks to track

1. **Market-data ToS** for BTC, gold proxy and silver sources [U]. Keep sources swappable and show only derived planet states.
2. **KVKK standard contracts** with US/EU processors. Zero cost, but required, and the 5-business-day notification deadline [V].
3. **Free-tier ceilings** at about 5–6k DAU (Workers requests, Play Integrity). Paid upgrades are small and must come from early revenue. Request the Play Integrity quota increase as soon as the app is published.
4. **Content volume.** About 9,600 MVP fragments need disciplined Claude Code authoring sessions, automatic linting, and the founder's Turkish spot-checks.
5. **Law 7578 effective date and implementing rules** [U]. Re-check before the Turkey launch.
6. **The Opus cost share in Turkey.** The founder must choose a quota or a model per region.
7. **A pentest is out of budget at launch.** Use MASVS/ASVS self-assessment, free tools (MobSF, OWASP ZAP, Semgrep), and a `security.txt` responsible-disclosure policy with a public hall of fame and in-game cosmetic thanks. Fund a professional pentest from the first revenue.

---

### Sources (verification)
- Google Play 12 testers / 14 days: [support.google.com/googleplay/android-developer/answer/14151465](https://support.google.com/googleplay/android-developer/answer/14151465)
- Google Play service fees (EEA/UK/US model from 30 June 2026; 15% subscriptions elsewhere): [support.google.com/googleplay/android-developer/answer/112622](https://support.google.com/googleplay/android-developer/answer/112622?hl=en)
- Play UGC policy: [support.google.com/googleplay/android-developer/answer/12923286](https://support.google.com/googleplay/android-developer/answer/12923286?hl=en); [answer/9876937](https://support.google.com/googleplay/android-developer/answer/9876937)
- Play loot-box odds and payments: [support.google.com/googleplay/android-developer/answer/9858738](https://support.google.com/googleplay/android-developer/answer/9858738); [play.google.com/about/monetization-ads/payments](https://play.google.com/about/monetization-ads/payments)
- Play Integrity quota: [developer.android.com/google/play/integrity/quota-limits](https://developer.android.com/google/play/integrity/quota-limits)
- Workers AI pricing and free Neurons: [developers.cloudflare.com/workers-ai/platform/pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Workers and D1 limits: [developers.cloudflare.com/workers/platform/pricing](https://developers.cloudflare.com/workers/platform/pricing/index.md); [D1 limits](https://developers.cloudflare.com/d1/platform/limits); [D1 enforcement 2026-09-01](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)
- Durable Objects limits and pricing: [developers.cloudflare.com/durable-objects/platform/limits](https://developers.cloudflare.com/durable-objects/platform/limits); [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)
- MET Norway terms and FAQ: [docs.api.met.no/doc/TermsOfService](https://docs.api.met.no/doc/TermsOfService); [docs.api.met.no/doc/FAQ](https://docs.api.met.no/doc/FAQ); [api.met.no](https://api.met.no/)
- Open-Meteo terms (free tier non-commercial): [open-meteo.com/en/terms](https://open-meteo.com/en/terms); [pricing](https://open-meteo.com/en/pricing)
- Frankfurter TRY and TCMB: [frankfurter.dev/currencies/try](https://frankfurter.dev/currencies/try/); [frankfurter.dev/providers/tcmb](https://frankfurter.dev/providers/tcmb/)
- Turkey gambling definitions: [Chambers Gaming Law 2026, Turkey](https://chambers.com/practice-guides/guides/gaming-law-2026/turkey/law-and-practice); [Mondaq](https://www.mondaq.com/turkey/gaming/1187704/gambling-and-betting-in-turkish-law); [Norton Rose Fulbright on loot boxes](https://nortonrosefulbright.com/en/inside-turkey/blog/2022/10/the-turkish-technology-ecosystem-loot-box-mechanics)
- Turkey Law 7578 (digital games, amending 5651): [Legal500](https://www.legal500.com/intelligence/turkey/media-telecoms-it-entertainment/turkey-digital-game-regulation)
- KVKK Law 7499 cross-border transfers: [CMS](https://cms.law/en/tur/legal-updates/turkiye-adopts-new-legal-framework-for-cross-border-transfer-of-personal-data); [Cottgroup](https://www.cottgroup.com/tr/blog/item/standard-contract-notification-obligation-and-penalties)
- EU CPC key principles on virtual currencies: [Reed Smith](https://www.reedsmith.com/articles/qas-on-the-eu-consumer-protection-authorities-joint-guidance-paper/); [European Commission](https://commission.europa.eu/news-and-media/news/european-commission-hosts-stakeholders-talks-application-cpc-networks-key-principles-games-virtual-2025-06-03_en)
- 2 Aug 2027 eclipse: [Wikipedia](https://www.wikipedia.org/wiki/Solar_eclipse_of_August_2,_2027); [Live Science](https://www.livescience.com/space/the-sun/how-to-see-2-total-solar-eclipses-in-the-next-2-years-including-the-eclipse-of-the-century)

No files were created. As instructed, the document is returned here in full; plan mode was active and no plan file was written.