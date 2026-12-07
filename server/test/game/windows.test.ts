import { describe, expect, it } from "vitest";
import { detectWindows, type WeatherHour } from "../../src/game/windows";

const H = 3_600_000;
const T = Date.UTC(2026, 11, 7, 0);
const hours = (...types: WeatherHour["type"][]): WeatherHour[] => types.map((type, i) => ({ start: T + i * H, type }));

describe("detectWindows", () => {
  it("groups consecutive same type", () => {
    const w = detectWindows(hours("fog", "fog", "rain", "none", "rain"));
    expect(w).toEqual([
      { type: "fog", start: T, end: T + 2 * H },
      { type: "rain", start: T + 2 * H, end: T + 3 * H },
      { type: "rain", start: T + 4 * H, end: T + 5 * H },
    ]);
  });

  it("missing hour splits a run", () => {
    const w = detectWindows([{ start: T, type: "fog" }, { start: T + 2 * H, type: "fog" }]);
    expect(w).toHaveLength(2);
  });

  it("none never forms a window", () => {
    expect(detectWindows(hours("none", "none"))).toEqual([]);
  });
});
