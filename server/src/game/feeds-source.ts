import type { Env } from "../env";
import type { CityId } from "../feeds/cities";
import type { WeatherType } from "../feeds/weather-type";
import type { WeatherHour } from "./windows";

/** Where the economy reads weather from (FeedsDO in production, a fake in tests). */
export type FeedsSource = {
  hours(city: CityId, from: number, to: number): Promise<WeatherHour[]>;
  currentType(city: CityId, now: number): Promise<WeatherType | null>;
  /** Classified forecast hours from the current hour on (from the cached MET forecast). */
  forecast(city: CityId, now: number): Promise<WeatherHour[]>;
  /** Every camp city's current type from cached data only (no MET fetch); null when absent. */
  skyNow(now: number): Promise<{ id: CityId; type: WeatherType | null }[]>;
};

export function feedsFromEnv(env: Env): FeedsSource {
  const stub = () => env.FEEDS.get(env.FEEDS.idFromName("feeds"));
  return {
    hours: async (city, from, to) => (await stub().hours(city, from, to)) as WeatherHour[],
    currentType: async (city, now) => (await stub().currentType(city, now)) as WeatherType | null,
    forecast: async (city, now) => (await stub().forecast(city, now)) as WeatherHour[],
    skyNow: async (now) => (await stub().skyNow(now)) as { id: CityId; type: WeatherType | null }[],
  };
}
