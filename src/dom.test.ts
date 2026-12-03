// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

describe('h', () => {
  it('sets aria-pressed to "true" so the pressed style applies, and omits it when false', async () => {
    document.body.innerHTML = '<dialog id="dialog"></dialog>';
    const { h } = await import('./dom');
    expect(h('button', { 'aria-pressed': true }).getAttribute('aria-pressed')).toBe('true');
    expect(h('button', { 'aria-pressed': false }).hasAttribute('aria-pressed')).toBe(false);
    expect(h('input', { disabled: true }).hasAttribute('disabled')).toBe(true);
  });
});
