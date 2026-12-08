import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/game/species";
import { DAY, H, T0, countWrites, freshEconomy, key, withCatalog, type EconomyRpc } from "./helpers";

const [S1, S2] = CATALOG.filter((s) => s.rarity === "common").map((s) => s.id) as [string, string];

/** One player-day: sync ×3, claim_jars, claim_draw, discover (a first find), sell_survey, name_species. */
async function playerDay(rpc: EconomyRpc, stub: Parameters<typeof countWrites>[0], t: number, speciesId: string) {
  await rpc.sync("p", t);
  expect((await rpc.act("p", key(), { type: "claim_jars" }, t)).status).toBe(200);
  expect((await rpc.act("p", key(), { type: "claim_draw" }, t)).status).toBe(200);
  await rpc.sync("p", t + H);
  const d = await countWrites(stub, () => rpc.act("p", key(), { type: "discover" }, t + H));
  expect(d.result).toMatchObject({ status: 200, body: { speciesId, isFirst: true } });
  const surveyId = (d.result.body as { surveyId: string }).surveyId;
  expect((await rpc.act("p", key(), { type: "sell_survey", surveyId, patron: "sterling" }, t + H)).status).toBe(200);
  const n = await countWrites(stub, () => rpc.act("p", key(), { type: "name_species", speciesId, guided: { epithet: 1 } }, t + H));
  expect(n.result.status).toBe(200);
  await rpc.sync("p", t + 2 * H);
  return { discover: d, name: n };
}

describe("write budget (D2)", () => {
  // Ruling (Task 9): the plan's "40 rows per player-day" assumed ~30 pre-1D rows; the 1A-1C ledger
  // (journal + postings per grant) already writes ~39 table rows, so the total is pinned at 48 and the
  // 1D share (discover + name) is held to 8 table rows. Billed rows count every index entry as well.
  it("a steady player-day: 1D adds at most 8 table rows, discover at most 8; totals pinned", async () => {
    const { stub, rpc, feeds } = await freshEconomy();
    await rpc.act("p", key(), { type: "set_city", city: "ist" }, T0 - 20 * H);
    feeds.set("ist", T0 - 20 * H, [...Array(12).fill("fog"), ...Array(8).fill("rain")]);
    feeds.set("ist", T0 + 4 * H, [...Array(20).fill("fog")]);
    // Day 1 opens the player's ledger accounts (once per player); day 2 is the steady state measured.
    await withCatalog(stub, [S1]);
    await playerDay(rpc, stub, T0, S1);
    await withCatalog(stub, [S1, S2]);
    let steps!: Awaited<ReturnType<typeof playerDay>>;
    const day = await countWrites(stub, async () => {
      steps = await playerDay(rpc, stub, T0 + DAY, S2);
    });
    const { discover, name } = steps;
    const why = `discover: ${discover.tableRows}/${discover.rows}; day: ${day.tableRows} table rows, ${day.rows} billed rows (index entries included)\n${day.log.join("\n")}`;
    expect(discover.tableRows, why).toBeGreaterThan(0);
    expect(discover.tableRows, why).toBeLessThanOrEqual(8);
    expect(discover.tableRows + name.tableRows, why).toBeLessThanOrEqual(8);
    expect(day.tableRows, why).toBeLessThanOrEqual(48);
    // Billed rows include every index entry; pinned so a new index or write path shows up here.
    expect(discover.rows, why).toBeLessThanOrEqual(12);
    expect(day.rows, why).toBeLessThanOrEqual(112);
  });
});
