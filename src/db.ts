import { DEFAULT_SETTINGS, DEFAULT_TYPES, sortTypes, type Entry, type EntryType, type Settings } from './calc';

const DB_NAME = 'time-management';
const EXPORT_VERSION = 1;

export interface Data {
  entries: Entry[];
  types: EntryType[];
  settings: Settings;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('entries', { keyPath: 'id' });
      db.createObjectStore('types', { keyPath: 'id' });
      db.createObjectStore('meta');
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
  const entries = await getAll<Entry>(db, 'entries');
  const stored = await getKey<Settings>(db, 'meta', 'settings');
  db.close();
  types = sortTypes(types);
  return { entries, types, settings: { ...DEFAULT_SETTINGS, ...stored } };
}

async function write(fn: (tx: IDBTransaction) => void, stores: string[]): Promise<void> {
  const db = await open();
  const tx = db.transaction(stores, 'readwrite');
  fn(tx);
  await done(tx);
  db.close();
}

export const saveEntry = (e: Entry) => write((tx) => tx.objectStore('entries').put(e), ['entries']);
export const deleteEntry = (id: string) => write((tx) => tx.objectStore('entries').delete(id), ['entries']);
export const saveType = (t: EntryType) => write((tx) => tx.objectStore('types').put(t), ['types']);
export const deleteType = (id: string) => write((tx) => tx.objectStore('types').delete(id), ['types']);
export const saveSettings = (s: Settings) => write((tx) => tx.objectStore('meta').put(s, 'settings'), ['meta']);

// ---------- backup ----------

export function exportJson(d: Data): string {
  return JSON.stringify({ version: EXPORT_VERSION, ...d }, null, 2);
}

/** Parse and validate a backup file. Throws on malformed input. */
export function parseImport(text: string): Data {
  const o = JSON.parse(text);
  if (o?.version !== EXPORT_VERSION) throw new Error('Unsupported backup version.');
  if (!Array.isArray(o.entries) || !Array.isArray(o.types) || typeof o.settings !== 'object') {
    throw new Error('Backup file is malformed.');
  }
  const typeIds = new Set<string>(o.types.map((t: EntryType) => t.id));
  for (const e of o.entries as Entry[]) {
    if (!e.id || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !typeIds.has(e.typeId)) {
      throw new Error('Backup contains an invalid entry.');
    }
  }
  return { entries: o.entries, types: o.types, settings: { ...DEFAULT_SETTINGS, ...o.settings } };
}

export async function replaceAll(d: Data): Promise<void> {
  await write(
    (tx) => {
      for (const s of ['entries', 'types'] as const) tx.objectStore(s).clear();
      d.entries.forEach((e) => tx.objectStore('entries').put(e));
      d.types.forEach((t) => tx.objectStore('types').put(t));
      tx.objectStore('meta').put(d.settings, 'settings');
    },
    ['entries', 'types', 'meta'],
  );
}

export function requestPersistence(): void {
  void navigator.storage?.persist?.();
}
