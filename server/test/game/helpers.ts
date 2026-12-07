import { env, runInDurableObject } from "cloudflare:test";
import type { EconomyDO } from "../../src/economy/economy-do";
import type { ActResult } from "../../src/game/actions";
import type { CityId } from "../../src/feeds/cities";
import type { WeatherType } from "../../src/feeds/weather-type";
import type { FeedsSource } from "../../src/game/feeds-source";
import type { WeatherHour } from "../../src/game/windows";

export const H = 3_600_000;
export const DAY = 24 * H;
/** 2026-12-07 10:00 UTC (13:00 in İstanbul). */
export const T0 = Date.UTC(2026, 11, 7, 10);
export const hourOf = (t: number) => Math.floor(t / H) * H;

/** In-memory weather: hours[city] = recorded hours. `down` makes every call throw. */
export class FakeFeeds implements FeedsSource {
  hoursByCity = new Map<CityId, WeatherHour[]>();
  down = false;
  set(city: CityId, from: number, types: WeatherType[]) {
    const list = this.hoursByCity.get(city) ?? [];
    types.forEach((type, i) => list.push({ start: hourOf(from) + i * H, type }));
    this.hoursByCity.set(city, list);
  }
  async hours(city: CityId, from: number, to: number) {
    if (this.down) throw new Error("feeds down");
    return (this.hoursByCity.get(city) ?? []).filter((h) => h.start >= from && h.start < to).sort((a, b) => a.start - b.start);
  }
  async currentType(city: CityId, now: number) {
    if (this.down) throw new Error("feeds down");
    return (this.hoursByCity.get(city) ?? []).find((h) => h.start === hourOf(now))?.type ?? null;
  }
}

/** The Economy RPC surface with plain types (workerd's inferred RPC types get too deep for tsc). */
export type EconomyRpc = {
  act(uid: string, key: string, body: unknown, now?: number): Promise<ActResult>;
  sync(uid: string, now?: number): Promise<Record<string, any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

/** A fresh EconomyDO whose weather comes from `feeds`. */
export async function freshEconomy(feeds: FakeFeeds = new FakeFeeds()) {
  const stub = env.ECONOMY.get(env.ECONOMY.newUniqueId());
  await runInDurableObject(stub, (inst: EconomyDO) => inst.setFeedsSourceForTest(feeds));
  const rpc = stub as unknown as EconomyRpc;
  return { stub, rpc, feeds };
}

let n = 0;
export const key = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
