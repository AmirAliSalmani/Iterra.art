export type Theme = 'light' | 'dark';
export const THEME_KEY = 'iterra.theme';

/** The theme on screen now. */
export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Applies a theme; with `remember`, stores it so it wins over the device setting. */
export function applyTheme(theme: Theme, remember: boolean): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  if (!remember) return;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage disabled: the choice lasts for this page only.
  }
}
