import { isHexColor, DEFAULT_SETTINGS, type Adjustment, DEFAULT_TYPES, NOTE_MAX, fmtClock, PAUSE_TYPE_ID, sortTypes, validateEntry, type Entry, type EntryType, type Settings } from './calc';

const DB_NAME = 'time-management';
const EXPORT_VERSION = 1;

export interface Data {
  entries: Entry[];
  types: EntryType[];
  settings: Settings;
  adjustments: Adjustment[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Version 1 had entries, types and meta; version 2 adds adjustments.
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('types')) db.createObjectStore('types', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('adjustments')) db.createObjectStore('adjustments', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function getAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => resolve(r.result as T[]);
    r.onerror = () => reject(r.error);
  });
}

function getKey<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).get(key);
    r.onsuccess = () => resolve(r.result as T | undefined);
    r.onerror = () => reject(r.error);
  });
}

export async function loadAll(): Promise<Data> {
  const db = await open();
  let types = await getAll<EntryType>(db, 'types');
  if (types.length === 0) {
    types = DEFAULT_TYPES.map((t) => ({ ...t }));
    const tx = db.transaction('types', 'readwrite');
    types.forEach((t) => tx.objectStore('types').put(t));
    await done(tx);
  }
  // Databases created before the Pause type existed get it added (archive it to hide it).
  if (!types.some((t) => t.id === PAUSE_TYPE_ID)) {
    const pause: EntryType = { id: PAUSE_TYPE_ID, name: 'Pause', fullDay: false, archived: false, order: Math.max(-1, ...types.map((t) => t.order ?? 0)) + 1 };
    const tx = db.transaction('types', 'readwrite');
    tx.objectStore('types').put(pause);
    await done(tx);
    types.push(pause);
  }
  const entries = await getAll<Entry>(db, 'entries');
  const adjustments = await getAll<Adjustment>(db, 'adjustments');
  const stored = await getKey<Settings>(db, 'meta', 'settings');
  db.close();
  types = sortTypes(types);
  return { entries, types, adjustments, settings: { ...DEFAULT_SETTINGS, ...stored } };
}

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('time-management');

/** Call `cb` when another tab of this app changed the data. */
export function onExternalChange(cb: () => void): void {
  if (channel) channel.onmessage = cb;
}

async function write(fn: (tx: IDBTransaction) => void, stores: string[]): Promise<void> {
  const db = await open();
  try {
    const tx = db.transaction(stores, 'readwrite');
    fn(tx);
    await done(tx);
  } finally {
    db.close();
  }
  channel?.postMessage('changed');
}

export const saveEntry = (e: Entry) => write((tx) => tx.objectStore('entries').put(e), ['entries']);
export const deleteEntry = (id: string) => write((tx) => tx.objectStore('entries').delete(id), ['entries']);
export const saveType = (t: EntryType) => write((tx) => tx.objectStore('types').put(t), ['types']);
export const deleteType = (id: string) => write((tx) => tx.objectStore('types').delete(id), ['types']);
export const saveAdjustment = (a: Adjustment) => write((tx) => tx.objectStore('adjustments').put(a), ['adjustments']);
export const deleteAdjustment = (id: string) => write((tx) => tx.objectStore('adjustments').delete(id), ['adjustments']);
export const saveSettings = (s: Settings) => write((tx) => tx.objectStore('meta').put(s, 'settings'), ['meta']);

// ---------- backup ----------

export function exportJson(d: Data): string {
  return JSON.stringify({ version: EXPORT_VERSION, ...d }, null, 2);
}

/** One CSV field: quoted if needed; a leading = + - @ is defused so spreadsheets do not run it as a formula. */
const csvField = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** All entries as CSV (date, type, start, end, note), oldest first. Full-day and running entries leave times empty. */
export function exportCsv(d: Data): string {
  const names = new Map(d.types.map((t) => [t.id, t.name]));
  const rows = [...d.entries]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1))
    .map((e) =>
      [
        e.date,
        names.get(e.typeId) ?? e.typeId,
        e.start === undefined ? '' : fmtClock(e.start),
        e.end === undefined ? '' : fmtClock(e.end),
        e.note ?? '',
      ]
        .map(csvField)
        .join(','),
    );
  return ['date,type,start,end,note', ...rows].join('\r\n') + '\r\n';
}

