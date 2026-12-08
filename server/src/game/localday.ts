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
