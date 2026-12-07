import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { priceFor } from "../../src/game/patrons";

describe("patron price", () => {
  it("price bounded", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100000 }), fc.integer({ min: 0, max: 1_000_000 }), fc.boolean(), fc.constantFrom(1200, 1400), (target, actual, specialty, base) => {
        const p = priceFor(base, target, actual, specialty);
        expect(p).toBeGreaterThanOrEqual(Math.floor(0.6 * base));
        expect(p).toBeLessThanOrEqual(Math.floor(1.5 * 1.3 * base));
        expect(Number.isSafeInteger(p)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
