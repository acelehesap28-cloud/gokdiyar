// Minimal economy simulation (spec 00 §7.2): the same pure functions as the
// server, run over hand-authored priors. A CI gate on content/economy changes.
import { CITIES, type CityId } from "../feeds/cities";
import type { WeatherType } from "../feeds/weather-type";
import { GAME, LIVE_MATERIALS, PATRON_IDS, type LiveMaterial, type PatronId } from "../game/config";
import { drawGrants } from "../game/draw";
import { decay, tarnishDue, type Lot } from "../game/fog";
import { pickSpecies, premiumFor } from "../game/discovery";
import { countsAsActive, priceFor } from "../game/patrons";
import { DAY_MS } from "../game/player";
import { CATALOG, surveyCategoryOf } from "../game/species";
import { HOUR_MS } from "../game/windows";
import { hourYieldMilli, monthIn } from "../game/yield";

export type SimOptions = { days: number; seed: number; sybils: number };
export type SimResult = {
  perCityMonthlySvu: Record<CityId, number[]>;
  hoarderFogLossShare: number;
  patronMinorPerActivePerWeek: Record<PatronId, number>;
  /** Lowest and highest sale price as a multiple of the patron's base. */
  priceBand: { min: number; max: number };
  /** Sales that carried a first-finder premium. */
  premiumSales: number;
};

const WEATHER_OF: Record<LiveMaterial, WeatherType> = { fog_silver: "fog", rain_glass: "rain", star_salt: "clear_night" };
const START = Date.UTC(2027, 0, 4); // a Monday in January
const svu = (asset: string) => GAME.materials[asset as LiveMaterial]?.svuPerUnit ?? 0;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** mulberry32: small deterministic PRNG. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One sampled weather type per hour from the city's monthly priors. */
function sampleHour(city: (typeof CITIES)[number], t: number, r: () => number): WeatherType {
  const month = monthIn(city.tz, t);
  const hoursInMonth = MONTH_DAYS[month]! * 24;
  let u = r();
  for (const m of LIVE_MATERIALS) {
    const p = city.priorHours[m][month]! / hoursInMonth;
    if (u < p) return WEATHER_OF[m];
    u -= p;
  }
  return "none";
}

export function simulate(o: SimOptions): SimResult {
  const r = rng(o.seed);
  const perCityMonthlySvu = {} as Record<CityId, number[]>;

  // 1. City value: an engaged player harvests every window-hour and draws daily.
  for (const city of CITIES) {
    const blocks: number[] = [];
    let block = 0;
    for (let d = 0; d < o.days; d++) {
      const dayStart = START + d * DAY_MS;
      for (let h = 0; h < 24; h++) {
        const t = dayStart + h * HOUR_MS;
        const type = sampleHour(city, t, r);
        if (type !== "none") {
          const m = LIVE_MATERIALS.find((x) => WEATHER_OF[x] === type)!;
          block += (hourYieldMilli(city, type, t, false) / 1000) * svu(m);
        }
      }
      for (const g of drawGrants(city, dayStart)) block += (g.amount / 1000) * svu(g.asset);
      if ((d + 1) % 30 === 0) {
        blocks.push(block);
        block = 0;
      }
    }
    perCityMonthlySvu[city.id] = blocks;
  }

  // 2. Hoarder in İstanbul: keeps every Fog Silver, never flasks it.
  const ist = CITIES.find((c) => c.id === "ist")!;
  const lots: Lot[] = [];
  let acquired = 0;
  for (let d = 0; d < o.days; d++) {
    const dayStart = START + d * DAY_MS;
    for (let h = 0; h < 24; h++) {
      const t = dayStart + h * HOUR_MS;
      if (sampleHour(ist, t, r) === "fog") {
        const amt = hourYieldMilli(ist, "fog", t, false);
        lots.push({ id: lots.length, acquired_at: t, amount: amt, protected_until: 0, decayed_through: 0 });
        acquired += amt;
      }
    }
    const draw = drawGrants(ist, dayStart).filter((g) => g.asset === "fog_silver").reduce((s, g) => s + g.amount, 0);
    lots.push({ id: lots.length, acquired_at: dayStart, amount: draw, protected_until: 0, decayed_through: 0 });
    acquired += draw;
    const now = dayStart + DAY_MS - 1;
    for (const l of lots) {
      const { start, days } = tarnishDue(l, now);
      if (days >= 1) {
        l.amount = decay(l.amount, days);
        l.decayed_through = start + days * DAY_MS;
      }
    }
  }
  const kept = lots.reduce((s, l) => s + l.amount, 0);

  // 3. Patrons: 20 regulars discover once a day (the whole catalog as the pool, as if
  //    every plate were approved) and sell that survey: botanical to the Academy, species
  //    to Sterling, with the first-finder premium. Sybils only open the app.
  const REGULARS = 20;
  const created = START - 30 * DAY_MS;
  const activity: string[][] = Array.from({ length: REGULARS }, () => []);
  const sybilActivity: string[][] = Array.from({ length: o.sybils }, () => []); // sync never records activity
  const owned: Set<string>[] = Array.from({ length: REGULARS }, () => new Set());
  const finders = new Map<string, number>();
  const sales: Record<PatronId, number[]> = { sterling: [], academy: [] };
  const income: Record<PatronId, number> = { sterling: 0, academy: 0 };
  const spent: Record<PatronId, number> = { sterling: 0, academy: 0 };
  const priceBand = { min: Infinity, max: 0 };
  let premiumSales = 0;
  let activeSum = 0;
  for (let d = 0; d < o.days; d++) {
    const now = START + d * DAY_MS + 12 * HOUR_MS;
    const day = new Date(now).toISOString().slice(0, 10);
    for (const a of activity) a.push(day);
    const active = Math.max(GAME.demand.minActivePlayers, [...activity, ...sybilActivity].filter((a) => countsAsActive(created, a, now)).length);
    activeSum += active;
    const target = GAME.demand.targetPerActivePlayerWeek * active;
    for (const p of PATRON_IDS) spent[p] = 0;
    for (let i = 0; i < REGULARS; i++) {
      const s = pickSpecies(CATALOG, owned[i]!, `r${i}|${day}|ist`, GAME.discovery.rarityWeights);
      const isNew = !owned[i]!.has(s.id);
      owned[i]!.add(s.id);
      const rank = isNew ? (finders.get(s.id) ?? 0) + 1 : 0;
      if (isNew) finders.set(s.id, rank);
      const premiumBp = premiumFor(rank);
      const category = surveyCategoryOf(s);
      const p: PatronId = category === "botanical" ? "academy" : "sterling";
      const base = GAME.patrons[p].baseMinor;
      const budget = Math.floor((base * GAME.demand.dailyBudgetFactor * target) / 7);
      const actual = sales[p].filter((t) => t > now - 7 * DAY_MS).length;
      const price = Math.floor((priceFor(base, target, actual, GAME.patrons[p].specialty.includes(category)) * (10000 + premiumBp)) / 10000);
      if (spent[p] + price > budget) continue;
      spent[p] += price;
      sales[p].push(now);
      income[p] += price;
      if (premiumBp > 0) premiumSales++;
      priceBand.min = Math.min(priceBand.min, price / base);
      priceBand.max = Math.max(priceBand.max, price / base);
    }
  }
  const weeks = o.days / 7;
  const avgActive = activeSum / o.days;
  return {
    perCityMonthlySvu,
    hoarderFogLossShare: 1 - kept / acquired,
    patronMinorPerActivePerWeek: { sterling: income.sterling / avgActive / weeks, academy: income.academy / avgActive / weeks },
    priceBand,
    premiumSales,
  };
}
