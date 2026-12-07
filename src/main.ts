import './style.css';
import { registerSW } from 'virtual:pwa-register';
import {
  addDays,
  carryOver,
  vacationDaysUsed,
  computeDay,
  fmtBalance,
  fmtClock,
  fmtDuration,
  forecastEnd,
  fromDateStr,
  isTargetDay,
  publicHoliday,
  monthRange,
  typeColor,
  progressPct,
  ribbonPos,
  summarize,
  toDateStr,
  weekRange,
  yearRows,
  runningEntry,
  runningMinutes,
  runningTooLong,
  backupDue,
  daysSince,
  adjustedIn,
  datesBetween,
  type Entry,
  type EntryType,
  type MonthRow,
} from './calc';
import * as db from './db';
import { dialog, h } from './dom';
import { openAdjustments, openBackup, openEntry, openSettings, openStartAt, openTypes } from './dialogs';
import { getBackupEvery, getLastBackup, isBackupSnoozed, snoozeBackup } from './device';
import { toggleTimer } from './timer';
import { state, typeMap } from './state';
import { getTheme, setTheme } from './theme';

// Update quietly, but never reload while a dialog is open (it would lose typed input).
const applyUpdate = registerSW({
  immediate: true,
  onNeedRefresh() {
    if (dialog.open) dialog.addEventListener('close', () => void applyUpdate(true), { once: true });
    else void applyUpdate(true);
  },
});

setTheme(getTheme(), false);
const app = document.getElementById('app')!;
state.render = render;

function render(): void {
  const types = typeMap();
  const today = toDateStr(new Date());
  const range =
    state.scope === 'day'
      ? { from: state.anchor, to: state.anchor }
      : state.scope === 'week'
        ? weekRange(state.anchor)
        : state.scope === 'month'
          ? monthRange(state.anchor)
          : yearRange(state.anchor);
  const { entries, settings, adjustments } = state.data;
  const year = state.scope === 'year' ? yearRows(fromDateStr(state.anchor).getFullYear(), entries, types, settings, today, adjustments) : null;
  const sum = year?.total ?? summarize(range.from, range.to, entries, types, settings, today, adjustments);
  const carry = year?.carryIn ?? carryOver(range.from, entries, types, settings, today, adjustments);

  const label =
    state.scope === 'day'
      ? fromDateStr(state.anchor).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      : state.scope === 'week'
        ? `${fmtDate(range.from)} – ${fmtDate(range.to)}`
        : state.scope === 'year'
        ? String(fromDateStr(state.anchor).getFullYear())
        : fromDateStr(state.anchor).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  const step = (dir: number) => {
    state.anchor =
      state.scope === 'day'
        ? addDays(state.anchor, dir)
        : state.scope === 'week'
          ? addDays(state.anchor, 7 * dir)
          : shiftMonth(state.anchor, state.scope === 'year' ? 12 * dir : dir);
    render();
  };

  app.replaceChildren(
    h(
      'header',
      {},
      h('h1', {}, 'Time Management'),
      h(
        'div',
        { class: 'row' },
        h('button', { class: `primary timer${runningEntry(entries, types) ? ' on' : ''}`, onclick: toggleTimer }, runningEntry(entries, types) ? 'Stop' : 'Start'),
        runningEntry(entries, types) ? null : h('button', { class: 'ghost', onclick: openStartAt, title: 'Start at an earlier time' }, 'Start earlier'),
        h('button', { class: 'ghost', onclick: openAdjustments, title: 'Opening balance, payouts, corrections' }, 'Corrections'),
        h('button', { class: 'ghost', onclick: openSettings }, 'Settings'),
        h('button', { class: 'ghost', onclick: openTypes }, 'Types'),
        h('button', { class: 'ghost', onclick: openBackup }, 'Backup'),
      ),
    ),
    ...banners(types),
    h(
      'div',
      { class: 'bar' },
      h(
        'div',
        { class: 'scopes' },
        h('button', { class: 'mobile-only', 'aria-pressed': state.scope === 'day', onclick: () => ((state.scope = 'day'), render()) }, 'Day'),
        h('button', { 'aria-pressed': state.scope === 'week', onclick: () => ((state.scope = 'week'), render()) }, 'Week'),
        h('button', { 'aria-pressed': state.scope === 'month', onclick: () => ((state.scope = 'month'), render()) }, 'Month'),
        h('button', { 'aria-pressed': state.scope === 'year', onclick: () => ((state.scope = 'year'), render()) }, 'Year'),
      ),
      h(
        'div',
        { class: 'nav' },
        h('button', { onclick: () => step(-1), 'aria-label': 'Previous' }, '‹'),
        h('span', { class: 'label' }, label),
        h('button', { onclick: () => step(1), 'aria-label': 'Next' }, '›'),
        h('button', { onclick: () => ((state.anchor = today), render()) }, 'Today'),
      ),
    ),
    h(
      'section',
      { class: 'summary' },
      h(
        'div',
        { class: 'hero' },
        h('div', {}, h('b', { class: signClass(sum.balance) }, fmtBalance(sum.balance)), h('small', {}, sum.balance > 0 ? 'ahead of target' : sum.balance < 0 ? 'behind target' : 'on target')),
        h('div', { class: 'of' }, h('b', {}, fmtDuration(sum.worked + sum.credited)), ` of ${fmtDuration(sum.target)}`),
      ),
      progressBar(sum.worked + sum.credited, sum.target),
      h(
        'div',
        { class: 'cards' },
        card('Worked', fmtDuration(sum.worked)),
        card('Credited', fmtDuration(sum.credited)),
        card('Target', fmtDuration(sum.target)),
        sum.adjusted !== 0 ? card('Corrections', fmtBalance(sum.adjusted), signClass(sum.adjusted)) : null,
        card('Carry-over', fmtBalance(carry), signClass(carry)),
        card('Total balance', fmtBalance(carry + sum.balance), signClass(carry + sum.balance)),
        vacationCard(),
      ),
    ),
    state.scope === 'day' ? dayView(today, types) : year ? yearTable(year.rows) : calendarGrid(range.from, range.to, today, types),
  );
}

