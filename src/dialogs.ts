import {
  dailyTarget,
  startMinuteAgo,
  type Adjustment,
  fmtBalance,
  fmtClock,
  fmtDuration,
  NOTE_MAX,
  parseDuration,
  parseHM,
  runningEntry,
  sortTypes,
  toDateStr,
  typeColor,
  validateEntry,
  type Entry,
  type EntryType,
  type Settings,
} from './calc';
import * as db from './db';
import { getBackupEvery, markBackup, setBackupEvery } from './device';
import { startRunning } from './timer';
import { closeDialog, h, maskTime, showDialog, toast } from './dom';
import { state, typeMap } from './state';

const uid = () => crypto.randomUUID();

/** Date input plus the same date spelled out ("Wed 9 December 2026"): the picker's own format follows the browser locale and can read as day/month or month/day. */
function dateField(value: string): { input: HTMLInputElement; help: HTMLElement } {
  const input = h('input', { type: 'date', value }) as HTMLInputElement;
  const help = h('small', { class: 'muted' });
  const sync = () => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(input.value) ? new Date(`${input.value}T12:00`) : null;
    help.textContent = d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  };
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
  sync();
  return { input, help };
}

/** H:MM text field with the same typing mask as clock times (the numeric phone keyboard has no colon): 230 -> 2:30. */
function durationInput(value = ''): HTMLInputElement {
  const el = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'H:MM', maxlength: 5, value }) as HTMLInputElement;
  maskTime(el);
  return el;
}

/** Run a storage write. On failure show the reason in `error` and return false; on success re-render. */
export async function commit(fn: () => Promise<void>, error: HTMLElement): Promise<boolean> {
  try {
    await fn();
  } catch (err) {
    error.textContent = `Could not save: ${err instanceof Error ? err.message : String(err)}`;
    return false;
  }
  state.render();
  return true;
}

