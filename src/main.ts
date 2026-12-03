import './style.css';
import { registerSW } from 'virtual:pwa-register';
import {
  addDays,
  computeDay,
  dailyTarget,
  fmtBalance,
  fmtClock,
  fmtDuration,
  fromDateStr,
  formatTimeFinal,
  formatTimeTyping,
  isWorkingDay,
  monthRange,
  parseHM,
  sortTypes,
  summarize,
  toDateStr,
  validateEntry,
  weekRange,
  datesBetween,
  type Entry,
  type EntryType,
  type Settings,
} from './calc';
import * as db from './db';

// Update quietly, but never reload while a dialog is open (it would lose typed input).
const applyUpdate = registerSW({
  immediate: true,
  onNeedRefresh() {
    if (dialog.open) dialog.addEventListener('close', () => void applyUpdate(true), { once: true });
    else void applyUpdate(true);
  },
});

// ---------- state ----------

let data: db.Data;
let scope: 'week' | 'month' = 'week';
let anchor = toDateStr(new Date()); // any date inside the viewed period
let lastTypeId: string | undefined;

const app = document.getElementById('app')!;
const dialog = document.getElementById('dialog') as HTMLDialogElement;

const typeMap = () => new Map(data.types.map((t) => [t.id, t]));
const uid = () => crypto.randomUUID();

// ---------- tiny DOM helper ----------

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

// ---------- main view ----------

function render(): void {
  const types = typeMap();
  const today = toDateStr(new Date());
  const range = scope === 'week' ? weekRange(anchor) : monthRange(anchor);
  const sum = summarize(range.from, range.to, data.entries, types, data.settings, today);

  const label =
    scope === 'week'
      ? `${fmtDate(range.from)} – ${fmtDate(range.to)}`
      : fromDateStr(anchor).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  const step = (dir: number) => {
    anchor = scope === 'week' ? addDays(anchor, 7 * dir) : shiftMonth(anchor, dir);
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
      h('button', { 'aria-pressed': scope === 'week', onclick: () => ((scope = 'week'), render()) }, 'Week'),
      h('button', { 'aria-pressed': scope === 'month', onclick: () => ((scope = 'month'), render()) }, 'Month'),
      h('button', { onclick: () => step(-1), 'aria-label': 'Previous' }, '‹'),
      h('span', { class: 'label' }, label),
      h('button', { onclick: () => step(1), 'aria-label': 'Next' }, '›'),
      h('button', { onclick: () => ((anchor = today), render()) }, 'Today'),
    ),
    h(
      'div',
      { class: 'cards' },
      card('Worked', fmtDuration(sum.worked)),
      card('Credited', fmtDuration(sum.credited)),
      card('Target', fmtDuration(sum.target)),
      card('Balance', fmtBalance(sum.balance), sum.balance > 0 ? 'pos' : sum.balance < 0 ? 'neg' : ''),
    ),
    calendarGrid(range.from, range.to, today, types),
  );
}

