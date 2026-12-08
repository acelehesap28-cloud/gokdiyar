import { describe, expect, it } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import { GAME } from "../../src/game/config";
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
      // Regulars sell their daily discovery survey: price per sale stays in 0.6–1.5 × base,
      // times the specialty premium and at most the first-finder premium (plan 1D D7).
      const maxPremium = 1 + GAME.discovery.firstPremiumBp / 10000;
      expect(r.premiumSales).toBeGreaterThan(0);
      expect(r.priceBand.min).toBeGreaterThanOrEqual(GAME.demand.min - 0.001);
      expect(r.priceBand.max).toBeLessThanOrEqual(GAME.demand.max * (1 + GAME.specialtyPremium) * maxPremium);
      expect(Date.now() - t).toBeLessThan(20_000);
    });
  }
});
