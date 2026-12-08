// Local calendar date in a city's time zone.
const dayFmt = new Map<string, Intl.DateTimeFormat>();

/** Local calendar date YYYY-MM-DD of `now` in `tz`. */
export function localDay(tz: string, now: number): string {
  let f = dayFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFmt.set(tz, f);
  }
  return f.format(now);
}

const clockFmt = new Map<string, Intl.DateTimeFormat>();

/** Minutes the wall clock in `tz` is ahead of UTC at `now` (DST included). */
export function utcOffsetMin(tz: string, now: number): number {
  let f = clockFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    clockFmt.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(now)) p[x.type] = Number(x.value);
  const wall = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!);
  return Math.round((wall - Math.floor(now / 60_000) * 60_000) / 60_000);
}
