// Settings that belong to this device only (localStorage), not to the backup.
import { toDateStr } from './calc';

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string): void => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked: the value lasts until reload only */
  }
};

export const BACKUP_EVERY_DEFAULT = 14;

/** Days between backup reminders; 0 = off. */
export function getBackupEvery(): number {
  const n = Number(get('backupEvery'));
  return get('backupEvery') !== null && Number.isInteger(n) && n >= 0 && n <= 365 ? n : BACKUP_EVERY_DEFAULT;
}
export const setBackupEvery = (n: number) => set('backupEvery', String(n));

/**
 * Date of the last JSON export. Before the first export it is the day this feature first ran,
 * so existing users get their first reminder one interval later, not at once.
 */
export function getLastBackup(today = toDateStr(new Date())): string {
  const v = get('lastBackup');
  if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  set('lastBackup', today);
  return today;
}
export const markBackup = (today = toDateStr(new Date())) => (set('lastBackup', today), set('backupSnooze', ''));

/** Hide the reminder until tomorrow. */
export const snoozeBackup = (today = toDateStr(new Date())) => set('backupSnooze', today);
export const isBackupSnoozed = (today = toDateStr(new Date())) => get('backupSnooze') === today;