/** Phone view: one day at a time, a strip to jump within the week, swipe left/right for next/previous day. */
function dayView(today: string, types: Map<string, EntryType>): HTMLElement {
  const { entries, settings } = state.data;
  const week = weekRange(state.anchor);
  const w = summarize(week.from, week.to, entries, types, settings, today, state.data.adjustments);
  const strip = h(
    'div',
    { class: 'strip' },
    ...datesBetween(week.from, week.to).map((d) => {
      const r = computeDay(d, entries, types, settings);
      const date = fromDateStr(d);
      return h(
        'button',
        {
          class: d === today ? 'today' : '',
          'aria-pressed': d === state.anchor,
          'aria-label': date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
          onclick: () => ((state.anchor = d), render()),
        },
        h('small', {}, date.toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2)),
        h('b', {}, String(date.getDate())),
        h('small', {}, fmtDuration(r.worked + r.credited)),
        progressBar(r.worked + r.credited, r.target),
      );
    }),
  );
  const view = h(
    'div',
    { class: 'dayview' },
    strip,
    dayCard(state.anchor, today, types),
    h('button', { class: 'primary big', onclick: () => openEntry({ id: '', date: state.anchor, typeId: '' }) }, '+ Add entry'),
    h('p', { class: 'muted' }, `Week ${fmtDate(week.from)} – ${fmtDate(week.to)}: worked ${fmtDuration(w.worked + w.credited)}, target ${fmtDuration(w.target)}, balance ${fmtBalance(w.balance)}`),
  );
  let x0 = 0;
  let y0 = 0;
  view.addEventListener('touchstart', (ev) => ((x0 = ev.touches[0].clientX), (y0 = ev.touches[0].clientY)), { passive: true });
  view.addEventListener('touchend', (ev) => {
    const dx = ev.changedTouches[0].clientX - x0;
    const dy = ev.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 40) {
      state.anchor = addDays(state.anchor, dx < 0 ? 1 : -1);
      render();
    }
  });
  return view;
}

function vacationCard(): HTMLElement | null {
  const { vacationDays } = state.data.settings;
  if (vacationDays === 0) return null;
  const year = fromDateStr(state.anchor).getFullYear();
  const used = vacationDaysUsed(year, state.data.entries, state.data.settings);
  const left = vacationDays - used;
  return card(`Vacation ${year}`, `${used} / ${vacationDays} d`, left < 0 ? 'neg' : '', `${Math.abs(left)} d ${left < 0 ? 'over' : 'left'}`);
}

