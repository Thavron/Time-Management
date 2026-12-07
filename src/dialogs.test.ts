// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, DEFAULT_TYPES } from './calc';

vi.mock('./db', () => ({
  saveEntry: vi.fn(async () => {}),
  saveSettings: vi.fn(async () => {}),
  deleteEntry: vi.fn(async () => {}),
  isPersisted: vi.fn(async () => false),
  saveAdjustment: vi.fn(async () => {}),
  deleteAdjustment: vi.fn(async () => {}),
  exportJson: vi.fn(() => '{}'),
  exportCsv: vi.fn(() => ''),
}));

import * as db from './db';
let openEntry: typeof import('./dialogs').openEntry;
let openSettings: typeof import('./dialogs').openSettings;
let openBackup: typeof import('./dialogs').openBackup;
let openStartAt: typeof import('./dialogs').openStartAt;
let openAdjustments: typeof import('./dialogs').openAdjustments;
let state: typeof import('./state').state;

const entry = { id: 'e1', date: '2026-12-07', typeId: 'office', start: 480, end: 990 };
const click = (label: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  document.body.innerHTML = '<dialog id="dialog"></dialog>';
  const d = document.getElementById('dialog') as HTMLDialogElement;
  d.showModal = () => d.setAttribute('open', '');
  d.close = () => d.removeAttribute('open');
  ({ openEntry, openBackup, openSettings, openStartAt, openAdjustments } = await import('./dialogs'));
  ({ state } = await import('./state'));
});

beforeEach(() => {
  vi.clearAllMocks();
  document.getElementById('toast')?.remove();
  state.data = { entries: [{ ...entry }], types: DEFAULT_TYPES.map((t) => ({ ...t })), settings: DEFAULT_SETTINGS, adjustments: [] };
  state.render = vi.fn();
  state.lastTypeId = undefined;
});

describe('delete entry', () => {
  it('deletes without a confirm and offers Undo that restores it', async () => {
    openEntry(entry);
    click('Delete');
    await tick();
    expect(db.deleteEntry).toHaveBeenCalledWith('e1');
    expect(state.data.entries).toEqual([]);
    expect(document.getElementById('toast')?.textContent).toContain('Entry deleted');

    click('Undo');
    await tick();
    expect(db.saveEntry).toHaveBeenCalledWith(entry);
    expect(state.data.entries).toEqual([entry]);
    expect(document.getElementById('toast')).toBeNull();
  });

  it('shows no Undo and keeps the entry when the delete fails', async () => {
    vi.mocked(db.deleteEntry).mockRejectedValueOnce(new Error('disk full'));
    openEntry(entry);
    click('Delete');
    await tick();
    expect(state.data.entries).toEqual([entry]);
    expect(document.getElementById('toast')).toBeNull();
    expect(document.querySelector('.error')?.textContent).toContain('disk full');
  });
});

describe('quick type selection', () => {
  it('focuses the type on a new entry, so a letter plus Enter saves that type', async () => {
    openEntry({ id: '', date: '2026-12-08', typeId: '' });
    const sel = document.querySelector<HTMLSelectElement>('select')!;
    expect(document.activeElement).toBe(sel);
    sel.value = 'vacation'; // what the browser's type-ahead does when "v" is pressed
    sel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await tick();
    expect(db.saveEntry).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-08', typeId: 'vacation' }));
  });

  it('does not steal focus when editing an entry', () => {
    openEntry(entry);
    expect(document.activeElement).not.toBe(document.querySelector('select'));
  });
});

describe('time picker on touch screens', () => {
  it('uses native time inputs and saves their value', async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes('coarse') })) as typeof window.matchMedia;
    try {
      openEntry({ id: '', date: '2026-12-08', typeId: '' });
      const times = [...document.querySelectorAll<HTMLInputElement>('input[type="time"]')];
      expect(times).toHaveLength(2);
      times[0].value = '08:15';
      times[1].value = '16:45';
      click('Save');
      await tick();
      expect(db.saveEntry).toHaveBeenCalledWith(expect.objectContaining({ typeId: 'office', start: 495, end: 1005 }));
    } finally {
      delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });

  it('keeps typed text inputs otherwise', () => {
    openEntry({ id: '', date: '2026-12-08', typeId: '' });
    expect(document.querySelectorAll('input[type="time"]')).toHaveLength(0);
    expect(document.querySelector('input[placeholder="HH:MM"]')).not.toBeNull();
  });
});

