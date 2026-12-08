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
  forecastByCity = new Map<CityId, WeatherHour[]>();
  setForecast(city: CityId, from: number, types: WeatherType[]) {
    this.forecastByCity.set(city, types.map((type, i) => ({ start: hourOf(from) + i * H, type })));
  }
  async forecast(city: CityId, now: number) {
    if (this.down) throw new Error("feeds down");
    return (this.forecastByCity.get(city) ?? []).filter((h) => h.start >= hourOf(now));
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
  deleteAccount(uid: string, now?: number): Promise<void>;
  deleteByCode(code: string, now?: number): Promise<void>;
  modQueue(uid: string, now?: number): Promise<ActResult>;
  modDecide(uid: string, body: unknown, now?: number): Promise<ActResult>;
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

/** Player balances by uid (ledger owners are pseudonyms since 1B). */
export async function balancesOf(stub: DurableObjectStub<EconomyDO>, uid: string): Promise<Record<string, number>> {
  return runInDurableObject(stub, (_i: EconomyDO, s) => {
    const out: Record<string, number> = {};
    for (const r of s.storage.sql.exec<{ asset_id: string; amount: number }>(
      `SELECT a.asset_id, b.amount FROM account a JOIN balance b ON b.account_id = a.id
       JOIN pseudonym p ON p.pid = a.owner_id WHERE a.owner_type = 'player' AND p.uid = ?`, uid).toArray()) out[r.asset_id] = Number(r.amount);
    return out;
  });
}

/** Tests only: the Game in `stub` treats exactly these species as approved (catalog order by id). */
export async function withCatalog(stub: DurableObjectStub<EconomyDO>, approvedIds: readonly string[]): Promise<void> {
  await runInDurableObject(stub, (inst: EconomyDO) => inst.setCatalogForTest([...approvedIds]));
}

/** Tests only: gives `uid` a fixed pseudonym before its first action (deterministic discovery seeds). */
export async function withPid(stub: DurableObjectStub<EconomyDO>, uid: string, pid: string): Promise<void> {
  await runInDurableObject(stub, (_i: EconomyDO, s) => {
    s.storage.sql.exec("INSERT INTO pseudonym (uid, pid) VALUES (?, ?)", uid, pid);
  });
}

/** Tests only: overrides naming config fields for the Game in `stub`. */
export async function withNaming(stub: DurableObjectStub<EconomyDO>, patch: { enabled?: boolean }): Promise<void> {
  await runInDurableObject(stub, (inst: EconomyDO) => inst.setNamingForTest(patch));
}
