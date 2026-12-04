export const THEMES = [
  { id: 'studio', name: 'Studio (follows system light/dark)', color: '#3338d6' },
  { id: 'forest', name: 'Forest (light)', color: '#1f7a4d' },
  { id: 'midnight', name: 'Midnight (dark)', color: '#f5b942' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

const KEY = 'theme';

/** The saved theme; anything unknown or unreadable falls back to studio. */
export function getTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY);
    return THEMES.find((t) => t.id === v)?.id ?? 'studio';
  } catch {
    return 'studio';
  }
}

/** Apply a theme now. Stored on this device only (not part of the backup). */
export function setTheme(id: ThemeId, save = true): void {
  document.documentElement.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.find((t) => t.id === id)!.color);
  if (!save) return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* storage blocked: the theme still applies until reload */
  }
}
