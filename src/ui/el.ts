import { icon, type Icon } from './icons.ts';

/** Text children are inserted as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** The cross in a window's top corner: on a phone the Close button at the end is a long scroll away. */
export function closeButton(onclick: () => void): HTMLButtonElement {
  const button = el('button', { type: 'button', className: 'close', onclick }, icon('close'));
  button.setAttribute('aria-label', 'Close');
  return button;
}

export function link(href: string, text: string): HTMLAnchorElement {
  return el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
}

/** "December 15, 2026" for an ISO date or time. A bare date is taken as that day here, not in Greenwich. */
export const longDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, local

/** "This order ended on March 17, 2023." once its last day has passed, otherwise nothing. */
export const endedOn = (expires: string | undefined): string => (expires && expires < today() ? `This order ended on ${longDate(expires)}.` : '');

/** For a rule whose order has run out: it stays, as strict as before, and says so. Null while the order is in force or has no end. */
export function ended(expires: string | undefined, who: string): HTMLElement | null {
  const over = endedOn(expires);
  return over ? el('div', { className: 'ended', textContent: `${over.slice(0, -1)} and may have been renewed. Check with the ${who}.` }) : null;
}

/** A fact on one line: an icon if it has one, what it is, a dotted leader, and a number on the right, with its compass direction if it has one. */
export function row(name: Icon | null, label: string, detail: string, number: string, bearing?: string): HTMLElement {
  return el('div', { className: 'row' }, ...(name ? [icon(name)] : []),
    el('span', {}, label, ...(detail ? [' ', el('span', { className: 'detail', textContent: detail })] : [])), ' ',
    el('span', { className: 'number' }, number, ...(bearing ? [' ', el('span', { textContent: bearing })] : [])));
}
