import { icon, type Icon } from './icons.ts';

/** Text children are inserted as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function link(href: string, text: string): HTMLAnchorElement {
  return el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
}

/** A fact on one line: an icon, what it is, and a number on the right, with its compass direction if it has one. */
export function row(name: Icon, label: string, detail: string, number: string, bearing?: string): HTMLElement {
  return el('div', { className: 'row' }, icon(name),
    el('span', {}, label, ...(detail ? [' ', el('span', { className: 'small', textContent: detail })] : [])), ' ',
    el('span', { className: 'number' }, number, ...(bearing ? [' ', el('span', { textContent: bearing })] : [])));
}
