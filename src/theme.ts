/** Dark unless chosen otherwise. "system" follows the computer or phone, also while the app is open. index.html applies the saved choice before the first paint. */
export type Theme = 'dark' | 'light' | 'system';
const light = matchMedia('(prefers-color-scheme: light)');

let chosen: Theme | null = null; // also where the browser keeps nothing

export function savedTheme(): Theme {
  if (chosen) return chosen;
  try { return (localStorage.getItem('theme') as Theme | null) ?? 'dark'; } catch { return 'dark'; }
}

const listeners: ((shown: 'dark' | 'light') => void)[] = [];
/** The theme on screen now, with "system" worked out. */
export const shownTheme = (): 'dark' | 'light' => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
/** Called with each change, also when the device switches by itself. */
export const onTheme = (tell: (shown: 'dark' | 'light') => void) => { listeners.push(tell); };

function apply(theme: Theme): void {
  const shown = theme === 'system' ? (light.matches ? 'light' : 'dark') : theme;
  document.documentElement.dataset.theme = shown;
  // The browser's own bars take the page's colour.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', shown === 'light' ? '#f6f5f0' : '#121815');
  for (const tell of listeners) tell(shown);
}

export function setTheme(theme: Theme): void {
  chosen = theme;
  try { localStorage.setItem('theme', theme); } catch { /* not remembered */ }
  apply(theme);
}

light.addEventListener('change', () => apply(savedTheme()));