describe('entry note', () => {
  it('saves a trimmed note and clears it when emptied', async () => {
    openEntry(entry);
    const note = document.querySelector<HTMLInputElement>('input[maxlength="200"]')!;
    note.value = '  client visit ';
    click('Save');
    await tick();
    expect(db.saveEntry).toHaveBeenLastCalledWith({ ...entry, note: 'client visit' });

    openEntry(state.data.entries[0]);
    const again = document.querySelector<HTMLInputElement>('input[maxlength="200"]')!;
    expect(again.value).toBe('client visit');
    again.value = '';
    click('Save');
    await tick();
    expect(db.saveEntry).toHaveBeenLastCalledWith(entry);
  });
});

describe('settings dialog', () => {
  it('saves the default settings with a vacation allowance (weekly target 39:00)', async () => {
    openSettings();
    document.querySelector<HTMLInputElement>('input[type="number"]')!.value = '25';
    click('Save');
    await tick();
    expect(document.querySelector('.error')?.textContent).toBe('');
    expect(db.saveSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, vacationDays: 25 });
    expect(state.data.settings.vacationDays).toBe(25);
  });

  it('saves the public-holiday switch', async () => {
    openSettings();
    const label = [...document.querySelectorAll('label.check')].find((l) => l.textContent?.includes('Public holidays'))!;
    label.querySelector<HTMLInputElement>('input')!.click();
    click('Save');
    await tick();
    expect(db.saveSettings).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, publicHolidays: !DEFAULT_SETTINGS.publicHolidays });
  });

  it('rejects a non-integer vacation allowance', async () => {
    openSettings();
    document.querySelector<HTMLInputElement>('input[type="number"]')!.value = '2.5';
    click('Save');
    await tick();
    expect(db.saveSettings).not.toHaveBeenCalled();
    expect(document.querySelector('.error')?.textContent).toContain('whole number');
  });
});

describe('backup dialog', () => {
  it('reports unprotected storage', async () => {
    openBackup();
    await tick();
    expect(document.querySelector('dialog')?.textContent).toContain('Storage is not protected');
  });
});

describe('start earlier', () => {
  it('starts a running entry at the typed time', async () => {
    state.data.entries = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 10, 0));
    try {
      openStartAt();
      const time = document.querySelector<HTMLInputElement>('input[placeholder="HH:MM"]')!;
      click('15 min ago');
      expect(time.value).toBe('09:45');
      click('Start');
      await vi.waitFor(() => expect(db.saveEntry).toHaveBeenCalled());
      expect(db.saveEntry).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-07', typeId: 'office', start: 9 * 60 + 45 }));
      expect(db.saveEntry).toHaveBeenCalledWith(expect.not.objectContaining({ end: expect.anything() }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a start in the future', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 7, 10, 0));
    try {
      openStartAt();
      document.querySelector<HTMLInputElement>('input[placeholder="HH:MM"]')!.value = '11:00';
      click('Start');
      await tick();
      expect(db.saveEntry).not.toHaveBeenCalled();
      expect(document.querySelector('.error')?.textContent).toContain('future');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('balance corrections dialog', () => {
  it('adds a deduction and deletes it again', async () => {
    openAdjustments();
    const sel = document.querySelector<HTMLSelectElement>('select')!;
    sel.value = '-1';
    document.querySelector<HTMLInputElement>('input[placeholder="H:MM"]')!.value = '2:30';
    click('Add');
    await tick();
    expect(db.saveAdjustment).toHaveBeenCalledWith(expect.objectContaining({ minutes: -150 }));
    expect(state.data.adjustments).toHaveLength(1);
    expect(document.querySelector('dialog')?.textContent).toContain('-2:30');

    click('Delete');
    await tick();
    expect(db.deleteAdjustment).toHaveBeenCalledWith(expect.any(String));
    expect(state.data.adjustments).toEqual([]);
  });

  it('masks the amount like a clock time, so digits alone are enough', async () => {
    openAdjustments();
    const amount = document.querySelector<HTMLInputElement>('input[placeholder="H:MM"]')!;
    amount.value = '230';
    amount.dispatchEvent(new Event('input'));
    expect(amount.value).toBe('2:30');
    click('Add');
    await tick();
    expect(db.saveAdjustment).toHaveBeenCalledWith(expect.objectContaining({ minutes: 150 }));
  });

  it('rejects a zero or malformed amount', async () => {
    openAdjustments();
    document.querySelector<HTMLInputElement>('input[placeholder="H:MM"]')!.value = '0:00';
    click('Add');
    await tick();
    expect(db.saveAdjustment).not.toHaveBeenCalled();
    expect(document.querySelector('.error')?.textContent).toContain('H:MM');
  });
});

describe('backup export marks the backup date', () => {
  it('stores today as the last backup and shows the reminder setting', () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    openBackup();
    expect(document.querySelector<HTMLInputElement>('input[type="number"]')!.value).toBe('14');
    click('Export JSON');
    expect(localStorage.getItem('lastBackup')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
