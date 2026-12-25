import { onTheme, setTheme, shownTheme } from '../theme.ts';
import { el } from './el.ts';
import { icon } from './icons.ts';

/** Dark or light in one click. "Same as this device" is in the Layers menu. */
export function createThemeSwitch(): HTMLButtonElement {
  const button = el('button', { type: 'button', id: 'theme-button', className: 'tile', onclick: () => setTheme(shownTheme() === 'dark' ? 'light' : 'dark') });
  const show = () => {
    const other = shownTheme() === 'dark' ? 'light' : 'dark';
    button.title = `Switch to ${other}`;
    button.setAttribute('aria-label', button.title);
    button.replaceChildren(icon(other === 'light' ? 'sun' : 'moon'));
  };
  onTheme(show);
  show();
  return button;
}
