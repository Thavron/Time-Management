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
  withRunningUntil,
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
import { openBackup, openEntry, openMenu, openStartAt } from './dialogs';
import { getBackupEvery, getLastBackup, isBackupSnoozed, snoozeBackup } from './device';
import { toggleTimer } from './timer';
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
    state.scope === 'day'
      ? { from: state.anchor, to: state.anchor }
      : state.scope === 'week'
        ? weekRange(state.anchor)
        : state.scope === 'month'
          ? monthRange(state.anchor)
          : yearRange(state.anchor);
  const { entries, settings, adjustments } = state.data;
  // The running entry counts up to now, so the balance is live.
  const live = withRunningUntil(entries, types, new Date());
  const year = state.scope === 'year' ? yearRows(fromDateStr(state.anchor).getFullYear(), live, types, settings, today, adjustments) : null;
  const sum = year?.total ?? summarize(range.from, range.to, live, types, settings, today, adjustments);
  const carry = year?.carryIn ?? carryOver(range.from, live, types, settings, today, adjustments);

  const label =
    state.scope === 'day'
      ? fromDateStr(state.anchor).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      : state.scope === 'week'
        ? `${fmtDate(range.from)} – ${fmtDate(range.to)}`
        : state.scope === 'year'
        ? String(fromDateStr(state.anchor).getFullYear())
        : fromDateStr(state.anchor).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  // The target counts only up to today in the current period, so say so next to the balance.
  const partial = range.from <= today && range.to > today;

  const step = (dir: number) => {
    state.anchor =
      state.scope === 'day'
        ? addDays(state.anchor, dir)
        : state.scope === 'week'
          ? addDays(state.anchor, 7 * dir)
          : shiftMonth(state.anchor, state.scope === 'year' ? 12 * dir : dir);
    render();
  };

  const dialDate = state.scope === 'day' ? state.anchor : range.from <= today && today <= range.to ? today : null;
  const actions = h(
    'div',
    { class: 'row actions-bar' },
    h('button', { class: `primary timer${runningEntry(entries, types) ? ' on' : ''}`, onclick: toggleTimer }, runningEntry(entries, types) ? 'Stop' : 'Start'),
    runningEntry(entries, types) ? null : h('button', { class: 'ghost desktop-only', onclick: openStartAt, title: 'Start at an earlier time' }, 'Start earlier'),
    h('button', { class: 'mobile-only add', onclick: () => openEntry({ id: '', date: state.scope === 'day' ? state.anchor : today, typeId: '' }) }, '+ Add'),
    h('button', { class: 'ghost', onclick: openMenu, title: 'Corrections, Settings, Types, Backup' }, 'More'),
  );
  const scopeBtn = (sc: typeof state.scope, text: string, cls = '') =>
    h('button', { class: cls, 'aria-pressed': state.scope === sc, onclick: () => ((state.scope = sc), render()) }, text);

  app.replaceChildren(
    h(
      'div',
      { class: 'shell' },
      h('aside', { class: 'rail' }, h('h1', {}, 'Time Management'), h('nav', { class: 'scopes', 'aria-label': 'View' }, scopeBtn('day', 'Day', 'mobile-only'), scopeBtn('week', 'Week'), scopeBtn('month', 'Month'), scopeBtn('year', 'Year'))),
      h(
        'div',
        { class: state.scope === 'month' ? 'main month' : 'main' },
        h(
          'header',
          { class: 'topbar' },
          h(
            'div',
            { class: 'nav' },
            h('button', { onclick: () => step(-1), 'aria-label': 'Previous' }, icon('prev')),
            h('span', { class: 'label' }, label),
            h('button', { onclick: () => step(1), 'aria-label': 'Next' }, icon('next')),
            h('button', { onclick: () => ((state.anchor = today), render()) }, 'Today'),
          ),
          actions,
        ),
        ...banners(types),
        ...(entries.length === 0 ? [h('div', { class: 'banner', role: 'status' }, h('span', {}, 'No entries yet. Press Start when you begin work, or + on a day to add one. Everything stays on this device.'))] : []),
        h(
          'div',
          { class: dialDate ? 'stage with-dial' : 'stage' },
          dialDate ? dial(dialDate, today, types) : null,
          h(
            'section',
            { class: 'summary' },
            h(
              'div',
              { class: 'hero' },
              h('div', {}, h('b', { class: signClass(sum.balance) }, fmtBalance(sum.balance)), h('small', {}, `${sum.balance > 0 ? 'ahead of target' : sum.balance < 0 ? 'behind target' : 'on target'}${partial ? ` through ${fmtDate(today)}` : ''}`)),
              h('div', { class: 'of' }, h('b', {}, fmtDuration(sum.worked + sum.credited)), ` of ${fmtDuration(sum.target)}`),
            ),
            progressBar(sum.worked + sum.credited, sum.target),
            h(
              'div',
              { class: 'cards' },
              card('Worked', fmtDuration(sum.worked)),
              card('Credited', fmtDuration(sum.credited), '', '', 'Full-day types (vacation, sick, holiday) counted at the daily target'),
              card(partial ? 'Target to date' : 'Target', fmtDuration(sum.target)),
              sum.adjusted !== 0 ? card('Corrections', fmtBalance(sum.adjusted), signClass(sum.adjusted)) : null,
              card('Carry-over', fmtBalance(carry), signClass(carry)),
              card('Total balance', fmtBalance(carry + sum.balance), signClass(carry + sum.balance), '', '', true),
              vacationCard(),
            ),
          ),
        ),
        state.scope === 'day' ? dayView(today, types) : year ? yearTable(year.rows) : state.scope === 'week' ? weekTable(range.from, range.to, today, types) : calendarGrid(range.from, range.to, today, types),
      ),
    ),
  );
}

