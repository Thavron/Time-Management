import { describe, expect, it } from 'vitest';
import { holidayName, holidaysOfYear } from './holidays';

describe('NRW public holidays', () => {
  it('has the 11 statutory holidays', () => {
    expect(holidaysOfYear(2026).size).toBe(11);
  });

  it('computes the movable holidays from Easter (2026: Easter is 5 April)', () => {
    expect(holidayName('2026-04-03')).toBe('Good Friday');
    expect(holidayName('2026-04-06')).toBe('Easter Monday');
    expect(holidayName('2026-05-14')).toBe('Ascension Day');
    expect(holidayName('2026-05-25')).toBe('Whit Monday');
    expect(holidayName('2026-06-04')).toBe('Corpus Christi');
  });

  it('computes Easter in other years (2025: 20 April, 2027: 28 March, 2024: 31 March)', () => {
    expect(holidayName('2025-04-21')).toBe('Easter Monday');
    expect(holidayName('2027-03-26')).toBe('Good Friday');
    expect(holidayName('2024-04-01')).toBe('Easter Monday');
    expect(holidayName('2024-03-29')).toBe('Good Friday');
  });

  it('has the fixed holidays and no regional extras from other states', () => {
    for (const d of ['2026-01-01', '2026-05-01', '2026-10-03', '2026-11-01', '2026-12-25', '2026-12-26']) {
      expect(holidayName(d)).toBeDefined();
    }
    expect(holidayName('2026-01-06')).toBeUndefined(); // Epiphany: not NRW
    expect(holidayName('2026-10-31')).toBeUndefined(); // Reformation Day: not NRW
    expect(holidayName('2026-08-15')).toBeUndefined(); // Assumption: not NRW
  });
});
