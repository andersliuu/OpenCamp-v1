/** Dark unless chosen otherwise. "system" follows the computer or phone, also while the app is open. index.html applies the saved choice before the first paint. */
export type Theme = 'dark' | 'light' | 'system';
const light = matchMedia('(prefers-color-scheme: light)');

export function savedTheme(): Theme {
  try { return (localStorage.getItem('theme') as Theme | null) ?? 'dark'; } catch { return 'dark'; }
}

function apply(theme: Theme): void {
  const shown = theme === 'system' ? (light.matches ? 'light' : 'dark') : theme;
  document.documentElement.dataset.theme = shown;
  // The browser's own bars take the page's colour.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', shown === 'light' ? '#f6f5f0' : '#121815');
}

export function setTheme(theme: Theme): void {
  try { localStorage.setItem('theme', theme); } catch { /* not remembered */ }
  apply(theme);
}

light.addEventListener('change', () => apply(savedTheme()));
