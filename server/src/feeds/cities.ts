import type { LiveMaterial, MaterialId } from "../game/config";

export const CITY_IDS = ["ist", "ank", "izm", "ant", "brs", "trb", "erz", "dyb", "kny", "brg", "dxb", "lon", "sin"] as const;
export type CityId = (typeof CITY_IDS)[number];

/**
 * priorHours: expected trigger hours per calendar month (Jan..Dec) for each
 * live material — hand-authored climate priors (F_local bootstrap, spec 04
 * §2.2). Replaced by measured trailing-90-day hours in Phase 2; priors for the
 * not-yet-live materials arrive with their thresholds then.
 */
export type City = {
  id: CityId;
  name: string;
  lat: number;
  lon: number;
  tz: string;
  signature: [MaterialId, MaterialId];
  priorHours: Record<LiveMaterial, number[]>;
};

const TR = "Europe/Istanbul";
const c = (id: CityId, name: string, lat: number, lon: number, tz: string, signature: [LiveMaterial, LiveMaterial], fog: number[], rain: number[], star: number[]): City => ({
  id, name, lat, lon, tz, signature, priorHours: { fog_silver: fog, rain_glass: rain, star_salt: star },
});

export const CITIES: readonly City[] = [
  c("ist", "İstanbul", 41.0082, 28.9784, TR, ["rain_glass", "fog_silver"],
    [40, 35, 30, 20, 15, 8, 5, 5, 10, 20, 30, 40], [110, 90, 80, 50, 35, 20, 12, 15, 35, 70, 95, 115], [60, 70, 90, 120, 160, 200, 240, 230, 190, 130, 80, 60]),
  c("ank", "Ankara", 39.9334, 32.8597, TR, ["star_salt", "fog_silver"],
    [60, 40, 20, 8, 4, 2, 1, 1, 3, 15, 35, 60], [50, 45, 50, 55, 55, 35, 12, 10, 15, 35, 40, 55], [90, 100, 120, 140, 180, 230, 280, 280, 240, 180, 120, 90]),
  c("izm", "İzmir", 38.4237, 27.1428, TR, ["star_salt", "rain_glass"],
    [15, 12, 10, 6, 4, 2, 1, 1, 3, 6, 10, 15], [100, 80, 65, 40, 25, 8, 3, 3, 12, 40, 75, 105], [90, 100, 130, 160, 210, 260, 300, 300, 250, 180, 110, 90]),
  c("ant", "Antalya", 36.8969, 30.7133, TR, ["rain_glass", "star_salt"],
    [10, 8, 8, 6, 4, 2, 1, 1, 2, 4, 8, 10], [120, 90, 60, 35, 20, 6, 2, 2, 10, 40, 80, 130], [100, 110, 140, 170, 220, 270, 300, 300, 260, 190, 120, 100]),
  c("brs", "Bursa", 40.1885, 29.061, TR, ["fog_silver", "rain_glass"],
    [55, 45, 35, 20, 12, 6, 4, 4, 10, 25, 45, 55], [90, 80, 80, 60, 50, 30, 15, 15, 30, 60, 80, 95], [60, 70, 90, 110, 150, 190, 230, 230, 180, 120, 70, 60]),
  c("trb", "Trabzon", 41.0027, 39.7168, TR, ["rain_glass", "fog_silver"],
    [20, 22, 30, 40, 45, 35, 25, 25, 30, 30, 22, 20], [110, 90, 90, 80, 80, 70, 60, 75, 100, 140, 120, 115], [50, 50, 55, 60, 70, 80, 90, 90, 80, 70, 55, 50]),
  c("erz", "Erzurum", 39.9055, 41.2658, TR, ["star_salt", "fog_silver"],
    [50, 40, 30, 15, 8, 4, 2, 2, 5, 15, 35, 50], [10, 12, 25, 55, 75, 45, 20, 15, 20, 40, 25, 12], [110, 110, 120, 120, 150, 220, 280, 290, 250, 180, 120, 110]),
  c("dyb", "Diyarbakır", 37.9144, 40.2306, TR, ["star_salt", "rain_glass"],
    [35, 20, 10, 4, 2, 1, 0, 0, 1, 6, 20, 35], [60, 60, 60, 55, 30, 5, 1, 1, 3, 30, 50, 60], [110, 120, 140, 170, 230, 300, 330, 330, 290, 220, 150, 110]),
  c("kny", "Konya", 37.8746, 32.4932, TR, ["star_salt", "fog_silver"],
    [55, 35, 15, 6, 3, 1, 1, 1, 3, 12, 30, 55], [35, 30, 35, 40, 40, 20, 5, 4, 8, 30, 35, 40], [110, 120, 140, 160, 200, 260, 300, 300, 260, 190, 130, 110]),
  c("brg", "Bergen", 60.3913, 5.3221, "Europe/Oslo", ["rain_glass", "fog_silver"],
    [25, 20, 20, 20, 25, 25, 25, 25, 25, 25, 25, 25], [250, 200, 200, 150, 130, 120, 130, 160, 220, 250, 260, 260], [20, 30, 40, 40, 20, 5, 10, 25, 40, 35, 25, 20]),
  c("dxb", "Dubai", 25.2048, 55.2708, "Asia/Dubai", ["star_salt", "fog_silver"],
    [15, 15, 10, 6, 3, 1, 1, 1, 3, 8, 12, 15], [8, 10, 8, 4, 1, 0, 1, 1, 0, 1, 4, 8], [200, 190, 200, 220, 240, 250, 240, 240, 250, 260, 240, 210]),
  c("lon", "London", 51.5072, -0.1276, "Europe/London", ["rain_glass", "fog_silver"],
    [40, 30, 20, 12, 8, 5, 4, 5, 12, 25, 35, 40], [110, 85, 85, 75, 75, 65, 60, 70, 75, 100, 110, 110], [40, 50, 70, 90, 100, 90, 100, 110, 100, 80, 50, 40]),
  c("sin", "Singapore", 1.3521, 103.8198, "Asia/Singapore", ["rain_glass", "star_salt"],
    [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], [80, 60, 70, 80, 80, 70, 70, 70, 70, 80, 100, 110], [30, 40, 40, 30, 30, 30, 30, 30, 30, 30, 25, 25]),
];

export const isCityId = (s: string): s is CityId => (CITY_IDS as readonly string[]).includes(s);
export const cityById = (id: CityId): City => CITIES.find((x) => x.id === id)!;
