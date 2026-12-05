// Statutory public holidays of North Rhine-Westphalia (NRW), Germany. Pure; computed, nothing stored.

/** Easter Sunday of `year` as [month 1-12, day] (Gregorian, Meeus/Jones/Butcher). */
function easterSunday(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Date string of Easter Sunday plus `offset` days (UTC maths, so no DST surprises). */
function easterPlus(year: number, offset: number): string {
  const [m, d] = easterSunday(year);
  const t = new Date(Date.UTC(year, m - 1, d + offset));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const cache = new Map<number, Map<string, string>>();

/** All NRW public holidays of `year`: date (YYYY-MM-DD) to name. */
export function holidaysOfYear(year: number): Map<string, string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const fixed = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  const map = new Map<string, string>([
    [fixed(1, 1), 'New Year’s Day'],
    [easterPlus(year, -2), 'Good Friday'],
    [easterPlus(year, 1), 'Easter Monday'],
    [fixed(5, 1), 'Labour Day'],
    [easterPlus(year, 39), 'Ascension Day'],
    [easterPlus(year, 50), 'Whit Monday'],
    [easterPlus(year, 60), 'Corpus Christi'],
    [fixed(10, 3), 'German Unity Day'],
    [fixed(11, 1), 'All Saints’ Day'],
    [fixed(12, 25), 'Christmas Day'],
    [fixed(12, 26), 'Boxing Day'],
  ]);
  cache.set(year, map);
  return map;
}

/** Name of the NRW public holiday on `date` (YYYY-MM-DD), or undefined. */
export function holidayName(date: string): string | undefined {
  return holidaysOfYear(Number(date.slice(0, 4))).get(date);
}
