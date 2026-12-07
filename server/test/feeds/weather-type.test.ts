import { describe, expect, it } from "vitest";
import { parseMet, type MetHour } from "../../src/feeds/met";
import { classifyHour } from "../../src/feeds/weather-type";
import fixture from "../fixtures/met-istanbul.json";

const base: MetHour = { time: "2026-12-07T12:00:00Z", airTemperature: 12, relativeHumidity: 60, cloudAreaFraction: 50, windSpeed: 3, precipitation1h: 0, symbol1h: "partlycloudy_day" };

describe("classifyHour", () => {
  const cases: [string, Partial<MetHour>, ReturnType<typeof classifyHour>][] = [
    ["fog symbol", { symbol1h: "fog" }, "fog"],
    ["fog from humidity and low cloud", { relativeHumidity: 97, cloudAreaFractionLow: 90 }, "fog"],
    ["rain ≥ 0.5 mm/h", { precipitation1h: 0.6, symbol1h: "lightrain" }, "rain"],
    ["heat ≥ 24 °C", { airTemperature: 31, symbol1h: "clearsky_day", cloudAreaFraction: 0 }, "heat"],
    ["frost by symbol (sleet)", { symbol1h: "lightsleet", precipitation1h: 0.8, airTemperature: 1 }, "frost"],
    ["frost by temperature ≤ −2 °C", { airTemperature: -3 }, "frost"],
    ["wind gust ≥ 10 m/s", { windSpeedOfGust: 12 }, "wind"],
    ["clear night", { symbol1h: "clearsky_night", cloudAreaFraction: 10 }, "clear_night"],
    ["nothing special", {}, "none"],
  ];
  for (const [name, patch, expected] of cases) {
    it(name, () => expect(classifyHour({ ...base, ...patch })).toBe(expected));
  }

  it("rain just below threshold is not rain", () => expect(classifyHour({ ...base, precipitation1h: 0.4 })).toBe("none"));
  it("cloudy night is not a clear night", () => expect(classifyHour({ ...base, symbol1h: "cloudy", cloudAreaFraction: 90 })).toBe("none"));
});

describe("parseMet on a real MET Norway response (İstanbul)", () => {
  const hours = parseMet(JSON.stringify(fixture));
  it("parses every hourly step with time and temperature", () => {
    expect(hours.length).toBeGreaterThan(40);
    expect(hours[0]!.time).toMatch(/^\d{4}-\d\d-\d\dT\d\d:00:00Z$/);
    expect(typeof hours[0]!.airTemperature).toBe("number");
  });
  it("classifies the real data into known types", () => {
    const types = new Set(hours.map(classifyHour));
    for (const t of types) expect(["fog", "rain", "heat", "frost", "wind", "clear_night", "none"]).toContain(t);
    expect(types.has("frost") || types.has("rain")).toBe(true); // fixture contains lightsleet/lightrain
  });
  it("rejects garbage bodies", () => {
    expect(() => parseMet("not json")).toThrow();
    expect(() => parseMet(JSON.stringify({ properties: {} }))).toThrow();
  });
});