// ---------- the dial: one day as a station clock, 06:00-22:00 around the face ----------

/** Authored icons, one 2px stroke. */
function icon(name: 'prev' | 'next' | 'plus'): SVGElement {
  const d = { prev: 'M14 5l-7 7 7 7', next: 'M10 5l7 7-7 7', plus: 'M12 5v14M5 12h14' }[name];
  return svg('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d }));
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

/** Polar point on the dial; deg 0 is 06:00 at the top, clockwise. */
const polar = (r: number, deg: number): [number, number] => [160 + r * Math.sin((deg * Math.PI) / 180), 160 - r * Math.cos((deg * Math.PI) / 180)];

function arcPath(r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, Math.min(a1, a0 + 359.9));
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

function dial(date: string, today: string, types: Map<string, EntryType>): HTMLElement {
  const { entries, settings } = state.data;
  const r = computeDay(date, entries, types, settings);
  const total = r.worked + r.credited;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const running = date === today ? runningEntry(entries.filter((e) => e.date === date), types) : undefined;
  const forecast = date === today ? forecastEnd(date, entries, types, settings, nowMin) : undefined;
  const deg = (min: number) => Math.max(0, Math.min(360, ((min - 360) / 960) * 360));

  const marks: Node[] = [];
  for (let hr = 6; hr < 22; hr++) {
    const major = (hr - 6) % 4 === 0;
    const a = ((hr - 6) / 16) * 360;
    const [x0, y0] = polar(major ? 112 : 118, a);
    const [x1, y1] = polar(130, a);
    marks.push(svg('line', { class: major ? 'dial-tick major' : 'dial-tick', x1: x0, y1: y0, x2: x1, y2: y1 }));
    if (major) {
      const [tx, ty] = polar(98, a);
      marks.push(svg('text', { class: 'dial-num', x: tx, y: ty + 5, 'text-anchor': 'middle' }, String(hr).padStart(2, '0')));
    }
  }
  const arcs = entries
    .filter((e) => e.date === date)
    .map((e) => {
      const t = types.get(e.typeId);
      if (t?.fullDay) return svg('circle', { class: 'dial-full', cx: 160, cy: 160, r: 140 });
      const pos = ribbonPos(e.start!, e.end === undefined ? (date === today ? Math.max(nowMin, e.start!) : e.start!) : e.end);
      return pos ? svg('path', { class: e.end === undefined ? 'dial-arc live' : 'dial-arc', d: arcPath(140, pos.left * 3.6, (pos.left + pos.width) * 3.6) }) : null;
    })
    .filter(Boolean) as Node[];
  const targetAt = forecast && !forecast.reached && forecast.at !== undefined ? forecast.at : undefined;
  const label = `${date === today ? 'Today' : fromDateStr(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: worked ${fmtDuration(total)} of ${fmtDuration(r.target)}${running ? `, running for ${fmtDuration(runningMinutes(running, now))}` : ''}${targetAt !== undefined ? `, target at ${fmtClock(targetAt)}` : ''}`;

  const face = svg(
    'svg',
    { viewBox: '0 0 320 320', role: 'img', 'aria-label': label, class: 'dial-svg' },
    svg('circle', { class: 'dial-face', cx: 160, cy: 160, r: 154 }),
    ...marks,
    ...arcs,
    ...(targetAt !== undefined
      ? [
          svg('path', { class: 'dial-target', d: arcPath(140, deg(forecast?.from ?? nowMin), deg(targetAt)) }),
          // Outside 06:00-22:00 the angle clamps to the top, so a tick there would point at 06:00.
          ...(targetAt >= 6 * 60 && targetAt < 22 * 60 ? [svg('line', { class: 'dial-target-mark', x1: polar(104, deg(targetAt))[0], y1: polar(104, deg(targetAt))[1], x2: polar(152, deg(targetAt))[0], y2: polar(152, deg(targetAt))[1] })] : []),
        ]
      : []),
    ...(running ? [svg('line', { class: 'dial-hand', x1: 160, y1: 160, x2: polar(134, deg(nowMin))[0], y2: polar(134, deg(nowMin))[1] }), svg('line', { class: 'dial-hand', x1: 160, y1: 160, x2: polar(-16, deg(nowMin))[0], y2: polar(-16, deg(nowMin))[1] }), svg('circle', { class: 'dial-hub', cx: 160, cy: 160, r: 6 })] : []),
    svg('text', { class: 'dial-total', x: 160, y: 200, 'text-anchor': 'middle' }, fmtDuration(total)),
    svg('text', { class: 'dial-sub', x: 160, y: 220, 'text-anchor': 'middle' }, `of ${fmtDuration(r.target)}`),
    ...(running ? [svg('text', { class: 'dial-live', x: 160, y: 238, 'text-anchor': 'middle' }, `+${fmtDuration(runningMinutes(running, now))} running`)] : []),
  );
  const wrap = h('div', { class: 'dial' });
  wrap.append(face);
  return wrap;
}

function weekTable(from: string, to: string, today: string, types: Map<string, EntryType>): HTMLElement {
  const { entries, settings } = state.data;
  const live = withRunningUntil(entries, types, new Date());
  const row = (date: string) => {
    const r = computeDay(date, live, types, settings);
    const dayEntries = entries.filter((e) => e.date === date).sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
    const total = r.worked + r.credited;
    const d = fromDateStr(date);
    const holiday = publicHoliday(date, settings);
    const diff = total - r.target;
    return h(
      'tr',
      { class: `${date === today ? 'today' : ''}${isTargetDay(date, settings) ? '' : ' off'}` },
      h('th', { scope: 'row' }, h('div', { class: 'dayhead' }, h('span', {}, h('span', { class: 'wd' }, d.toLocaleDateString('en-GB', { weekday: 'short' })), h('span', { class: 'num' }, String(d.getDate()))), h('button', { class: 'small ghost add-row', onclick: () => openEntry({ id: '', date, typeId: '' }), 'aria-label': `Add entry on ${date}`, title: 'Add entry' }, icon('plus'))), holiday ? h('small', { title: holiday }, holiday) : null),
      h(
        'td',
        { class: 'entries' },
        ...dayEntries.map((e) => {
          const t = types.get(e.typeId);
          const run = !t?.fullDay && e.end === undefined;
          const when = t?.fullDay ? 'Full day' : `${fmtClock(e.start!)}–${run ? '…' : fmtClock(e.end!)}`;
          return h(
            'button',
            { class: run ? 'entry running' : 'entry', style: `--c:${t ? typeColor(t) : '#888888'}`, onclick: () => openEntry(e), title: e.note ? `Edit entry: ${e.note}` : 'Edit entry' },
            h('span', { class: 'when' }, when, run ? ' running' : ''),
            h('span', { class: 'type' }, t?.name ?? '?'),
            e.note ? h('span', { class: 'note' }, e.note) : null,
          );
        }),
      ),
      h('td', { class: 'ribbon-cell' }, ribbon(date, dayEntries, today, types)),
      h('td', { class: 'fig' }, fmtDuration(total)),
      h('td', { class: 'fig tgt' }, fmtDuration(r.target)),
      h('td', { class: `fig ${date > today ? 'muted' : signClass(diff)}` }, date > today ? '·' : fmtBalance(diff)),
    );
  };
  return h(
    'table',
    { class: 'week' },
    h('thead', {}, h('tr', {}, ...['Day', 'Entries', '06 – 22', 'Worked', 'Target', 'Diff'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...datesBetween(from, to).map(row)),
  );
}

/** Phone view: one day at a time, a strip to jump within the week, swipe left/right for next/previous day. */
function dayView(today: string, types: Map<string, EntryType>): HTMLElement {
  const { entries, settings } = state.data;
  const live = withRunningUntil(entries, types, new Date());
  const week = weekRange(state.anchor);
  const w = summarize(week.from, week.to, live, types, settings, today, state.data.adjustments);
  const strip = h(
    'div',
    { class: 'strip' },
    ...datesBetween(week.from, week.to).map((d) => {
      const r = computeDay(d, live, types, settings);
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
        progressBar(r.worked + r.credited, r.target, date.toLocaleDateString('en-GB', { weekday: 'long' })),
      );
    }),
  );
  const view = h(
    'div',
    { class: 'dayview' },
    strip,
    dayCard(state.anchor, today, types),
    h('p', { class: 'muted' }, `Week ${fmtDate(week.from)} – ${fmtDate(week.to)}: `, h('b', { class: signClass(w.balance) }, fmtBalance(w.balance)), ` (worked ${fmtDuration(w.worked + w.credited)} of ${fmtDuration(w.target)})`),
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
function progressBar(done: number, target: number, label = 'Progress toward target'): HTMLElement {
  if (target <= 0 && done <= 0) return h('div', { class: 'progress none', 'aria-hidden': 'true' });
  const pct = progressPct(done, target);
  return h(
    'div',
    { class: `progress${target > 0 && done >= target ? ' full' : ''}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': `${label}: ${fmtDuration(done)} of ${fmtDuration(target)}` },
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
      h('tr', {}, ...['Month', 'Worked', 'Credited', 'Target', 'Balance', 'Running balance'].map((t) => h('th', { scope: 'col' }, t))),
    ),
    h('tbody', {}, ...rows.map(row)),
  );
}

function card(title: string, value: string, cls = '', sub = '', hint = '', key = false): HTMLElement {
  return h('div', { class: key ? 'card key' : 'card', title: hint || undefined }, h('small', {}, title), h('b', { class: cls }, value), sub ? h('small', {}, sub) : null);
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
  const r = computeDay(date, withRunningUntil(state.data.entries, types, new Date()), types, state.data.settings);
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
    h('h2', { class: 'sr-only' }, d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
    h(
      'div',
      { class: 'day-head' },
      h('span', { class: 'name' }, h('span', { class: 'num' }, String(d.getDate())), h('span', { class: 'dow' }, h('span', { class: 'wd' }, `${wd} `), mo)),
      holiday ? h('span', { class: 'holiday', title: holiday }, holiday) : null,
      h('button', { class: 'small', onclick: () => openEntry({ id: '', date, typeId: '' }), 'aria-label': `Add entry on ${date}`, title: 'Add entry' }, icon('plus')),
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
    progressBar(total, r.target, `Progress on ${wd} ${d.getDate()} ${mo}`),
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
        h('span', {}, `Warning: an entry has been running for ${fmtDuration(runningMinutes(running!, now))} (since ${running!.date} ${fmtClock(running!.start!)}). Forgot to stop?`),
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
function checkRunning(rendered = false): void {
  const running = runningEntry(state.data.entries, typeMap());
  const limit = state.data.settings.runningAlertMin;
  if (!runningTooLong(running, new Date(), limit)) return;
  if (!rendered) render();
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
  // Day has no button on wide screens: leave it when the window grows (rotated tablet, resized window).
  window.matchMedia?.('(max-width: 760px)').addEventListener('change', (ev) => {
    if (!ev.matches && state.scope === 'day') {
      state.scope = 'week';
      render();
    }
  });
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
  let lastMin = -1;
  window.setInterval(() => {
    if (dialog.open) return;
    // Everything on screen is whole minutes, so a rebuild only matters when the minute changes;
    // rebuilding every second would swallow clicks and drop focus.
    const m = Math.floor(Date.now() / 60_000);
    if (m === lastMin) return;
    lastMin = m;
    render();
    checkRunning(true);
  }, 1000);
  checkRunning();
}

void boot();