const isMinutes = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Parse and validate a backup file. Throws on anything the app could not render. */
export function parseImport(text: string): Data {
  let o: any;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (o?.version !== EXPORT_VERSION) throw new Error('Unsupported backup version.');
  if (!Array.isArray(o.entries) || !Array.isArray(o.types) || typeof o.settings !== 'object' || !o.settings) {
    throw new Error('Backup file is malformed.');
  }

  const types = new Map<string, EntryType>();
  for (const t of o.types) {
    if (typeof t?.id !== 'string' || typeof t.name !== 'string' || typeof t.fullDay !== 'boolean' || types.has(t.id)) {
      throw new Error('Backup contains an invalid type.');
    }
    types.set(t.id, { id: t.id, name: t.name, fullDay: t.fullDay, archived: t.archived === true, order: t.order, ...(isHexColor(t.color) ? { color: t.color } : {}) });
  }

  const settings: Settings = { ...DEFAULT_SETTINGS, ...o.settings };
  const wd = settings.workingDays;
  if (
    !isMinutes(settings.vacationDays) || settings.vacationDays > 366 || typeof settings.publicHolidays !== 'boolean' ||
    !isMinutes(settings.runningAlertMin) ||
    !isMinutes(settings.weeklyTargetMin) || !isMinutes(settings.breakMin) || !isMinutes(settings.breakThresholdMin) ||
    !Array.isArray(wd) || wd.length === 0 || !wd.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  ) {
    throw new Error('Backup contains invalid settings.');
  }

  const accepted: Entry[] = [];
  const ids = new Set<string>();
  for (const e of o.entries) {
    const type = types.get(e?.typeId);
    if (typeof e?.id !== 'string' || ids.has(e.id) || typeof e.date !== 'string' || !type) {
      throw new Error('Backup contains an invalid entry.');
    }
    const entry: Entry = { id: e.id, date: e.date, typeId: e.typeId };
    if (e.note !== undefined) {
      if (typeof e.note !== 'string' || e.note.length > NOTE_MAX) throw new Error('Backup contains an invalid note.');
      if (e.note) entry.note = e.note;
    }
    if (!type.fullDay) {
      if (!isMinutes(e.start) || (e.end !== undefined && (!isMinutes(e.end) || e.end > 24 * 60))) {
        throw new Error('Backup contains an entry with bad times.');
      }
      entry.start = e.start;
      if (e.end !== undefined) entry.end = e.end;
    }
    const problem = validateEntry(entry, accepted, types);
    if (problem) throw new Error(`Backup entry on ${e.date}: ${problem}`);
    ids.add(entry.id);
    accepted.push(entry);
  }

  // Older backups have no adjustments.
  const adjustments: Adjustment[] = [];
  const adjIds = new Set<string>();
  if (o.adjustments !== undefined && !Array.isArray(o.adjustments)) throw new Error('Backup contains an invalid adjustment.');
  for (const a of o.adjustments ?? []) {
    if (
      typeof a?.id !== 'string' || adjIds.has(a.id) || typeof a.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.date) ||
      !Number.isInteger(a.minutes) || a.minutes === 0 || Math.abs(a.minutes) > 1000 * 60 ||
      (a.note !== undefined && (typeof a.note !== 'string' || a.note.length > NOTE_MAX))
    ) {
      throw new Error('Backup contains an invalid adjustment.');
    }
    adjIds.add(a.id);
    adjustments.push({ id: a.id, date: a.date, minutes: a.minutes, ...(a.note ? { note: a.note } : {}) });
  }
  return { entries: accepted, types: [...types.values()], settings, adjustments };
}

export async function replaceAll(d: Data): Promise<void> {
  await write(
    (tx) => {
      for (const s of ['entries', 'types', 'adjustments'] as const) tx.objectStore(s).clear();
      d.entries.forEach((e) => tx.objectStore('entries').put(e));
      d.types.forEach((t) => tx.objectStore('types').put(t));
      d.adjustments.forEach((a) => tx.objectStore('adjustments').put(a));
      tx.objectStore('meta').put(d.settings, 'settings');
    },
    ['entries', 'types', 'adjustments', 'meta'],
  );
}

/** Ask the browser not to evict our data. Resolves to whether storage is now protected. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || (await navigator.storage.persist());
}

export async function isPersisted(): Promise<boolean> {
  return (await navigator.storage?.persisted?.()) ?? false;
}
