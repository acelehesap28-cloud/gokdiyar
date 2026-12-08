# ADR 0004: Species, discoveries and names live in EconomyDO, not D1 (for now)

- Status: accepted (Faz 1D, 8 Dec 2026)
- Plan: `docs/superpowers/plans/2026-12-08-faz1d-kesif.md`, decision D2
- Supersedes for now: the jury's D1 `core` layout for species, discoveries, names and moderation (`docs/design/01-juri-karari.md`, line 247). That plan is **deferred, not rejected**; see "Migration path".

## Context

Faz 1D adds discovery (one find per player per camp-local day), first-discoverer credit and premium, naming (guided and free text), reports and founder moderation, and the Atlas.

The jury's architecture puts species, discoveries, names, moderation and reports in a D1 database called `core`. In the slice, though, the money and the facts sit in different places:

- The value side of a discovery (the survey it grants, the first-finder premium rank, the later sale to a patron) lives in EconomyDO, our single-writer Durable Object with SQLite storage and the double-entry ledger.
- D1 is not bound in the worker yet. Adding it would mean a second store, a cross-store saga between "the claim was recorded in D1" and "the survey and premium were granted in EconomyDO", a reconcile job for half-done sagas, and a migration step in ops.
- The slice is invite-capped, and its catalog has only 36 species.

Two facts must hold under concurrency:

1. Exactly one player is the first finder of a species, even when two players discover it in the same second.
2. The survey, the claim and the premium rank are written together or not at all.

## Decision

The 1D tables live in EconomyDO's SQLite, beside the ledger:

| Table | Holds |
|---|---|
| `field_find` | one row per player per camp-local day (`PRIMARY KEY (uid, day)`): species, survey id, finder rank, new or not |
| `species_claim` | one row per found species: first finder (pid, nullable after deletion), name id, proposal count, `finders` (monotonic count of everyone who ever found it) |
| `species_name` | proposed names with status (pending, approved, rejected, hidden), normalized text, reason and decision time; unique index on normalized text among **approved** names only |
| `report` | player reports on a name or a plate |
| `moderation_log` | every founder decision with its reason code (DSA statement of reasons); no pid or uid |
| `survey` (+2 columns) | `species_id` and `premium_bp` on the existing 1A survey table |

- The first-finder race is settled by the single writer: `INSERT … ON CONFLICT DO NOTHING RETURNING` on `species_claim`. The grant of the survey, the claim row and the premium rank happen in one DO transaction.
- Alternatives considered: D1 (the jury's plan) and a new `SpeciesDO` class. Both need a cross-object step for the value side, so both lose atomicity or add a saga.

## Consequences

**Good**

- Every value-moving step is still atomic. No saga, no reconcile job, no new binding, no ops migration.
- Moderation, deletion and the Atlas read the same store as the economy, so an account deletion (D10) clears finds, pending names and reports in the same transaction that re-keys the ledger.

**Cost: the measured write budget**

The plan estimated "about 6 rows per DAU on top of ~30" (≤ 40 per player-day). The budget test (`server/test/game/budget.test.ts`) measured a steady player-day (sync ×3, claim jars, claim draw, discover as a first find, sell the survey, give a guided name):

| | table rows | billed rows (index entries included) |
|---|---|---|
| discover | 4 | 12 |
| discover + name (the 1D share) | 7 | – |
| whole player-day | **46** | **109** |

- The excess over 40 is not 1D: the 1A–1C ledger (a journal row plus postings per grant, a six-asset daily draw) already writes about 39 table rows a day.
- The test pins the 1D share at ≤ 8 table rows, discover at ≤ 8 table / ≤ 12 billed, and the whole day at ≤ 48 table / ≤ 112 billed rows, so any new write path or index shows up as a failing test.
- Capacity on Workers Free (100,000 rows written per day):
  - Counting table rows, 46 × 2,000 DAU = 92,000, just inside the limit.
  - Counting billed rows, the way Cloudflare bills SQLite in Durable Objects, about 109 per DAU reaches the limit near **900 DAU**.
  - That is fine for the invite-capped slice. Before a wider launch, trim ledger writes or drop redundant indexes. For example, `field_find_uid` is already covered by the `(uid, day)` primary key.
- One DO serializes all discoveries. That is the point of the decision, and at slice scale it is not a bottleneck.

## Migration path to D1

The jury's D1 plan still stands for MVP. Plan the move at 1E (when tiles arrive and D1 is bound anyway) or at MVP, whichever comes first:

1. Bind D1 `core` and create `species_claim`, `field_find`, `species_name`, `report` and `moderation_log` with the same columns. The tables use plain SQL keyed by uid or pid with no DO-specific features, so the DDL copies across.
2. Copy rows from EconomyDO with a one-off export RPC, then verify counts and the per-species `finders` totals.
3. Keep the value side (survey, premium, sale) in EconomyDO. The first-finder decision moves behind a small idempotent step: EconomyDO grants the survey with an idempotency key, and D1 records the claim with `INSERT … ON CONFLICT DO NOTHING`. A reconcile pass repairs a grant that has no claim.
4. Switch reads (Atlas in `sync`, moderation queue, species page) to D1, then stop the EconomyDO writes and drop the old tables after a release cycle.

Trigger to start the move: the catalog grows past about 50 species (then the `/v1/atlas` snapshot from D8 is due too), billed writes approach 80% of the daily free limit, or 1E binds D1.
