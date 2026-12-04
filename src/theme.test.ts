// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getTheme, setTheme } from './theme';

describe('theme', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to studio and ignores unknown values', () => {
    expect(getTheme()).toBe('studio');
    localStorage.setItem('theme', 'neon');
    expect(getTheme()).toBe('studio');
  });

  it('applies and remembers a theme', () => {
    setTheme('forest');
    expect(document.documentElement.dataset.theme).toBe('forest');
    expect(getTheme()).toBe('forest');
  });
});
