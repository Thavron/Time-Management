// Pure calculation logic. All durations are whole minutes; times are minutes since 00:00.

import { holidayName } from './holidays';

export interface EntryType {
  id: string;
  name: string;
  /** Full-day types have no times and credit the daily target. */
  fullDay: boolean;
  archived: boolean;
  /** Display order (lower first). */
  order?: number;
  /** Display colour as #rrggbb; absent = derived from the id. */
  color?: string;
}

export const isHexColor = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

/** The colour of a type as #rrggbb: its own, or a stable one derived from the id. */
export function typeColor(t: { id: string; color?: string }): string {
  if (isHexColor(t.color)) return t.color;
  let hue = 0;
  for (const c of t.id) hue = (hue * 31 + c.charCodeAt(0)) % 360;
  const [s, l] = [0.65, 0.5];
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export interface Entry {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  typeId: string;
  /** Minutes since midnight; absent for full-day types. */
  start?: number;
  /** Absent on a timed entry that is still running (start set, end not yet). */
  end?: number;
  /** Optional free text, at most NOTE_MAX characters. */
  note?: string;
}

export const NOTE_MAX = 200;

export interface Settings {
  weeklyTargetMin: number;
  /** 0 = Sunday ... 6 = Saturday */
  workingDays: number[];
  breakMin: number;
  breakThresholdMin: number;
  /** Vacation days per year; 0 turns the counter off. */
  vacationDays: number;
  /** NRW public holidays have a target of 0. */
  publicHolidays: boolean;
  /** Warn when an entry has been running this long (minutes); 0 turns the warning off. */
  runningAlertMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  weeklyTargetMin: 39 * 60,
  workingDays: [1, 2, 3, 4, 5],
  breakMin: 30,
  breakThresholdMin: 6 * 60,
  vacationDays: 0,
  publicHolidays: true,
  runningAlertMin: 0,
};

/** A manual change of the balance (opening balance, overtime payout, correction). Positive adds, negative deducts. */
export interface Adjustment {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Signed whole minutes, never 0. */
  minutes: number;
  note?: string;
}

/** Minutes of adjustments dated in [from, to]. */
export function adjustedIn(from: string, to: string, adj: Adjustment[]): number {
  let n = 0;
  for (const a of adj) if (a.date >= from && a.date <= to) n += a.minutes;
  return n;
}

/**
 * How long a running entry has been going, in minutes, at `now` (a Date).
 * Counts across midnight; 0 when the start is still in the future.
 */
export function runningMinutes(e: Entry, now: Date): number {
  if (e.start === undefined) return 0;
  const start = fromDateStr(e.date);
  start.setHours(0, e.start, 0, 0);
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / 60000));
}

/**
 * Copy of `entries` where the running entry ends now (or at midnight if it started on an earlier day),
 * so period sums and balances include the time that is still running.
 */
export function withRunningUntil(entries: Entry[], types: Map<string, EntryType>, now: Date): Entry[] {
  const running = runningEntry(entries, types);
  if (!running || running.start === undefined) return entries;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const end = running.date < toDateStr(now) ? 24 * 60 : nowMin;
  if (end <= running.start) return entries;
  return entries.map((e) => (e.id === running.id ? { ...e, end } : e));
}

/** True when a running entry has passed the warning limit (limit 0 = never). */
export function runningTooLong(e: Entry | undefined, now: Date, limitMin: number): boolean {
  return !!e && limitMin > 0 && runningMinutes(e, now) >= limitMin;
}

/** Start time (minutes since midnight) for an entry started `minutesAgo` minutes before `now`, never before 00:00 of today. */
export function startMinuteAgo(now: Date, minutesAgo: number): number {
  return Math.max(0, now.getHours() * 60 + now.getMinutes() - Math.max(0, minutesAgo));
}

