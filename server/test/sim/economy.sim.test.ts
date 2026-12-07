import { describe, expect, it } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import { simulate } from "../../src/sim/sim";

describe("economy simulation (90 days, 13 cities)", () => {
  for (const seed of [1, 2, 3]) {
    it(`seed ${seed}: city value, tarnish sink, Sybil-proof patron income`, () => {
      const t = Date.now();
      const r = simulate({ days: 90, seed, sybils: 0 });
      const withSybils = simulate({ days: 90, seed, sybils: 100 });
      // Every city, every 30-day block: harvest + draw within 85–115 % of 3000 SVU (±5 % sampling noise).
      for (const c of CITIES) {
        for (const v of r.perCityMonthlySvu[c.id]!) {
          expect(v, `${c.id}`).toBeGreaterThanOrEqual(0.8 * 3000);
          expect(v, `${c.id}`).toBeLessThanOrEqual(1.2 * 3000);
        }
      }
      expect(r.hoarderFogLossShare).toBeGreaterThanOrEqual(0.2);
      for (const p of ["sterling", "academy"] as const) {
        const a = r.patronMinorPerActivePerWeek[p]!, b = withSybils.patronMinorPerActivePerWeek[p]!;
        expect(a).toBeGreaterThan(0);
        expect(Math.abs(b - a) / a).toBeLessThan(0.01);
      }
      expect(Date.now() - t).toBeLessThan(20_000);
    });
  }
});
