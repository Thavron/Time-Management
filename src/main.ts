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
  fromDateStr,
  isWorkingDay,
  monthRange,
  summarize,
  toDateStr,
  weekRange,
  yearRows,
  datesBetween,
  type EntryType,
  type MonthRow,
} from './calc';
import * as db from './db';
import { dialog, h } from './dom';
import { openBackup, openEntry, openSettings, openTypes } from './dialogs';
import { state, typeMap } from './state';

// Update quietly, but never reload while a dialog is open (it would lose typed input).
const applyUpdate = registerSW({
  immediate: true,
  onNeedRefresh() {
    if (dialog.open) dialog.addEventListener('close', () => void applyUpdate(true), { once: true });
    else void applyUpdate(true);
  },
});

const app = document.getElementById('app')!;
state.render = render;

function render(): void {
  const types = typeMap();
  const today = toDateStr(new Date());
  const range =
    state.scope === 'week' ? weekRange(state.anchor) : state.scope === 'month' ? monthRange(state.anchor) : yearRange(state.anchor);
  const { entries, settings } = state.data;
  const year = state.scope === 'year' ? yearRows(fromDateStr(state.anchor).getFullYear(), entries, types, settings, today) : null;
  const sum = year?.total ?? summarize(range.from, range.to, entries, types, settings, today);
  const carry = year?.carryIn ?? carryOver(range.from, entries, types, settings, today);

  const label =
    state.scope === 'week'
      ? `${fmtDate(range.from)} – ${fmtDate(range.to)}`
      : state.scope === 'year'
        ? String(fromDateStr(state.anchor).getFullYear())
        : fromDateStr(state.anchor).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  const step = (dir: number) => {
    state.anchor =
      state.scope === 'week' ? addDays(state.anchor, 7 * dir) : shiftMonth(state.anchor, state.scope === 'year' ? 12 * dir : dir);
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
        h('button', { onclick: openSettings }, 'Settings'),
        h('button', { onclick: openTypes }, 'Types'),
        h('button', { onclick: openBackup }, 'Backup'),
      ),
    ),
    h(
      'div',
      { class: 'bar' },
      h('button', { 'aria-pressed': state.scope === 'week', onclick: () => ((state.scope = 'week'), render()) }, 'Week'),
      h('button', { 'aria-pressed': state.scope === 'month', onclick: () => ((state.scope = 'month'), render()) }, 'Month'),
      h('button', { 'aria-pressed': state.scope === 'year', onclick: () => ((state.scope = 'year'), render()) }, 'Year'),
      h('button', { onclick: () => step(-1), 'aria-label': 'Previous' }, '‹'),
      h('span', { class: 'label' }, label),
      h('button', { onclick: () => step(1), 'aria-label': 'Next' }, '›'),
      h('button', { onclick: () => ((state.anchor = today), render()) }, 'Today'),
    ),
    h(
      'div',
      { class: 'cards' },
      card('Worked', fmtDuration(sum.worked)),
      card('Credited', fmtDuration(sum.credited)),
      card('Target', fmtDuration(sum.target)),
      card('Balance', fmtBalance(sum.balance), signClass(sum.balance)),
      card('Carry-over', fmtBalance(carry), signClass(carry)),
      card('Total balance', fmtBalance(carry + sum.balance), signClass(carry + sum.balance)),
      vacationCard(),
    ),
    year ? yearTable(year.rows) : calendarGrid(range.from, range.to, today, types),
  );
}

function vacationCard(): HTMLElement | null {
  const { vacationDays } = state.data.settings;
  if (vacationDays === 0) return null;
  const year = fromDateStr(state.anchor).getFullYear();
  const used = vacationDaysUsed(year, state.data.entries, state.data.settings);
  const left = vacationDays - used;
  return card(`Vacation ${year}`, `${used} / ${vacationDays} d`, left < 0 ? 'neg' : '', `${Math.abs(left)} d ${left < 0 ? 'over' : 'left'}`);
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

  return h(
    'section',
    { class: `day${date === today ? ' today' : ''}${isWorkingDay(date, state.data.settings) ? '' : ' off'}` },
    h(
      'div',
      { class: 'day-head' },
      h('span', { class: 'name' }, h('span', { class: 'num' }, String(d.getDate())), h('span', { class: 'dow' }, h('span', { class: 'wd' }, `${wd} `), mo)),
      h('button', { class: 'small', onclick: () => openEntry({ id: '', date, typeId: '' }), 'aria-label': `Add entry on ${date}`, title: 'Add entry' }, '+'),
    ),
    h(
      'div',
      { class: 'entries' },
      ...dayEntries.map((e) => {
        const t = types.get(e.typeId);
        const when = t?.fullDay ? 'Full day' : `${fmtClock(e.start!)}–${fmtClock(e.end!)}`;
        return h(
          'button',
          { class: 'entry', onclick: () => openEntry(e), title: e.note ? `Edit entry: ${e.note}` : 'Edit entry' },
          h('span', { class: 'when' }, when),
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
      r.breakDeducted > 0 ? h('div', { class: 'brk' }, `break −${fmtDuration(r.breakDeducted)}`) : null,
    ),
  );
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
  render();
  // Keep several tabs in sync, and refresh "today" when the app is brought back to the front.
  db.onExternalChange(async () => {
    state.data = await db.loadAll();
    render();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
}

void boot();