/** Whole days since `from` (YYYY-MM-DD) at `now`; null when `from` is missing or unreadable. */
export function daysSince(from: string | null | undefined, now: Date): number | null {
  if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return null;
  const a = fromDateStr(from).getTime();
  const b = fromDateStr(toDateStr(now)).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

/** Is a backup reminder due? `everyDays` 0 = reminders off; no known backup date = due. */
export function backupDue(lastBackup: string | null | undefined, now: Date, everyDays: number): boolean {
  if (everyDays <= 0) return false;
  const d = daysSince(lastBackup, now);
  return d === null || d >= everyDays;
}

/** The default "Vacation" type. The counter counts entries of this type. */
export const VACATION_TYPE_ID = 'vacation';

/** Timed type that is not work: its time is a break. Between work entries it counts toward the automatic break. */
export const PAUSE_TYPE_ID = 'pause';

export const DEFAULT_TYPES: EntryType[] = ([
  { id: 'office', name: 'Office', fullDay: false, archived: false },
  { id: 'home', name: 'Home', fullDay: false, archived: false },
  { id: 'seminar', name: 'Seminar', fullDay: false, archived: false },
  { id: 'pause', name: 'Pause', fullDay: false, archived: false },
  { id: 'sick', name: 'Sick', fullDay: true, archived: false },
  { id: 'school', name: 'School', fullDay: true, archived: false },
  { id: 'holiday', name: 'Holiday', fullDay: true, archived: false },
  { id: 'vacation', name: 'Vacation', fullDay: true, archived: false },
] as EntryType[]).map((t, i) => ({ ...t, order: i }));

/** Stable display order: explicit order, then defaults' position, then name. */
export function sortTypes(types: EntryType[]): EntryType[] {
  const rank = (t: EntryType) => t.order ?? DEFAULT_TYPES.findIndex((d) => d.id === t.id);
  return [...types].sort((a, b) => {
    const ra = rank(a) < 0 ? 1000 : rank(a);
    const rb = rank(b) < 0 ? 1000 : rank(b);
    return ra - rb || a.name.localeCompare(b.name);
  });
}

// ---------- time formatting / parsing ----------

export function parseHM(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Parse a duration like 39:00 or 0:30. Unlike a clock time, hours may exceed 23. */
export function parseDuration(s: string): number | null {
  const m = /^(\d{1,3}):(\d{2})$/.exec(s.trim());
  if (!m || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Format minutes as H:MM (durations) – keeps sign. */
export function fmtDuration(min: number): string {
  const r = Math.round(min);
  const sign = r < 0 ? '-' : '';
  const a = Math.abs(r);
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
}

/** Format minutes since midnight as HH:MM (clock times). */
export function fmtClock(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Signed balance, with explicit + for positive. */
export function fmtBalance(min: number): string {
  return (min > 0 ? '+' : '') + fmtDuration(min);
}

/** While typing: 700 -> 7:00, 1525 -> 15:25. Colon appears once there are 3+ digits. */
export function formatTimeTyping(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  return d.length >= 3 ? `${d.slice(0, d.length - 2)}:${d.slice(-2)}` : d;
}

/** On leaving the field: 7 -> 07:00, 15 -> 15:00, 830 -> 08:30. Empty stays empty. */
export function formatTimeFinal(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  if (d.length === 0) return '';
  const hh = d.length <= 2 ? d : d.slice(0, d.length - 2);
  const mm = d.length <= 2 ? '00' : d.slice(-2);
  return `${hh.padStart(2, '0')}:${mm}`;
}

// ---------- dates (local, string based) ----------

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // noon avoids DST edge cases
}

export function addDays(s: string, n: number): string {
  const d = fromDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function weekdayOf(s: string): number {
  return fromDateStr(s).getDay();
}

/** Monday .. Sunday containing the date. */
export function weekRange(s: string): { from: string; to: string } {
  const offset = (weekdayOf(s) + 6) % 7; // Monday = 0
  const from = addDays(s, -offset);
  return { from, to: addDays(from, 6) };
}

export function monthRange(s: string): { from: string; to: string } {
  const d = fromDateStr(s);
  const from = toDateStr(new Date(d.getFullYear(), d.getMonth(), 1, 12));
  const to = toDateStr(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
  return { from, to };
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

// ---------- targets ----------

export function isWorkingDay(date: string, s: Settings): boolean {
  return s.workingDays.includes(weekdayOf(date));
}

/** Not rounded: 37:30 over 4 days must still add up to exactly 37:30. Round only for display. */
export function dailyTarget(s: Settings): number {
  if (s.workingDays.length === 0) return 0;
  return s.weeklyTargetMin / s.workingDays.length;
}

/** Name of the public holiday on `date`, if the setting is on. */
export function publicHoliday(date: string, s: Settings): string | undefined {
  return s.publicHolidays ? holidayName(date) : undefined;
}

/** A working weekday that is not a public holiday: the days that carry a target. */
export function isTargetDay(date: string, s: Settings): boolean {
  return isWorkingDay(date, s) && publicHoliday(date, s) === undefined;
}

export function targetFor(date: string, s: Settings): number {
  return isTargetDay(date, s) ? dailyTarget(s) : 0;
}

export const RIBBON_FROM = 6 * 60;
export const RIBBON_TO = 22 * 60;

/** Position of a time span on the 06:00–22:00 day ribbon, in percent; null when fully outside. Always at least 1.5% wide. */
export function ribbonPos(start: number, end: number): { left: number; width: number } | null {
  const a = Math.max(start, RIBBON_FROM);
  const b = Math.min(end, RIBBON_TO);
  if (b <= a && !(start === end && start >= RIBBON_FROM && start < RIBBON_TO)) return null;
  const span = RIBBON_TO - RIBBON_FROM;
  return { left: ((a - RIBBON_FROM) / span) * 100, width: Math.max(((b - a) / span) * 100, 1.5) };
}

/** Progress toward a target as 0..100 (capped). No target: 100 once anything was done, else 0. */
export function progressPct(done: number, target: number): number {
  if (target <= 0) return done > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, Math.round((done / target) * 100)));
}

// ---------- per-day computation ----------

export interface DayResult {
  date: string;
  /** Net worked minutes from timed entries (after break deduction). */
  worked: number;
  /** Credit from a full-day entry. */
  credited: number;
  /** Minutes deducted by the automatic break rule. */
  breakDeducted: number;
  /** Total of gaps between timed entries. */
  gaps: number;
  target: number;
}

export function computeDay(
  date: string,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
): DayResult {
  const day = entries.filter((e) => e.date === date);
  const timed = day
    .filter((e) => e.start !== undefined && e.end !== undefined && !types.get(e.typeId)?.fullDay && e.typeId !== PAUSE_TYPE_ID)
    .sort((a, b) => a.start! - b.start!);

  let gross = 0;
  let gaps = 0;
  timed.forEach((e, i) => {
    gross += e.end! - e.start!;
    if (i > 0) gaps += Math.max(0, e.start! - timed[i - 1].end!);
  });

  let breakDeducted = 0;
  if (gross >= s.breakThresholdMin) {
    breakDeducted = Math.max(0, s.breakMin - gaps);
  }

  const hasFullDay = day.some((e) => types.get(e.typeId)?.fullDay);
  const target = targetFor(date, s);

  return {
    date,
    worked: Math.max(0, gross - breakDeducted),
    credited: hasFullDay ? target : 0,
    breakDeducted,
    gaps,
    target,
  };
}

// ---------- end-of-day forecast ----------

export interface Forecast {
  /** True when the day's target is already met and stays met if the running entry goes on. */
  reached: boolean;
  /** Clock time in minutes when the target is met if the running entry is not stopped; undefined when reached or not possible today. */
  at?: number;
  /** Clock time in minutes the forecast counts from: now, or later when the last entry ends or starts later. */
  from?: number;
}

/**
 * When will today's target be met if the running entry goes on (or, when nothing runs, if work
 * starts now)? Undefined when no target, or the target cannot be met before midnight.
 * Uses the real day rules (break deduction included), so the time shifts when the break
 * threshold is crossed.
 */
export function forecastEnd(
  date: string,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
  nowMin: number,
): Forecast | undefined {
  const timed = entries.filter((e) => e.date === date && e.start !== undefined && !types.get(e.typeId)?.fullDay);
  let running = timed.find((e) => e.end === undefined);
  const typeId = timed.length ? timed[timed.length - 1].typeId : [...types.values()].find((t) => !t.fullDay)?.id;
  let from = Math.max(nowMin, running?.start ?? 0);
  if (!running && typeId) {
    // Nothing runs: assume work starts now (or at the latest end), so the target time is always known.
    from = Math.max(nowMin, ...timed.map((e) => e.end!));
    running = { id: '\0resume', date, typeId, start: from };
    entries = [...entries, running];
  }
  if (!running) return undefined;
  const target = targetFor(date, s);
  if (target <= 0) return undefined;
  if (entries.some((e) => e.date === date && types.get(e.typeId)?.fullDay)) return undefined;

  const net = (t: number) => {
    const withEnd = entries.map((e) => (e.id === running.id ? { ...e, end: t } : e));
    return computeDay(date, withEnd, types, s).worked;
  };
  // Last minute at which the target is still missed; the target is met from the next minute on.
  let last = -1;
  for (let t = from; t <= 24 * 60; t++) if (net(t) < target - 1e-9) last = t;
  if (last === -1) return { reached: true };
  if (last >= 24 * 60) return undefined;
  return { reached: false, at: Math.ceil(last + 1), from };
}

// ---------- period summary ----------

export interface PeriodSummary {
  worked: number;
  credited: number;
  target: number;
  /** Manual balance adjustments dated in the period. */
  adjusted: number;
  /** worked + credited + adjusted - target */
  balance: number;
}

/**
 * Summarise [from, to]. Target only counts days up to and including `today`,
 * so unfinished periods read "so far". Worked/credited always count in full.
 */
export function summarize(
  from: string,
  to: string,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
  today: string,
  adj: Adjustment[] = [],
): PeriodSummary {
  return toSummary(sumRange(from, to, entries, types, s, today, adj));
}

function toSummary(r: { worked: number; credited: number; target: number; adjusted: number }): PeriodSummary {
  return {
    worked: r.worked,
    credited: Math.round(r.credited),
    target: Math.round(r.target),
    adjusted: r.adjusted,
    balance: Math.round(r.worked + r.credited + r.adjusted - r.target),
  };
}

/** Unrounded sums, so spans can be added up exactly and rounded once. */
function sumRange(
  from: string,
  to: string,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
  today: string,
  adj: Adjustment[] = [],
) {
  let worked = 0;
  let credited = 0;
  let target = 0;
  for (const date of datesBetween(from, to)) {
    const r = computeDay(date, entries, types, s);
    worked += r.worked;
    credited += r.credited;
    if (date <= today) target += r.target;
  }
  return { worked, credited, target, adjusted: adjustedIn(from, to, adj) };
}

// ---------- carry-over and year ----------

/**
 * First day of the month of the earliest entry. Carry-over and the year view count from here,
 * so empty history before you started tracking is not a deficit.
 */
export function trackingStart(entries: Entry[], adj: Adjustment[] = []): string | undefined {
  const first = [...entries, ...adj].reduce<string | undefined>((m, e) => (m === undefined || e.date < m ? e.date : m), undefined);
  return first === undefined ? undefined : monthRange(first).from;
}

/** Balance of everything from the tracking start up to the day before `from`. */
export function carryOver(
  from: string,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
  today: string,
  adj: Adjustment[] = [],
): number {
  return Math.round(rawCarry(from, entries, types, s, today, adj));
}

function rawCarry(from: string, entries: Entry[], types: Map<string, EntryType>, s: Settings, today: string, adj: Adjustment[]): number {
  const start = trackingStart(entries, adj);
  if (start === undefined || start >= from) return 0;
  const r = sumRange(start, addDays(from, -1), entries, types, s, today, adj);
  return r.worked + r.credited + r.adjusted - r.target;
}

export interface MonthRow extends PeriodSummary {
  /** 0 = January */
  month: number;
  /** Month start date, YYYY-MM-DD */
  from: string;
  /** Carry-over plus the balance of every month up to and including this one. */
  running: number;
}

export function yearRows(
  year: number,
  entries: Entry[],
  types: Map<string, EntryType>,
  s: Settings,
  today: string,
  adj: Adjustment[] = [],
): { rows: MonthRow[]; total: PeriodSummary; carryIn: number } {
  let running = rawCarry(`${year}-01-01`, entries, types, s, today, adj);
  const carryIn = Math.round(running);
  const start = trackingStart(entries, adj);
  const rows = Array.from({ length: 12 }, (_, month) => {
    const { from, to } = monthRange(`${year}-${String(month + 1).padStart(2, '0')}-01`);
    // Months before tracking started stay empty instead of showing a deficit.
    const raw = start !== undefined && to >= start ? sumRange(from, to, entries, types, s, today, adj) : { worked: 0, credited: 0, target: 0, adjusted: 0 };
    running += raw.worked + raw.credited + raw.adjusted - raw.target;
    return { ...toSummary(raw), month, from, running: Math.round(running) };
  });
  const yearFrom = start !== undefined && start > `${year}-01-01` ? start : `${year}-01-01`;
  const total = summarize(yearFrom, `${year}-12-31`, entries, types, s, today, adj);
  return { rows, total, carryIn };
}

/** Target days in `year` with a Vacation entry (weekend and public-holiday vacation do not use up the allowance). */
export function vacationDaysUsed(year: number, entries: Entry[], s: Settings): number {
  const days = new Set<string>();
  for (const e of entries) {
    if (e.typeId === VACATION_TYPE_ID && e.date.startsWith(`${year}-`) && isTargetDay(e.date, s)) days.add(e.date);
  }
  return days.size;
}

// ---------- validation ----------

/** The timed entry that has a start but no end yet, if any. */
export function runningEntry(entries: Entry[], types: Map<string, EntryType>): Entry | undefined {
  return entries.find((e) => e.end === undefined && !types.get(e.typeId)?.fullDay);
}

/** Returns an error message, or null if the entry may be saved. */
export function validateEntry(
  candidate: Entry,
  existing: Entry[],
  types: Map<string, EntryType>,
): string | null {
  const type = types.get(candidate.typeId);
  if (!type) return 'Choose a type.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate.date)) return 'Choose a date.';

  const others = existing.filter((e) => e.date === candidate.date && e.id !== candidate.id);

  if (type.fullDay) {
    if (others.length > 0) return 'This day already has entries; a full-day entry must be alone.';
    return null;
  }

  if (candidate.start === undefined) return 'Enter a start time.';
  if (candidate.end !== undefined && candidate.end <= candidate.start) return 'End must be after start (no overnight entries).';
  const cEnd = candidate.end ?? Infinity; // a running entry has no end yet

  for (const o of others) {
    if (types.get(o.typeId)?.fullDay) return 'This day already has a full-day entry.';
    if (o.start! < cEnd && candidate.start < (o.end ?? Infinity)) {
      return `Overlaps an existing entry (${fmtClock(o.start!)}–${o.end === undefined ? 'running' : fmtClock(o.end)}).`;
    }
  }
  return null;
}
