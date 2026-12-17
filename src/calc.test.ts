import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS as S,
  DEFAULT_TYPES,
  carryOver,
  computeDay,
  dailyTarget,
  fmtDuration,
  forecastEnd,
  formatTimeFinal,
  formatTimeTyping,
  monthRange,
  withRunningUntil,
  parseDuration,
  progressPct,
  ribbonPos,
  typeColor,
  parseHM,
  runningEntry,
  summarize,
  adjustedIn,
  runningMinutes,
  runningTooLong,
  startMinuteAgo,
  daysSince,
  backupDue,
  targetFor,
  validateEntry,
  weekRange,
  vacationDaysUsed,
  yearRows,
  type Entry,
} from './calc';

const types = new Map(DEFAULT_TYPES.map((t) => [t.id, t]));
const e = (id: string, date: string, typeId: string, s?: string, en?: string): Entry => ({
  id,
  date,
  typeId,
  start: s ? parseHM(s)! : undefined,
  end: en ? parseHM(en)! : undefined,
});

// 2026-12-07 is a Monday
describe('calc', () => {
  it('daily target is 7:48', () => expect(fmtDuration(dailyTarget(S))).toBe('7:48'));

  it('deducts 30 min when no gap and >= 6h', () => {
    const r = computeDay('2026-12-07', [e('1', '2026-12-07', 'office', '08:00', '16:30')], types, S);
    expect(r.breakDeducted).toBe(30);
    expect(fmtDuration(r.worked)).toBe('8:00');
  });

  it('gap counts toward the break; only shortfall deducted', () => {
    const r = computeDay(
      '2026-12-07',
      [e('1', '2026-12-07', 'office', '08:00', '12:00'), e('2', '2026-12-07', 'office', '12:10', '16:30')],
      types,
      S,
    );
    expect(r.gaps).toBe(10);
    expect(r.breakDeducted).toBe(20);
  });

  it('no deduction when gaps >= 30', () => {
    const r = computeDay(
      '2026-12-07',
      [e('1', '2026-12-07', 'office', '08:00', '12:00'), e('2', '2026-12-07', 'home', '12:45', '16:30')],
      types,
      S,
    );
    expect(r.breakDeducted).toBe(0);
  });

  it('no deduction under 6h', () => {
    const r = computeDay('2026-12-07', [e('1', '2026-12-07', 'office', '08:00', '13:59')], types, S);
    expect(r.breakDeducted).toBe(0);
  });

  it('full-day credit on working day, none on weekend', () => {
    const mon = computeDay('2026-12-07', [e('1', '2026-12-07', 'sick')], types, S);
    const sat = computeDay('2026-12-12', [e('2', '2026-12-12', 'sick')], types, S);
    expect(mon.credited).toBe(468);
    expect(sat.credited).toBe(0);
  });

  it('week range starts Monday', () => {
    expect(weekRange('2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });

  it('month range', () => expect(monthRange('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' }));

  it('full past week balance', () => {
    const entries = ['07', '08', '09', '10', '11'].map((d) => e(d, `2026-12-${d}`, 'office', '08:00', '16:30'));
    const r = summarize('2026-12-07', '2026-12-13', entries, types, S, '2026-12-20');
    expect(r.worked).toBe(5 * 480);
    expect(r.target).toBe(39 * 60);
    expect(r.balance).toBe(2400 - 2340);
  });

  it('current period target counts only through today', () => {
    const r = summarize('2026-12-07', '2026-12-13', [], types, S, '2026-12-08');
    expect(r.target).toBe(2 * 468);
  });

  it('validates overlap, order, full-day exclusivity', () => {
    const ex = [e('1', '2026-12-07', 'office', '08:00', '12:00')];
    expect(validateEntry(e('2', '2026-12-07', 'home', '11:00', '13:00'), ex, types)).toMatch(/Overlaps/);
    expect(validateEntry(e('2', '2026-12-07', 'home', '12:00', '13:00'), ex, types)).toBeNull();
    expect(validateEntry(e('2', '2026-12-07', 'home', '13:00', '12:00'), ex, types)).toMatch(/after start/);
    expect(validateEntry(e('2', '2026-12-07', 'sick'), ex, types)).toMatch(/alone/);
    expect(validateEntry(e('1', '2026-12-07', 'office', '09:00', '12:00'), ex, types)).toBeNull(); // editing self
  });

  it('pause entry is not work; between work entries it counts as the break', () => {
    const ex = [
      e('1', '2026-12-07', 'office', '08:00', '12:00'),
      e('2', '2026-12-07', 'pause', '12:00', '12:30'),
      e('3', '2026-12-07', 'office', '12:30', '17:00'),
    ];
    const r = computeDay('2026-12-07', ex, types, S);
    expect(r.worked).toBe(8.5 * 60);
    expect(r.breakDeducted).toBe(0);
  });

  it('running entry: no end, ignored in totals, blocks later overlaps', () => {
    const run = e('1', '2026-12-07', 'office', '09:00');
    expect(validateEntry(run, [], types)).toBeNull();
    expect(computeDay('2026-12-07', [run], types, S).worked).toBe(0);
    expect(validateEntry(e('2', '2026-12-07', 'home', '10:00', '11:00'), [run], types)).toMatch(/running/);
    expect(validateEntry(e('2', '2026-12-07', 'home', '07:00', '09:00'), [run], types)).toBeNull();
    expect(validateEntry(e('2', '2026-12-07', 'home', '10:00'), [run], types)).toMatch(/Overlaps/);
    expect(validateEntry(e('1', '2026-12-07', 'office', '09:00', '17:00'), [run], types)).toBeNull(); // closing it
  });

  it('part-time target adds up exactly (37:30 over 4 days)', () => {
    const part = { ...S, weeklyTargetMin: 37 * 60 + 30, workingDays: [1, 2, 3, 4] };
    const r = summarize('2026-12-07', '2026-12-13', [], types, part, '2026-12-20');
    expect(r.target).toBe(37 * 60 + 30);
  });

  it('formats typed times', () => {
    expect(formatTimeTyping('700')).toBe('7:00');
    expect(formatTimeTyping('1525')).toBe('15:25');
    expect(formatTimeTyping('12')).toBe('12');
    expect(formatTimeFinal('7:00')).toBe('07:00');
    expect(formatTimeFinal('830')).toBe('08:30');
    expect(formatTimeFinal('15')).toBe('15:00');
    expect(formatTimeFinal('')).toBe('');
  });
});

// first entry Mon 2026-12-07: 08:00-16:30 = 8:00 worked after the 30 min break, target 7:48 per working day
describe('carry-over and year view', () => {
  const entries = [e('a', '2026-12-07', 'office', '08:00', '16:30')];
  const today = '2026-12-20';

  it('is 0 without entries or before tracking started', () => {
    expect(carryOver('2026-12-14', [], types, S, today)).toBe(0);
    expect(carryOver('2026-12-01', entries, types, S, today)).toBe(0);
  });

  it('counts from the start of the first entry month', () => {
    const expected = summarize('2026-12-01', '2026-12-13', entries, types, S, today).balance;
    expect(carryOver('2026-12-14', entries, types, S, today)).toBe(expected);
  });

  it('year rows leave months before tracking empty and chain the running balance', () => {
    const { rows, total, carryIn } = yearRows(2026, entries, types, S, today);
    expect(carryIn).toBe(0);
    expect(rows[10]).toMatchObject({ target: 0, balance: 0, running: 0 });
    expect(rows[11].balance).toBe(summarize('2026-12-01', '2026-12-31', entries, types, S, today).balance);
    expect(rows[11].running).toBe(total.balance);
  });

  it('next year carries in the previous year end balance', () => {
    const { total } = yearRows(2026, entries, types, S, today);
    expect(yearRows(2027, entries, types, S, today).carryIn).toBe(total.balance);
  });
});

describe('vacationDaysUsed', () => {
  it('counts working days of the year with a Vacation entry', () => {
    const entries = [
      e('a', '2026-12-07', 'vacation'), // Mon
      e('b', '2026-12-08', 'vacation'), // Tue
      e('c', '2026-12-12', 'vacation'), // Sat: not a working day
      e('d', '2026-12-09', 'sick'),
      e('f', '2027-01-04', 'vacation'), // other year
    ];
    expect(vacationDaysUsed(2026, entries, S)).toBe(2);
    expect(vacationDaysUsed(2027, entries, S)).toBe(1);
  });
});

describe('parseDuration', () => {
  it('allows hours above 23, unlike clock times', () => {
    expect(parseDuration('39:00')).toBe(2340);
    expect(parseDuration('0:30')).toBe(30);
    expect(parseHM('39:00')).toBeNull();
  });
  it('rejects bad input', () => {
    for (const bad of ['', '39', '1:5', '1:60', 'a:bc', '1000:00']) expect(parseDuration(bad)).toBeNull();
  });
});

describe('runningEntry', () => {
  it('finds a timed entry without end, ignores finished and full-day ones', () => {
    const run = e('r', '2026-03-02', 'office', '09:00');
    expect(runningEntry([e('a', '2026-03-02', 'office', '07:00', '08:00'), e('v', '2026-03-03', 'vacation'), run], types)).toBe(run);
    expect(runningEntry([e('v', '2026-03-03', 'vacation')], types)).toBeUndefined();
  });
});

describe('progressPct', () => {
  it('rounds, caps at 100 and handles no target', () => {
    expect(progressPct(234, 468)).toBe(50);
    expect(progressPct(500, 468)).toBe(100);
    expect(progressPct(0, 468)).toBe(0);
    expect(progressPct(30, 0)).toBe(100);
    expect(progressPct(0, 0)).toBe(0);
  });
});

describe('typeColor', () => {
  it('uses the own colour, else a stable valid #rrggbb', () => {
    expect(typeColor({ id: 'x', color: '#123abc' })).toBe('#123abc');
    expect(typeColor({ id: 'office' })).toMatch(/^#[0-9a-f]{6}$/);
    expect(typeColor({ id: 'office' })).toBe(typeColor({ id: 'office' }));
    expect(typeColor({ id: 'x', color: 'bad' })).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('ribbonPos', () => {
  it('maps to percent of 06:00-22:00 and clamps', () => {
    expect(ribbonPos(600, 840)).toEqual({ left: 25, width: 25 }); // 10:00-14:00
    expect(ribbonPos(0, 480)).toEqual({ left: 0, width: 12.5 }); // clamped to 06:00
    expect(ribbonPos(0, 300)).toBeNull();
    expect(ribbonPos(1400, 1430)).toBeNull();
    expect(ribbonPos(600, 600)?.width).toBe(1.5); // running, just started
  });
});

describe('public holidays (NRW)', () => {
  const off = { ...S, publicHolidays: false };

  it('Christmas Day 2026 (Friday) has no target; the day before does', () => {
    expect(targetFor('2026-12-25', S)).toBe(0);
    expect(targetFor('2026-12-24', S)).toBeGreaterThan(0);
  });

  it('target is back when the setting is off', () => {
    expect(targetFor('2026-12-25', off)).toBe(dailyTarget(S));
  });

  it('work on a holiday is pure surplus', () => {
    const r = computeDay('2026-12-25', [e('1', '2026-12-25', 'office', '09:00', '11:00')], types, S);
    expect(r.target).toBe(0);
    // Mon 21 - Sun 27 Dec: 4 target days (Fri 25 is a holiday), 2:00 worked on the holiday.
    const sum = summarize('2026-12-21', '2026-12-27', [e('1', '2026-12-25', 'office', '09:00', '11:00')], types, S, '2026-12-31');
    expect(sum.target).toBe(Math.round(4 * dailyTarget(S)));
    expect(sum.balance).toBe(120 - sum.target);
  });

  it('a full-day entry on a holiday credits nothing', () => {
    expect(computeDay('2026-12-25', [e('1', '2026-12-25', 'holiday')], types, S).credited).toBe(0);
  });

  it('Vacation on a holiday does not use up the allowance', () => {
    const entries = [e('a', '2026-12-25', 'vacation'), e('b', '2026-12-24', 'vacation')];
    expect(vacationDaysUsed(2026, entries, S)).toBe(1);
    expect(vacationDaysUsed(2026, entries, off)).toBe(2);
  });
});

describe('forecastEnd', () => {
  const D = '2026-12-07'; // Monday, target 7:48
  const min = (hm: string) => parseHM(hm)!;
  const at = (entries: Entry[], now: string) => forecastEnd(D, entries, types, S, min(now));

  it('adds the 30 min break once the 6:00 threshold is crossed (start 08:00 -> 16:18)', () => {
    expect(at([e('1', D, 'office', '08:00')], '09:00')).toEqual({ reached: false, at: min('16:18'), from: min('09:00') });
  });

  it('a gap between entries counts toward the break (08:00-12:00, 12:30- -> 16:18)', () => {
    const entries = [e('1', D, 'office', '08:00', '12:00'), e('2', D, 'office', '12:30')];
    expect(at(entries, '13:00')).toEqual({ reached: false, at: min('16:18'), from: min('13:00') });
  });

  it('a shorter gap leaves the rest of the break to deduct, same finish (10 min gap, 20 min deducted)', () => {
    const entries = [e('1', D, 'office', '08:00', '12:00'), e('2', D, 'office', '12:10')];
    expect(at(entries, '13:00')).toEqual({ reached: false, at: min('16:18'), from: min('13:00') });
  });

  it('a running entry that starts later today counts from its start (now 09:00, start 15:00 -> 23:18)', () => {
    expect(at([e('1', D, 'office', '15:00')], '09:00')).toEqual({ reached: false, at: min('23:18'), from: min('15:00') });
  });

  it('reports reached once the target is met', () => {
    expect(at([e('1', D, 'office', '07:00')], '16:00')).toEqual({ reached: true });
  });

  it('with only finished entries, assumes work resumes now (08:00-12:00, now 13:00 -> 16:48)', () => {
    expect(at([e('1', D, 'office', '08:00', '12:00')], '13:00')).toEqual({ reached: false, at: min('16:48'), from: min('13:00') });
  });

  it('counts from the end of an entry that ends after now (08:00-15:00, now 13:00 -> from 15:00)', () => {
    expect(at([e('1', D, 'office', '08:00', '15:00')], '13:00')).toEqual({ reached: false, at: min('16:18'), from: min('15:00') });
  });

  it('with no entries, assumes work starts now (now 09:00 -> 17:18)', () => {
    expect(at([], '09:00')).toEqual({ reached: false, at: min('17:18'), from: min('09:00') });
  });

  it('no forecast on a non-working day or a holiday', () => {
    expect(forecastEnd('2026-12-12', [e('1', '2026-12-12', 'office', '08:00')], types, S, min('09:00'))).toBeUndefined();
    expect(forecastEnd('2026-12-25', [e('1', '2026-12-25', 'office', '08:00')], types, S, min('09:00'))).toBeUndefined();
  });

  it('no forecast when the target cannot be met before midnight', () => {
    expect(at([e('1', D, 'office', '20:00')], '20:30')).toBeUndefined();
  });

  it('ignores a running entry of another day', () => {
    expect(forecastEnd(D, [e('1', '2026-12-04', 'office', '08:00')], types, S, min('09:00'))).toEqual({ reached: false, at: min('17:18'), from: min('09:00') });
  });
});

describe('balance adjustments', () => {
  const entries = [e('1', '2026-12-07', 'office', '08:00', '16:00')];
  const today = '2026-12-20';
  const adj = [
    { id: 'a', date: '2026-12-10', minutes: 120 },
    { id: 'b', date: '2026-12-11', minutes: -30 },
    { id: 'c', date: '2027-01-02', minutes: 60 },
  ];

  it('sums adjustments in a date range', () => {
    expect(adjustedIn('2026-12-07', '2026-12-13', adj)).toBe(90);
    expect(adjustedIn('2026-12-14', '2026-12-20', adj)).toBe(0);
  });

  it('adds them to the period balance', () => {
    const plain = summarize('2026-12-07', '2026-12-13', entries, types, S, today);
    const r = summarize('2026-12-07', '2026-12-13', entries, types, S, today, adj);
    expect(r.adjusted).toBe(90);
    expect(r.balance).toBe(plain.balance + 90);
  });

  it('carries into later periods and the year view', () => {
    const plain = carryOver('2026-12-14', entries, types, S, today);
    expect(carryOver('2026-12-14', entries, types, S, today, adj)).toBe(plain + 90);
    const y = yearRows(2026, entries, types, S, today, adj);
    expect(y.total.adjusted).toBe(90);
    expect(yearRows(2027, entries, types, S, today, adj).carryIn).toBe(y.total.balance);
  });

  it('starts counting at the month of the earliest adjustment', () => {
    const opening = [{ id: 'o', date: '2026-11-05', minutes: 600 }];
    expect(carryOver('2026-12-01', [], types, S, today, opening)).toBe(summarize('2026-11-01', '2026-11-30', [], types, S, today, opening).balance);
    expect(carryOver('2026-11-01', [], types, S, today, opening)).toBe(0);
    expect(summarize('2026-11-01', '2026-11-30', [], types, S, today, opening).adjusted).toBe(600);
  });
});

describe('running entry warning', () => {
  const run = { id: 'r', date: '2026-12-07', typeId: 'office', start: 9 * 60 };
  const at = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m);

  it('counts minutes, across midnight too', () => {
    expect(runningMinutes(run, at(10, 30))).toBe(90);
    expect(runningMinutes(run, at(8))).toBe(0);
    expect(runningMinutes(run, at(9, 0, 8))).toBe(24 * 60);
  });

  it('warns only at or past the limit, and never when off', () => {
    expect(runningTooLong(run, at(20, 59), 12 * 60)).toBe(false);
    expect(runningTooLong(run, at(21, 0), 12 * 60)).toBe(true);
    expect(runningTooLong(run, at(23), 0)).toBe(false);
    expect(runningTooLong(undefined, at(23), 60)).toBe(false);
  });
});

describe('start earlier', () => {
  it('subtracts minutes and stops at midnight', () => {
    expect(startMinuteAgo(new Date(2026, 11, 7, 9, 30), 10)).toBe(9 * 60 + 20);
    expect(startMinuteAgo(new Date(2026, 11, 7, 0, 5), 30)).toBe(0);
    expect(startMinuteAgo(new Date(2026, 11, 7, 9, 30), -5)).toBe(9 * 60 + 30);
  });
});

describe('backup reminder', () => {
  const now = new Date(2026, 11, 20, 10);
  it('counts days since the last backup', () => {
    expect(daysSince('2026-12-06', now)).toBe(14);
    expect(daysSince('2026-12-20', now)).toBe(0);
    expect(daysSince(null, now)).toBeNull();
    expect(daysSince('garbage', now)).toBeNull();
  });
  it('is due at the interval, never when off', () => {
    expect(backupDue('2026-12-07', now, 14)).toBe(false);
    expect(backupDue('2026-12-06', now, 14)).toBe(true);
    expect(backupDue('2026-01-01', now, 0)).toBe(false);
    expect(backupDue(null, now, 14)).toBe(true);
  });
});

describe('withRunningUntil', () => {
  const work = DEFAULT_TYPES.find((t) => !t.fullDay)!.id;
  it('ends the running entry now so the balance is live', () => {
    const now = new Date(2026, 0, 7, 10, 0); // Wednesday
    const entries = [{ id: 'a', date: '2026-01-07', typeId: work, start: 8 * 60 }];
    expect(summarize('2026-01-07', '2026-01-07', entries, types, S, '2026-01-07').worked).toBe(0);
    const live = withRunningUntil(entries, types, now);
    expect(summarize('2026-01-07', '2026-01-07', live, types, S, '2026-01-07').worked).toBe(120);
    expect(entries[0]).not.toHaveProperty('end');
  });
});
