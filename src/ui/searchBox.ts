import { search } from '../search/search.ts';
import type { SearchResult } from '../types.ts';
import type { LngLat } from '../types.ts';
import { el, link } from './el.ts';
import { icon } from './icons.ts';

const NAME = 'Search OpenCamp', HINT = 'Place or coordinates';

/** swatchOf gives the class of the land a result sits on, so each one shows it before it is chosen; null while the land is still loading. logo sits at the start of the field. */
export function createSearchBox(onChoose: (result: SearchResult) => void, swatchOf: (lngLat: LngLat) => string | null = () => null, logo: HTMLElement | '' = ''): HTMLElement {
  const input = el('input', { type: 'search', name: 'place', placeholder: NAME, autocomplete: 'off', spellcheck: false });
  const list = el('ul', { id: 'results', hidden: true });
  const message = el('p', { className: 'message', hidden: true });
  for (const [node, attrs] of [
    [input, { role: 'combobox', 'aria-label': 'Search for a place or coordinates', 'aria-controls': 'results', 'aria-expanded': 'false' }],
    [list, { role: 'listbox', 'aria-label': 'Search results' }],
    [message, { role: 'status' }],
  ] as [HTMLElement, Record<string, string>][]) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);

  let results: SearchResult[] = [];
  let active = -1;
  let latest = 0; // a slow search must not overwrite a newer one
  let timer = 0;

  function show(next: SearchResult[], text: string | Node = '') {
    results = next;
    list.replaceChildren(...results.map((r, i) => {
      const swatch = swatchOf(r.lngLat);
      const item = el('li', { id: `result-${i}`, onclick: () => choose(r) }, ...(swatch ? [el('span', { className: swatch })] : []), el('div', {}, el('b', { textContent: r.label }), el('span', { textContent: r.detail })));
      item.setAttribute('role', 'option');
      return item;
    }));
    list.hidden = !results.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    message.replaceChildren(text);
    message.hidden = text === '';
    highlight(-1);
  }

  function highlight(i: number) {
    active = i;
    [...list.children].forEach((item, j) => item.setAttribute('aria-selected', String(j === i)));
    if (i < 0) input.removeAttribute('aria-activedescendant');
    else {
      input.setAttribute('aria-activedescendant', `result-${i}`);
      list.children[i].scrollIntoView({ block: 'nearest' });
    }
  }

  function choose(result: SearchResult) {
    clearTimeout(timer);
    latest++;
    input.value = result.label;
    show([]);
    input.blur();
    onChoose(result);
  }

  async function run(submitted: boolean) {
    const online = submitted && navigator.onLine;
    const id = ++latest;
    const query = input.value;
    try {
      const found = await search(query, { online });
      if (id !== latest) return;
      if (submitted && found.length === 1 && found[0].source === 'coords') return choose(found[0]);
      if (found.length) show(found, found.some((r) => r.source === 'nominatim') ? el('span', {}, 'Online results © ', link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')) : '');
      else show([], query.trim() && (submitted ? 'Nothing found.' : 'Nothing found yet. Press Enter to search online.'));
      if (submitted && found.length) highlight(0);
    } catch (error) {
      if (id === latest) show([], (error as Error).message);
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    latest++;
    timer = window.setTimeout(run, 150, false);
  });
  input.addEventListener('keydown', (e) => {
    const n = results.length;
    if (e.key === 'Enter' && !e.isComposing) {
      clearTimeout(timer);
      if (active >= 0) choose(results[active]);
      else run(true);
    } else if (e.key === 'Escape') show([]);
    else if (n && e.key === 'ArrowDown') highlight((active + 1) % n);
    else if (n && e.key === 'ArrowUp') highlight((active + n - 1 + (active < 0 ? 1 : 0)) % n);
    else return;
    e.preventDefault();
  });
  // What it is called, until it is used; then what it takes.
  input.addEventListener('focus', () => { input.placeholder = HINT; });
  input.addEventListener('blur', () => { input.placeholder = NAME; });
  const mac = /Mac|iPhone|iPad/.test(navigator.platform ?? '');
  document.addEventListener('keydown', (e) => {
    const slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    const find = e.key.toLowerCase() === 'k' && (mac ? e.metaKey : e.ctrlKey) && !e.shiftKey && !e.altKey;
    if ((!slash && !find) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    input.focus();
    input.select();
  });

  const key = el('kbd', { textContent: mac ? '⌘K' : 'Ctrl K' });
  key.setAttribute('aria-hidden', 'true');
  return el('div', { id: 'search' }, el('div', { className: 'field' }, logo, input, key, icon('search')), list, message);
}
