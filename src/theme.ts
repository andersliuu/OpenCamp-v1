/** Dark unless chosen otherwise. "system" follows the computer or phone, also while the app is open. index.html applies the saved choice before the first paint. */
export type Theme = 'dark' | 'light' | 'system';
const light = matchMedia('(prefers-color-scheme: light)');

export function savedTheme(): Theme {
  try { return (localStorage.getItem('theme') as Theme | null) ?? 'dark'; } catch { return 'dark'; }
}

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = theme === 'system' ? (light.matches ? 'light' : 'dark') : theme;
}

export function setTheme(theme: Theme): void {
  try { localStorage.setItem('theme', theme); } catch { /* not remembered */ }
  apply(theme);
}

light.addEventListener('change', () => apply(savedTheme()));