/** Thin bar: worked + credited toward a target. An empty placeholder keeps day cards aligned when there is nothing to show. */
function progressBar(done: number, target: number): HTMLElement {
  if (target <= 0 && done <= 0) return h('div', { class: 'progress none', 'aria-hidden': 'true' });
  const pct = progressPct(done, target);
  return h(
    'div',
    { class: `progress${target > 0 && done >= target ? ' full' : ''}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Progress toward target' },
    h('i', { style: `width:${pct}%` }),
  );
}

const signClass = (n: number) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');

function yearRange(s: string): { from: string; to: string } {
  const y = fromDateStr(s).getFullYear();
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

function yearTable(rows: MonthRow[]): HTMLElement {
  const row = (r: MonthRow) =>
    h(
      'tr',
      {},
      h(
        'th',
        { scope: 'row' },
        h(
          'button',
          { class: 'link', onclick: () => ((state.scope = 'month'), (state.anchor = r.from), render()) },
          fromDateStr(r.from).toLocaleDateString('en-GB', { month: 'long' }),
        ),
      ),
      h('td', {}, fmtDuration(r.worked)),
      h('td', {}, fmtDuration(r.credited)),
      h('td', {}, fmtDuration(r.target)),
      h('td', { class: signClass(r.balance) }, fmtBalance(r.balance)),
      h('td', { class: signClass(r.running) }, fmtBalance(r.running)),
    );
  return h(
    'table',
    { class: 'year' },
    h(
      'thead',
      {},
      h('tr', {}, ...['Month', 'Worked', 'Credited', 'Target', 'Balance', 'Running'].map((t) => h('th', { scope: 'col' }, t))),
    ),
    h('tbody', {}, ...rows.map(row)),
  );
}

function card(title: string, value: string, cls = '', sub = ''): HTMLElement {
  return h('div', { class: 'card' }, h('small', {}, title), h('b', { class: cls }, value), sub ? h('small', {}, sub) : null);
}

function fmtDate(s: string): string {
  return fromDateStr(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function shiftMonth(s: string, dir: number): string {
  const d = fromDateStr(s);
  const daysInTarget = new Date(d.getFullYear(), d.getMonth() + dir + 1, 0).getDate();
  return toDateStr(new Date(d.getFullYear(), d.getMonth() + dir, Math.min(d.getDate(), daysInTarget), 12));
}

function calendarGrid(from: string, to: string, today: string, types: Map<string, EntryType>): HTMLElement {
  const lead = (fromDateStr(from).getDay() + 6) % 7; // blanks before the 1st (Monday-first)
  return h(
    'div',
    { class: 'grid' },
    ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n) => h('div', { class: 'weekday' }, n)),
    ...Array.from({ length: lead }, () => h('div', { class: 'blank' })),
    ...datesBetween(from, to).map((d) => dayCard(d, today, types)),
  );
}

function dayCard(date: string, today: string, types: Map<string, EntryType>): HTMLElement {
  const r = computeDay(date, state.data.entries, types, state.data.settings);
  const dayEntries = state.data.entries
    .filter((e) => e.date === date)
    .sort((a, b) => (a.start ?? -1) - (b.start ?? -1));

  const total = r.worked + r.credited;
  const d = fromDateStr(date);
  const wd = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const mo = d.toLocaleDateString('en-GB', { month: 'short' });
  const holiday = publicHoliday(date, state.data.settings);
  const corr = adjustedIn(date, date, state.data.adjustments);
  const nowDate = new Date();
  const forecast =
    date === today
      ? forecastEnd(date, state.data.entries, types, state.data.settings, nowDate.getHours() * 60 + nowDate.getMinutes())
      : undefined;

  return h(
    'section',
    { class: `day${date === today ? ' today' : ''}${isTargetDay(date, state.data.settings) ? '' : ' off'}` },
    h(
      'div',
      { class: 'day-head' },
      h('span', { class: 'name' }, h('span', { class: 'num' }, String(d.getDate())), h('span', { class: 'dow' }, h('span', { class: 'wd' }, `${wd} `), mo)),
      holiday ? h('span', { class: 'holiday', title: holiday }, holiday) : null,
      h('button', { class: 'small', onclick: () => openEntry({ id: '', date, typeId: '' }), 'aria-label': `Add entry on ${date}`, title: 'Add entry' }, '+'),
    ),
    ribbon(date, dayEntries, today, types),
    h(
      'div',
      { class: 'entries' },
      ...dayEntries.map((e) => {
        const t = types.get(e.typeId);
        const running = !t?.fullDay && e.end === undefined;
        const when = t?.fullDay ? 'Full day' : `${fmtClock(e.start!)}–${running ? '…' : fmtClock(e.end!)}`;
        return h(
          'button',
          { class: running ? 'entry running' : 'entry', style: `--c:${t ? typeColor(t) : '#888888'}`, onclick: () => openEntry(e), title: e.note ? `Edit entry: ${e.note}` : 'Edit entry' },
          h('span', { class: 'when' }, when, running ? ' running' : ''),
          h('span', { class: 'type' }, t?.name ?? '?'),
          e.note ? h('span', { class: 'note' }, e.note) : null,
        );
      }),
    ),
    h(
      'div',
      { class: 'totals' },
      h('b', {}, fmtDuration(total)),
      ` / ${fmtDuration(r.target)}`,
      corr !== 0 ? h('div', { class: `brk ${signClass(corr)}` }, `correction ${fmtBalance(corr)}`) : null,
      r.breakDeducted > 0 ? h('div', { class: 'brk' }, `break −${fmtDuration(r.breakDeducted)}`) : null,
      forecast ? h('div', { class: 'forecast' }, forecast.reached ? 'Target reached' : `Target at ${fmtClock(forecast.at!)}`) : null,
    ),
    progressBar(total, r.target),
  );
}

/** The day on a 06:00–22:00 line: each entry is a segment in its type's colour, a running one reaches to now. */
function ribbon(date: string, dayEntries: Entry[], today: string, types: Map<string, EntryType>): HTMLElement {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const segs = dayEntries.map((e) => {
    const t = types.get(e.typeId);
    const color = t ? typeColor(t) : '#888888';
    if (t?.fullDay) return h('i', { class: 'seg full', style: `--c:${color}` });
    const running = e.end === undefined;
    const pos = ribbonPos(e.start!, running ? (date === today ? Math.max(nowMin, e.start!) : e.start!) : e.end!);
    return pos ? h('i', { class: running ? 'seg running' : 'seg', style: `--c:${color};left:${pos.left}%;width:${pos.width}%` }) : null;
  });
  return h('div', { class: 'ribbon', 'aria-hidden': 'true' }, ...segs);
}

// ---------- reminders ----------

/** Banners above the calendar: entry running too long, backup overdue. */
function banners(types: Map<string, EntryType>): HTMLElement[] {
  const out: HTMLElement[] = [];
  const now = new Date();
  const running = runningEntry(state.data.entries, types);
  if (runningTooLong(running, now, state.data.settings.runningAlertMin)) {
    out.push(
      h(
        'div',
        { class: 'banner warn', role: 'status' },
        h('span', {}, `An entry has been running for ${fmtDuration(runningMinutes(running!, now))} (since ${running!.date} ${fmtClock(running!.start!)}). Forgot to stop?`),
        h('button', { onclick: () => openEntry(running!) }, 'Edit entry'),
      ),
    );
  }
  const every = getBackupEvery();
  const last = getLastBackup();
  if (state.data.entries.length > 0 && backupDue(last, now, every) && !isBackupSnoozed()) {
    out.push(
      h(
        'div',
        { class: 'banner', role: 'status' },
        h('span', {}, `Last backup ${daysSince(last, now)} days ago. Data lives only in this browser.`),
        h('button', { onclick: openBackup }, 'Back up now'),
        h('button', { onclick: () => (snoozeBackup(), render()) }, 'Later'),
      ),
    );
  }
  return out;
}

const notified = new Set<string>();

/** Once a minute and on return to the app: redraw and, once per entry, show a system notification when permitted. */
function checkRunning(): void {
  const running = runningEntry(state.data.entries, typeMap());
  const limit = state.data.settings.runningAlertMin;
  if (!runningTooLong(running, new Date(), limit)) return;
  render();
  if (notified.has(running!.id) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  notified.add(running!.id);
  new Notification('Time Management', { body: `An entry has been running for ${fmtDuration(runningMinutes(running!, new Date()))}. Forgot to stop?` });
}

// ---------- boot ----------

async function boot(): Promise<void> {
  try {
    void db.requestPersistence().catch(() => {});
    state.data = await db.loadAll();
  } catch (err) {
    app.replaceChildren(
      h('p', { class: 'error', role: 'alert' }, `Could not open local storage: ${err instanceof Error ? err.message : String(err)}`),
    );
    return;
  }
  if (window.matchMedia?.('(max-width: 760px)').matches) state.scope = 'day'; // phones start on the day view
  render();
  // Keep several tabs in sync, and refresh "today" when the app is brought back to the front.
  db.onExternalChange(async () => {
    state.data = await db.loadAll();
    render();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      render();
      checkRunning();
    }
  });
  window.setInterval(() => {
    if (!dialog.open) checkRunning();
  }, 60_000);
  checkRunning();
}

void boot();
