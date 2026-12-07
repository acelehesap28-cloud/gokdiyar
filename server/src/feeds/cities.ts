export type CityId = "ist" | "brg" | "dxb";
export type City = { id: CityId; name: string; lat: number; lon: number };

/** Phase 0 cities: a humid winter city, a rainy northern port, a hot desert city. */
export const CITIES: readonly City[] = [
  { id: "ist", name: "İstanbul", lat: 41.0082, lon: 28.9784 },
  { id: "brg", name: "Bergen", lat: 60.3913, lon: 5.3221 },
  { id: "dxb", name: "Dubai", lat: 25.2048, lon: 55.2708 },
];

export const isCityId = (s: string): s is CityId => CITIES.some((c) => c.id === s);
