import { describe, expect, it } from "vitest";
import { CITIES } from "../../src/feeds/cities";
import { GAME, GameConfigSchema, LIVE_MATERIALS } from "../../src/game/config";
import raw from "../../../content/economy/v1.json";
import { cityScale, expectedSvu, hourYieldMilliRaw } from "../../src/game/value";

describe("economy config v1", () => {
  it("v1.json parses", () => {
    expect(() => GameConfigSchema.parse(raw)).not.toThrow();
    expect(GAME.version).toBe(1);
    expect(LIVE_MATERIALS).toEqual(["fog_silver", "rain_glass", "star_salt"]);
  });

  it("every tz valid for Intl", () => {
    for (const c of CITIES) expect(() => new Intl.DateTimeFormat("en", { timeZone: c.tz }), c.id).not.toThrow();
  });

  it("signatures are distinct live materials", () => {
    for (const c of CITIES) {
      expect(c.signature[0]).not.toBe(c.signature[1]);
      for (const m of c.signature) expect(LIVE_MATERIALS, c.id).toContain(m);
    }
  });

  it("ids unique, three lowercase letters, 13 cities", () => {
    expect(CITIES).toHaveLength(13);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(13);
    for (const c of CITIES) expect(c.id).toMatch(/^[a-z]{3}$/);
  });

  it("≤4 decimal coordinates", () => {
    for (const c of CITIES) for (const v of [c.lat, c.lon]) expect(Math.round(v * 1e4) / 1e4).toBe(v);
  });

  it("priorHours has 12 non-negative months per live material, some harvest every month", () => {
    for (const c of CITIES) {
      for (const m of LIVE_MATERIALS) {
        expect(c.priorHours[m], `${c.id} ${m}`).toHaveLength(12);
        for (const h of c.priorHours[m]) expect(h).toBeGreaterThanOrEqual(0);
      }
      for (let month = 0; month < 12; month++) expect(LIVE_MATERIALS.some((m) => c.priorHours[m][month]! > 0), `${c.id} ${month}`).toBe(true);
    }
  });

  it("every city and month: scaled expected value within 85–115 % of 3000 SVU", () => {
    for (const c of CITIES) {
      for (let month = 0; month < 12; month++) {
        const v = expectedSvu(c, month, (m) => hourYieldMilliRaw(c, m, month) * cityScale(c, month));
        expect(v, `${c.id} month ${month}`).toBeGreaterThanOrEqual(0.85 * 3000);
        expect(v, `${c.id} month ${month}`).toBeLessThanOrEqual(1.15 * 3000);
      }
    }
  });
});
