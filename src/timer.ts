import { runningEntry, toDateStr, validateEntry, type Entry } from './calc';
import * as db from './db';
import { toast } from './dom';
import { state, typeMap } from './state';

/** Create a running entry today from `startMin` (minutes since midnight) with the last used timed type. */
export async function startRunning(startMin: number): Promise<boolean> {
  const types = typeMap();
  const timed = state.data.types.filter((t) => !t.archived && !t.fullDay);
  const type = timed.find((t) => t.id === state.lastTypeId) ?? timed[0];
  const entry: Entry = { id: crypto.randomUUID(), date: toDateStr(new Date()), typeId: type?.id ?? '', start: startMin };
  return save(entry, types);
}

async function save(entry: Entry, types = typeMap()): Promise<boolean> {
  const err = validateEntry(entry, state.data.entries, types);
  if (err) return toast(err), false;
  try {
    await db.saveEntry(entry);
    state.data.entries = [...state.data.entries.filter((e) => e.id !== entry.id), entry];
  } catch (e) {
    return toast(`Could not save: ${e instanceof Error ? e.message : String(e)}`), false;
  }
  state.render();
  return true;
}

/** Start a timed entry now, or set the end of the running one to now. */
export async function toggleTimer(): Promise<void> {
  const types = typeMap();
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  const running = runningEntry(state.data.entries, types);
  if (!running) {
    await startRunning(minute);
    return;
  }
  if (running.date !== toDateStr(now)) return toast(`Running entry from ${running.date}: edit it to set the end.`);
  await save({ ...running, end: minute }, types);
}
