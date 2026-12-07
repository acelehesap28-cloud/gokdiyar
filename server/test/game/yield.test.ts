import { describe, expect, it } from "vitest";
import { cityById } from "../../src/feeds/cities";
import { hourYieldMilli, monthIn } from "../../src/game/yield";
import { cityScale, hourYieldMilliRaw, rarityFactor } from "../../src/game/value";

describe("yield", () => {
  it("rarity clamps", () => {
    expect(rarityFactor(100, 1)).toBe(4.0); // (100)^0.6 ≈ 15.8 → clamped
    expect(rarityFactor(1, 100)).toBe(0.5);
    expect(rarityFactor(10, 10)).toBe(1);
  });

  it("inside the clamp, 10× frequency gives 10^0.4× output", () => {
    const fRef = 100;
    const rare = 0.2 * fRef, common = 2 * fRef; // factors ≈ 2.63 and 0.66
    const ratio = (common * rarityFactor(fRef, common)) / (rare * rarityFactor(fRef, rare));
    expect(ratio / Math.pow(10, 0.4)).toBeCloseTo(1, 2);
  });

  it("beyond the clamp a 10× city gets exactly 5×", () => {
    const fRef = 10;
    const ratio = (100 * rarityFactor(fRef, 100)) / (10 * rarityFactor(fRef, 10)); // 0.5 vs 1.0
    expect(ratio).toBe(5);
  });

  it("non-live material and none yield 0", () => {
    const ist = cityById("ist");
    const t = Date.UTC(2026, 11, 7, 10);
    expect(hourYieldMilli(ist, "wind", t, false)).toBe(0);
    expect(hourYieldMilli(ist, "heat", t, false)).toBe(0);
    expect(hourYieldMilli(ist, "none", t, false)).toBe(0);
  });

  it("witness adds 20 % and uses the city's month and scale", () => {
    const ist = cityById("ist");
    const t = Date.UTC(2026, 11, 7, 10);
    const raw = hourYieldMilliRaw(ist, "fog_silver", 11) * cityScale(ist, 11);
    expect(hourYieldMilli(ist, "fog", t, false)).toBe(Math.floor(raw));
    expect(hourYieldMilli(ist, "fog", t, true)).toBe(Math.floor(raw * 1.2));
  });

  it("month follows the city's time zone", () => {
    // 31 Dec 22:00 UTC is already January in İstanbul (+03).
    expect(monthIn("Europe/Istanbul", Date.UTC(2026, 11, 31, 22))).toBe(0);
    expect(monthIn("Europe/London", Date.UTC(2026, 11, 31, 22))).toBe(11);
  });
});
