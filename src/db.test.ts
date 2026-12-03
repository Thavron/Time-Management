import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, DEFAULT_TYPES } from './calc';
import { exportJson, parseImport } from './db';

const base = () => ({
  version: 1,
  types: DEFAULT_TYPES,
  settings: DEFAULT_SETTINGS,
  entries: [{ id: 'a', date: '2026-12-07', typeId: 'office', start: 480, end: 990 }],
});
const parse = (o: unknown) => parseImport(JSON.stringify(o));

describe('parseImport', () => {
  it('accepts its own export', () => {
    const d = parseImport(exportJson({ entries: base().entries, types: DEFAULT_TYPES, settings: DEFAULT_SETTINGS }));
    expect(d.entries).toHaveLength(1);
  });

  it('rejects non-JSON and wrong version', () => {
    expect(() => parseImport('nope')).toThrow(/JSON/);
    expect(() => parse({ ...base(), version: 2 })).toThrow(/version/);
  });

  it('rejects a timed entry without times', () => {
    const b = base();
    b.entries = [{ id: 'a', date: '2026-12-07', typeId: 'office' } as never];
    expect(() => parse(b)).toThrow(/bad times/);
  });

  it('rejects overlapping entries and duplicate ids', () => {
    const b = base();
    b.entries.push({ id: 'b', date: '2026-12-07', typeId: 'home', start: 600, end: 700 });
    expect(() => parse(b)).toThrow(/Overlaps/);
    b.entries[1] = { ...b.entries[0] };
    expect(() => parse(b)).toThrow(/invalid entry/);
  });

  it('rejects bad settings', () => {
    expect(() => parse({ ...base(), settings: { ...DEFAULT_SETTINGS, workingDays: 5 } })).toThrow(/settings/);
    expect(() => parse({ ...base(), settings: { ...DEFAULT_SETTINGS, weeklyTargetMin: '39' } })).toThrow(/settings/);
    expect(() => parse({ ...base(), settings: { ...DEFAULT_SETTINGS, vacationDays: 400 } })).toThrow(/settings/);
    expect(() => parse({ ...base(), settings: { ...DEFAULT_SETTINGS, vacationDays: 2.5 } })).toThrow(/settings/);
  });

  it('keeps a note and rejects an invalid one', () => {
    const b = base();
    b.entries = [{ ...b.entries[0], note: 'client visit' } as never];
    expect(parse(b).entries[0].note).toBe('client visit');
    b.entries = [{ ...b.entries[0], note: 5 } as never];
    expect(() => parse(b)).toThrow(/note/);
    b.entries = [{ ...b.entries[0], note: 'x'.repeat(201) } as never];
    expect(() => parse(b)).toThrow(/note/);
  });
});