/** Toast with an Undo that runs `restore` and redraws. */
function undoable(message: string, restore: () => Promise<void>): void {
  toast(message, 'Undo', async () => {
    try {
      await restore();
      state.render();
    } catch (err) {
      toast(`Could not restore: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}

// ---------- entry dialog ----------

export function openEntry(initial: Entry): void {
  const isNew = initial.id === '';
  const types = typeMap();
  const selectable = state.data.types.filter((t) => !t.archived || t.id === initial.typeId);
  const defaultType =
    initial.typeId || (selectable.some((t) => t.id === state.lastTypeId) ? state.lastTypeId! : (selectable.find((t) => !t.fullDay) ?? selectable[0])?.id) || '';

  const { input: date, help: dateHelp } = dateField(initial.date);
  const typeSel = h(
    'select',
    {},
    ...selectable.map((t) => h('option', { value: t.id, selected: t.id === defaultType }, t.name)),
  ) as HTMLSelectElement;
  // Touch screens get the native time picker (wheel), so no keyboard is needed; other screens keep the typed HH:MM mask.
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const timeInput = (minutes: number | undefined) =>
    h(
      'input',
      touch
        ? { type: 'time', step: 60, value: minutes !== undefined ? fmtClock(minutes) : '' }
        : { type: 'text', inputmode: 'numeric', placeholder: 'HH:MM', maxlength: 5, value: minutes !== undefined ? fmtClock(minutes) : '' },
    ) as HTMLInputElement;
  const start = timeInput(initial.start);
  const end = timeInput(initial.end);
  const note = h('input', { type: 'text', maxlength: NOTE_MAX, placeholder: 'Optional', value: initial.note ?? '' }) as HTMLInputElement;
  if (!touch) {
    maskTime(start);
    maskTime(end);
  }
  const timesBox = h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Start'), start), h('div', {}, h('label', {}, 'End (empty = running)'), end));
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
      const e = end.value.trim() === '' ? undefined : parseHM(end.value); // empty end = still running
      if (s === null || e === null) {
        error.textContent = 'Enter times as HH:MM (24-hour).';
        return;
      }
      candidate.start = s;
      if (e !== undefined) candidate.end = e;
    }
    if (note.value.trim()) candidate.note = note.value.trim();
    const msg = validateEntry(candidate, state.data.entries, types);
    if (msg) {
      error.textContent = msg;
      return;
    }
    const ok = await commit(async () => {
      await db.saveEntry(candidate);
      state.data.entries = [...state.data.entries.filter((x) => x.id !== candidate.id), candidate];
    }, error);
    if (!ok) return;
    state.lastTypeId = candidate.typeId;
    closeDialog();
  };

  for (const field of [date, typeSel, start, end, note]) {
    field.addEventListener('keydown', (ev) => {
      if ((ev as KeyboardEvent).key !== 'Enter') return;
      ev.preventDefault();
      start.dispatchEvent(new Event('blur')); // apply time formatting first
      end.dispatchEvent(new Event('blur'));
      void save();
    });
  }

  const remove = async () => {
    const ok = await commit(async () => {
      await db.deleteEntry(initial.id);
      state.data.entries = state.data.entries.filter((x) => x.id !== initial.id);
    }, error);
    if (!ok) return;
    closeDialog();
    toast('Entry deleted.', 'Undo', async () => {
      try {
        await db.saveEntry(initial);
        state.data.entries = [...state.data.entries, initial];
        state.render();
      } catch (err) {
        toast(`Could not restore: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
  };

  showDialog(
    h('h2', {}, isNew ? 'Add entry' : 'Edit entry'),
    h('label', {}, 'Date'), date, dateHelp,
    h('label', {}, 'Type'), typeSel,
    timesBox,
    h('label', {}, 'Note'), note,
    // shortcut: shown on every new entry on non-touch screens, never dismissed; add a seen flag if it gets noisy
    isNew && !touch ? h('p', { class: 'muted hint' }, 'Tip: type a type\'s first letter (v = Vacation) and press Enter to save. 730 becomes 07:30.') : null,
    error,
    h(
      'div',
      { class: 'actions' },
      isNew ? null : h('button', { class: 'danger left', onclick: remove }, 'Delete'),
      h('button', { onclick: closeDialog }, 'Cancel'),
      h('button', { class: 'primary', onclick: save }, 'Save'),
    ),
  );
  // New entry: start on the type so "v" + Enter (native type-ahead) saves a Vacation entry.
  if (isNew) typeSel.focus();
}

// ---------- settings dialog ----------

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function openSettings(): void {
  const s = state.data.settings;
  const textInput = (value: string) => durationInput(value);
  const weekly = textInput(fmtDuration(s.weeklyTargetMin));
  const breakMin = textInput(fmtDuration(s.breakMin));
  const threshold = textInput(fmtDuration(s.breakThresholdMin));
  const vacation = h('input', { type: 'number', min: 0, max: 366, step: 1, value: s.vacationDays }) as HTMLInputElement;
  const holidays = h('input', { type: 'checkbox', checked: s.publicHolidays }) as HTMLInputElement;
  const alertAfter = textInput(fmtDuration(s.runningAlertMin));
  const days = WEEK_ORDER.map((d) => ({
    d,
    box: h('input', { type: 'checkbox', checked: s.workingDays.includes(d) }) as HTMLInputElement,
  }));
  const error = h('div', { class: 'error', role: 'alert' });

  const parse = (el: HTMLInputElement) => parseDuration(el.value);

  const save = async () => {
    const w = parse(weekly), b = parse(breakMin), t = parse(threshold), a = parse(alertAfter);
    const wd = days.filter((x) => x.box.checked).map((x) => x.d);
    if (w === null || b === null || t === null || a === null) {
      error.textContent = 'Use H:MM for all durations.';
      return;
    }
    if (wd.length === 0) {
      error.textContent = 'Select at least one working day.';
      return;
    }
    const v = Number(vacation.value);
    if (vacation.value.trim() === '' || !Number.isInteger(v) || v < 0 || v > 366) {
      error.textContent = 'Vacation days must be a whole number from 0 to 366.';
      return;
    }
    const next: Settings = { weeklyTargetMin: w, workingDays: wd, breakMin: b, breakThresholdMin: t, vacationDays: v, publicHolidays: holidays.checked, runningAlertMin: a };
    const ok = await commit(async () => {
      await db.saveSettings(next);
      state.data.settings = next;
    }, error);
    if (ok) {
      closeDialog();
      if (a > 0 && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission();
    }
  };

  showDialog(
    h('h2', {}, 'Settings'),
    h('h3', {}, 'Week'),
    h('label', {}, 'Weekly target (H:MM)'), weekly,
    h('p', { class: 'muted' }, `Daily target: ${fmtDuration(dailyTarget(s))}`),
    h('label', {}, 'Working days'),
    h('div', {}, ...days.map(({ d, box }) => h('label', { class: 'check' }, box, DAY_NAMES[d]))),
    h('label', { class: 'check' }, holidays, 'Public holidays in North Rhine-Westphalia (Germany) have no target'),
    h('h3', {}, 'Break'),
    h('label', {}, 'Minimum break (H:MM)'), breakMin,
    h('label', {}, 'Apply break when a day has at least (H:MM)'), threshold,
    h('h3', {}, 'Vacation and alerts'),
    h('label', {}, 'Vacation days per year (0 = no counter)'), vacation,
    h('label', {}, 'Warn when an entry runs longer than (H:MM, 0:00 = off)'), alertAfter,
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

export function openTypes(): void {
  const error = h('div', { class: 'error', role: 'alert' });
  const used = (id: string) => state.data.entries.some((e) => e.typeId === id);

  const rows = state.data.types.map((t) => {
    const name = h('input', { type: 'text', value: t.name }) as HTMLInputElement;
    name.addEventListener('change', async () => {
      const v = name.value.trim();
      if (!v) {
        name.value = t.name;
        return;
      }
      const ok = await commit(async () => {
        await db.saveType({ ...t, name: v });
        t.name = v;
      }, error);
      if (!ok) name.value = t.name;
    });
    const color = h('input', { type: 'color', value: typeColor(t), title: 'Colour', 'aria-label': `Colour of ${t.name}` }) as HTMLInputElement;
    color.addEventListener('change', async () => {
      const ok = await commit(async () => {
        await db.saveType({ ...t, color: color.value });
        t.color = color.value;
      }, error);
      if (!ok) color.value = typeColor(t);
    });
    const locked = used(t.id);
    const full = h('input', {
      type: 'checkbox', checked: t.fullDay, disabled: locked,
      title: locked ? 'Locked while entries use this type' : 'Full day: credits the daily target',
    }) as HTMLInputElement;
    full.addEventListener('change', async () => {
      const ok = await commit(async () => {
        await db.saveType({ ...t, fullDay: full.checked });
        t.fullDay = full.checked;
      }, error);
      if (!ok) full.checked = t.fullDay;
    });
    const arch = h('button', {
      class: 'small',
      onclick: async () => {
        const ok = await commit(async () => {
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
            const ok = await commit(async () => {
              await db.deleteType(t.id);
              state.data.types = state.data.types.filter((x) => x.id !== t.id);
            }, error);
            if (!ok) return;
            openTypes();
            undoable('Type deleted.', async () => {
              await db.saveType(t);
              state.data.types = sortTypes([...state.data.types, t]);
            });
          },
        }, 'Delete');
    return h('div', { class: 'type-row' }, color, name, h('label', { class: 'check' }, full, 'Full day'), arch, del);
  });

  const newName = h('input', { type: 'text', placeholder: 'New type name' }) as HTMLInputElement;
  const newFull = h('input', { type: 'checkbox' }) as HTMLInputElement;
  const newColor = h('input', { type: 'color', value: '#2563eb', title: 'Colour', 'aria-label': 'Colour of new type' }) as HTMLInputElement;
  const add = async () => {
    const v = newName.value.trim();
    if (!v) {
      error.textContent = 'Enter a name.';
      return;
    }
    if (state.data.types.some((t) => t.name.toLowerCase() === v.toLowerCase())) {
      error.textContent = 'A type with this name already exists.';
      return;
    }
    const t: EntryType = { id: uid(), name: v, fullDay: newFull.checked, archived: false, color: newColor.value, order: Math.max(-1, ...state.data.types.map((x) => x.order ?? 0)) + 1 };
    const ok = await commit(async () => {
      await db.saveType(t);
      state.data.types.push(t);
    }, error);
    if (ok) openTypes();
  };

  showDialog(
    h('h2', {}, 'Types'),
    h('p', { class: 'muted' }, 'Types with entries can be renamed or archived, not deleted.'),
    ...rows,
    h('div', { class: 'type-row' }, newColor, newName, h('label', { class: 'check' }, newFull, 'Full day'), h('button', { class: 'small primary', onclick: add }, 'Add')),
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close')),
  );
}

// ---------- backup dialog ----------

export function openBackup(): void {
  const error = h('div', { class: 'error', role: 'alert' });
  const file = h('input', { type: 'file', accept: 'application/json,.json' }) as HTMLInputElement;
  const storage = h('p', { class: 'muted' });
  void db.isPersisted().then((p) => {
    storage.textContent = p
      ? 'Storage is protected: the browser will not clear it automatically.'
      : 'Storage is not protected: the browser may clear it when space runs low.';
  });

  const download = (text: string, mime: string, ext: string) => {
    const blob = new Blob([text], { type: mime });
    const a = h('a', { href: URL.createObjectURL(blob), download: `time-management-${toDateStr(new Date())}.${ext}` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const exportFile = () => {
    download(db.exportJson(state.data), 'application/json', 'json');
    markBackup();
    state.render();
  };
  const every = h('input', { type: 'number', min: 0, max: 365, step: 1, value: getBackupEvery() }) as HTMLInputElement;
  every.addEventListener('change', () => {
    const n = Number(every.value);
    if (every.value.trim() === '' || !Number.isInteger(n) || n < 0 || n > 365) {
      error.textContent = 'Reminder days must be a whole number from 0 to 365.';
      every.value = String(getBackupEvery());
      return;
    }
    error.textContent = '';
    setBackupEvery(n);
    state.render();
  });
  const exportCsv = () => download(db.exportCsv(state.data), 'text/csv', 'csv');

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
      state.data = { ...parsed, types: sortTypes(parsed.types) };
      state.render();
      closeDialog();
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : 'Import failed.';
      file.value = '';
    }
  });

  showDialog(
    h('h2', {}, 'Backup'),
    h('p', { class: 'muted' }, 'Data is stored only in this browser. Export regularly.'),
    storage,
    h('button', { onclick: exportFile }, 'Export JSON'),
    h('button', { onclick: exportCsv }, 'Export CSV (read-only, for spreadsheets)'),
    h('label', {}, 'Remind me to export every (days, 0 = never; this device only)'),
    every,
    h('label', {}, 'Import JSON (replaces everything)'),
    file,
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close')),
  );
}

// ---------- start at an earlier time ----------

/** Start a running entry for today at a time in the past (forgot to press Start). */
export function openStartAt(): void {
  const now = new Date();
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const time = h(
    'input',
    touch
      ? { type: 'time', step: 60, value: fmtClock(startMinuteAgo(now, 0)) }
      : { type: 'text', inputmode: 'numeric', placeholder: 'HH:MM', maxlength: 5, value: fmtClock(startMinuteAgo(now, 0)) },
  ) as HTMLInputElement;
  if (!touch) maskTime(time);
  const error = h('div', { class: 'error', role: 'alert' });

  const save = async () => {
    time.dispatchEvent(new Event('blur'));
    const m = parseHM(time.value);
    const n = new Date();
    if (m === null) {
      error.textContent = 'Enter the time as HH:MM (24-hour).';
      return;
    }
    if (m > n.getHours() * 60 + n.getMinutes()) {
      error.textContent = 'The start cannot be in the future.';
      return;
    }
    if (await startRunning(m)) closeDialog();
  };
  time.addEventListener('keydown', (ev) => {
    if ((ev as KeyboardEvent).key !== 'Enter') return;
    ev.preventDefault();
    void save();
  });

  showDialog(
    h('h2', {}, 'Start earlier'),
    h('p', { class: 'muted' }, 'Start a running entry today at a time in the past.'),
    h('div', { class: 'row' }, ...[5, 10, 15, 30, 60].map((n) => h('button', { class: 'small', onclick: () => (time.value = fmtClock(startMinuteAgo(new Date(), n))) }, `${n} min ago`))),
    h('label', {}, 'Start'),
    time,
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Cancel'), h('button', { class: 'primary', onclick: save }, 'Start')),
  );
}

// ---------- balance corrections ----------

export function openAdjustments(): void {
  const error = h('div', { class: 'error', role: 'alert' });
  const list = [...state.data.adjustments].sort((a, b) => b.date.localeCompare(a.date));

  const rows = list.map((a) =>
    h(
      'div',
      { class: 'type-row' },
      h('span', {}, a.date),
      h('b', { class: a.minutes > 0 ? 'pos' : 'neg' }, fmtBalance(a.minutes)),
      h('span', { class: 'muted' }, a.note ?? ''),
      h(
        'button',
        {
          class: 'small danger',
          onclick: async () => {
            const ok = await commit(async () => {
              await db.deleteAdjustment(a.id);
              state.data.adjustments = state.data.adjustments.filter((x) => x.id !== a.id);
            }, error);
            if (!ok) return;
            openAdjustments();
            undoable('Correction deleted.', async () => {
              await db.saveAdjustment(a);
              state.data.adjustments = [...state.data.adjustments, a];
            });
          },
        },
        'Delete',
      ),
    ),
  );

  const { input: date, help: dateHelp } = dateField(toDateStr(new Date()));
  const kind = h('select', {}, h('option', { value: '1' }, 'Add to balance (e.g. opening balance)'), h('option', { value: '-1' }, 'Deduct from balance (e.g. overtime payout)')) as HTMLSelectElement;
  const amount = durationInput();
  const note = h('input', { type: 'text', maxlength: NOTE_MAX, placeholder: 'Optional' }) as HTMLInputElement;

  const add = async () => {
    amount.dispatchEvent(new Event('blur')); // apply time formatting first
    const m = parseDuration(amount.value);
    if (m === null || m === 0) {
      error.textContent = 'Enter the amount as H:MM, more than 0:00.';
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) {
      error.textContent = 'Choose a date.';
      return;
    }
    const a: Adjustment = { id: uid(), date: date.value, minutes: m * Number(kind.value), ...(note.value.trim() ? { note: note.value.trim() } : {}) };
    const ok = await commit(async () => {
      await db.saveAdjustment(a);
      state.data.adjustments = [...state.data.adjustments, a];
    }, error);
    if (ok) openAdjustments();
  };
  for (const f of [date, kind, amount, note]) {
    f.addEventListener('keydown', (ev) => {
      if ((ev as KeyboardEvent).key !== 'Enter') return;
      ev.preventDefault();
      void add();
    });
  }

  showDialog(
    h('h2', {}, 'Balance corrections'),
    h('p', { class: 'muted' }, 'Manual changes to the balance. They are counted from their date on and change carry-over and total balance.'),
    ...(rows.length ? rows : [h('p', { class: 'muted' }, 'None yet.')]),
    h('label', {}, 'Date'), date, dateHelp,
    h('label', {}, 'Kind'), kind,
    h('label', {}, 'Amount (H:MM)'), amount,
    h('label', {}, 'Note'), note,
    error,
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close'), h('button', { class: 'primary', onclick: add }, 'Add')),
  );
}

// ---------- menu (the infrequent actions) ----------

export function openMenu(): void {
  const go = (open: () => void) => () => open();
  showDialog(
    h('h2', {}, 'More'),
    h('div', { class: 'menu' },
      runningEntry(state.data.entries, typeMap()) ? null : h('button', { onclick: go(openStartAt) }, 'Start earlier', h('small', {}, 'Start a running entry at a past time')),
      h('button', { onclick: go(openAdjustments) }, 'Corrections', h('small', {}, 'Opening balance, payouts')),
      h('button', { onclick: go(openSettings) }, 'Settings', h('small', {}, 'Targets, break rule, alerts')),
      h('button', { onclick: go(openTypes) }, 'Types', h('small', {}, 'Add, rename, recolour, archive')),
      h('button', { onclick: go(openBackup) }, 'Backup', h('small', {}, 'Export, import, reminders')),
    ),
    h('div', { class: 'actions' }, h('button', { onclick: closeDialog }, 'Close')),
  );
}
