import { toDateStr } from './calc';
import type { Data } from './db';

/** Shared UI state. `render` is set by main.ts so dialogs can refresh the view without importing it. */
export const state = {
  data: undefined as unknown as Data,
  scope: 'week' as 'day' | 'week' | 'month' | 'year',
  anchor: toDateStr(new Date()), // any date inside the viewed period
  lastTypeId: undefined as string | undefined,
  render: () => {},
};

export const typeMap = () => new Map(state.data.types.map((t) => [t.id, t]));