function card(title: string, value: string, cls = ''): HTMLElement {
  return h('div', { class: 'card' }, h('small', {}, title), h('b', { class: cls }, value));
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
  const r = computeDay(date, data.entries, types, data.settings);
  const dayEntries = data.entries
    .filter((e) => e.date === date)
    .sort((a, b) => (a.start ?? -1) - (b.start ?? -1));

  const total = r.worked + r.credited;
  const d = fromDateStr(date);
  const wd = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const mo = d.toLocaleDateString('en-GB', { month: 'short' });

  return h(
    'section',
    { class: `day${date === today ? ' today' : ''}${isWorkingDay(date, data.settings) ? '' : ' off'}` },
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
          { class: 'entry', onclick: () => openEntry(e), title: 'Edit entry' },
          h('span', { class: 'when' }, when),
          h('span', { class: 'type' }, t?.name ?? '?'),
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

// ---------- time input mask: 700 -> 7:00 -> 07:00 ----------

function maskTime(input: HTMLInputElement): void {
  input.addEventListener('input', () => (input.value = formatTimeTyping(input.value)));
  input.addEventListener('blur', () => (input.value = formatTimeFinal(input.value)));
}

// ---------- dialog plumbing ----------

function showDialog(...children: Child[]): void {
  dialog.replaceChildren(...(children.filter(Boolean) as Node[]));
  if (!dialog.open) dialog.showModal();
}

const closeDialog = () => dialog.close();
// Close on backdrop click only if the press also started there (selecting text must not close it).
let pressedBackdrop = false;
dialog.addEventListener('mousedown', (ev) => (pressedBackdrop = ev.target === dialog));
dialog.addEventListener('click', (ev) => {
  if (ev.target === dialog && pressedBackdrop) dialog.close();
});

/** Run a storage write. On failure show the reason in `error` and return false; on success re-render. */
async function persist(fn: () => Promise<void>, error: HTMLElement): Promise<boolean> {
  try {
    await fn();
  } catch (err) {
    error.textContent = `Could not save: ${err instanceof Error ? err.message : String(err)}`;
    return false;
  }
  render();
  return true;
}

// ---------- entry dialog ----------

function openEntry(initial: Entry): void {
  const isNew = initial.id === '';
  const types = typeMap();
  const selectable = data.types.filter((t) => !t.archived || t.id === initial.typeId);
  const defaultType =
    initial.typeId || (selectable.some((t) => t.id === lastTypeId) ? lastTypeId! : (selectable.find((t) => !t.fullDay) ?? selectable[0])?.id) || '';

  const date = h('input', { type: 'date', value: initial.date }) as HTMLInputElement;
  const typeSel = h(
    'select',
    {},
    ...selectable.map((t) => h('option', { value: t.id, selected: t.id === defaultType }, t.name)),
  ) as HTMLSelectElement;
  const start = h('input', {
    type: 'text', inputmode: 'numeric', placeholder: 'HH:MM', maxlength: 5,
    value: initial.start !== undefined ? fmtClock(initial.start) : '',
  }) as HTMLInputElement;
  const end = h('input', {
    type: 'text', inputmode: 'numeric', placeholder: 'HH:MM', maxlength: 5,
    value: initial.end !== undefined ? fmtClock(initial.end) : '',
  }) as HTMLInputElement;
  maskTime(start);
  maskTime(end);
  const timesBox = h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Start'), start), h('div', {}, h('label', {}, 'End'), end));
  const error = h('div', { class: 'error', role: 'alert' });

  const syncTimes = () => {
    timesBox.hidden = types.get(typeSel.value)?.fullDay ?? false;
  };
  typeSel.addEventListener('change', syncTimes);
  syncTimes();

  const save = async () => {
    const type = types.get(typeSel.value);
    const candidate: Entry = { id: isNew ? uid() : initial.id, date: date.value, typeId: typeSel.value };
    if (type && !type.fullDay) {
      const s = parseHM(start.value);
      const e = parseHM(end.value);
      if (s === null || e === null) {
        error.textContent = 'Enter times as HH:MM (24-hour).';
        return;
      }
      candidate.start = s;
      candidate.end = e;
    }
    const msg = validateEntry(candidate, data.entries, types);
    if (msg) {
      error.textContent = msg;
      return;
    }
    const ok = await persist(async () => {
      await db.saveEntry(candidate);
      data.entries = [...data.entries.filter((x) => x.id !== candidate.id), candidate];
    }, error);
    if (!ok) return;
    lastTypeId = candidate.typeId;
    closeDialog();
  };

  for (const field of [date, typeSel, start, end]) {
    field.addEventListener('keydown', (ev) => {
      if ((ev as KeyboardEvent).key !== 'Enter') return;
      ev.preventDefault();
      start.dispatchEvent(new Event('blur')); // apply time formatting first
      end.dispatchEvent(new Event('blur'));
      void save();
    });
  }

  const remove = async () => {
    if (!confirm('Delete this entry?')) return;
    const ok = await persist(async () => {
      await db.deleteEntry(initial.id);
      data.entries = data.entries.filter((x) => x.id !== initial.id);
    }, error);
    if (ok) closeDialog();
  };

  showDialog(
    h('h2', {}, isNew ? 'Add entry' : 'Edit entry'),
    h('label', {}, 'Date'), date,
    h('label', {}, 'Type'), typeSel,
    timesBox,
    error,
    h(
      'div',
      { class: 'actions' },
      isNew ? null : h('button', { class: 'danger left', onclick: remove }, 'Delete'),
      h('button', { onclick: closeDialog }, 'Cancel'),
      h('button', { class: 'primary', onclick: save }, 'Save'),
    ),
  );
}

// ---------- settings dialog ----------

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function openSettings(): void {
  const s = data.settings;
  const textInput = (value: string) =>
    h('input', { type: 'text', inputmode: 'numeric', placeholder: 'H:MM', value }) as HTMLInputElement;
  const weekly = textInput(fmtDuration(s.weeklyTargetMin));
  const breakMin = textInput(fmtDuration(s.breakMin));
  const threshold = textInput(fmtDuration(s.breakThresholdMin));
  const days = WEEK_ORDER.map((d) => ({
    d,
    box: h('input', { type: 'checkbox', checked: s.workingDays.includes(d) }) as HTMLInputElement,
  }));
  const error = h('div', { class: 'error', role: 'alert' });

  const parse = (el: HTMLInputElement) => parseHM(el.value);

  const save = async () => {
    const w = parse(weekly), b = parse(breakMin), t = parse(threshold);
    const wd = days.filter((x) => x.box.checked).map((x) => x.d);
    if (w === null || b === null || t === null) {
      error.textContent = 'Use H:MM for all durations.';
      return;
    }
    if (wd.length === 0) {
      error.textContent = 'Select at least one working day.';
      return;
    }
    const next: Settings = { weeklyTargetMin: w, workingDays: wd, breakMin: b, breakThresholdMin: t };
    const ok = await persist(async () => {
      await db.saveSettings(next);
      data.settings = next;
    }, error);
    if (ok) closeDialog();
  };

  showDialog(
    h('h2', {}, 'Settings'),
    h('label', {}, 'Weekly target (H:MM)'), weekly,
    h('p', { class: 'muted' }, `Daily target: ${fmtDuration(dailyTarget(s))}`),
    h('label', {}, 'Working days'),
    h('div', {}, ...days.map(({ d, box }) => h('label', { class: 'check' }, box, DAY_NAMES[d]))),
    h('label', {}, 'Minimum break (H:MM)'), breakMin,
    h('label', {}, 'Apply break when a day has at least (H:MM)'), threshold,
    error,
    h(
      'div',
      { class: 'actions' },
      h('button', { onclick: closeDialog }, 'Cancel'),
      h('button', { class: 'primary', onclick: save }, 'Save'),
    ),
  );
}

// ---------- types dialog ----------

function openTypes(): void {
  const error = h('div', { class: 'error', role: 'alert' });
  const used = (id: string) => data.entries.some((e) => e.typeId === id);

  const rows = data.types.map((t) => {
    const name = h('input', { type: 'text', value: t.name }) as HTMLInputElement;
    name.addEventListener('change', async () => {
      const v = name.value.trim();
      if (!v) {
        name.value = t.name;
        return;
      }
      const ok = await persist(async () => {
        await db.saveType({ ...t, name: v });
        t.name = v;
      }, error);
      if (!ok) name.value = t.name;
    });
    const locked = used(t.id);
    const full = h('input', {
      type: 'checkbox', checked: t.fullDay, disabled: locked,
      title: locked ? 'Locked while entries use this type' : 'Full day: credits the daily target',
    }) as HTMLInputElement;
    full.addEventListener('change', async () => {
      const ok = await persist(async () => {
        await db.saveType({ ...t, fullDay: full.checked });
        t.fullDay = full.checked;
      }, error);
      if (!ok) full.checked = t.fullDay;
    });
    const arch = h('button', {
      class: 'small',
      onclick: async () => {
        const ok = await persist(async () => {
          await db.saveType({ ...t, archived: !t.archived });
          t.archived = !t.archived;
        }, error);
        if (ok) openTypes();
      },
    }, t.archived ? 'Unarchive' : 'Archive');
    const del = locked
      ? null
      : h('button', {
          class: 'small danger',
          onclick: async () => {
            const ok = await persist(async () => {
              await db.deleteType(t.id);
              data.types = data.types.filter((x) => x.id !== t.id);
            }, error);
            if (ok) openTypes();
          },
        }, 'Delete');
    return h('div', { class: 'type-row' }, name, h('label', { class: 'check' }, full, 'Full day'), arch, del);
  });

  const newName = h('input', { type: 'text', placeholder: 'New type name' }) as HTMLInputElement;
  const newFull = h('input', { type: 'checkbox' }) as HTMLInputElement;
  const add = async () => {
    const v = newName.value.trim();
    if (!v) {
      error.textContent = 'Enter a name.';
      return;
    }
    if (data.types.some((t) => t.name.toLowerCase() === v.toLowerCase())) {
      error.textContent = 'A type with this name already exists.';
      return;
    }
    const t: EntryType = { id: uid(), name: v, fullDay: newFull.checked, archived: false, order: Math.max(-1, ...data.types.map((x) => x.order ?? 0)) + 1 };
    const ok = await persist(async () => {
      await db.saveType(t);
      data.types.push(t);
    }, error);
    if (ok) openTypes();
  };

  showDialog(
    h('h2', {}, 'Types'),
    h('p', { class: 'muted' }, 'Types with entries can be renamed or archived, not deleted.'),
    ...rows,
    h('div', { class: 'type-row' }, newName, h('label', { class: 'check' }, newFull, 'Full day'), h('button', { class: 'small primary', onclick: add }, 'Add')),
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close')),
  );
}

// ---------- backup dialog ----------

function openBackup(): void {
  const error = h('div', { class: 'error', role: 'alert' });
  const file = h('input', { type: 'file', accept: 'application/json,.json' }) as HTMLInputElement;

  const exportFile = () => {
    const blob = new Blob([db.exportJson(data)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `time-management-${toDateStr(new Date())}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const parsed = db.parseImport(await f.text());
      if (!confirm(`Replace ALL current data with this backup (${parsed.entries.length} entries)? This cannot be undone.`)) {
        file.value = '';
        return;
      }
      await db.replaceAll(parsed);
      data = { ...parsed, types: sortTypes(parsed.types) };
      render();
      closeDialog();
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'Import failed.';
      file.value = '';
    }
  });

  showDialog(
    h('h2', {}, 'Backup'),
    h('p', { class: 'muted' }, 'Data is stored only in this browser. Export regularly.'),
    h('button', { onclick: exportFile }, 'Export JSON'),
    h('label', {}, 'Import JSON (replaces everything)'),
    file,
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close')),
  );
}

// ---------- boot ----------

async function boot(): Promise<void> {
  try {
    db.requestPersistence();
    data = await db.loadAll();
  } catch (err) {
    app.replaceChildren(
      h('p', { class: 'error', role: 'alert' }, `Could not open local storage: ${err instanceof Error ? err.message : String(err)}`),
    );
    return;
  }
  render();
  // Keep several tabs in sync, and refresh "today" when the app is brought back to the front.
  db.onExternalChange(async () => {
    data = await db.loadAll();
    render();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
}

void boot();
