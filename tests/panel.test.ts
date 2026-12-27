// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { createPanel } from '../src/ui/panel.ts';

const FOLDED = 290;
const OPEN = 370;
let panel: HTMLElement;
let onClose: ReturnType<typeof vi.fn<() => void>>;
let sheet: ReturnType<typeof createPanel>;

// jsdom has no layout, so the sheet's height comes from what the stylesheet would make of it.
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('innerHeight', 740);
  HTMLElement.prototype.setPointerCapture = () => {};
  panel = document.createElement('aside');
  panel.hidden = true;
  Object.defineProperty(panel, 'offsetHeight', { get: () => (panel.hidden ? 0 : panel.classList.contains('collapsed') ? FOLDED : parseFloat(panel.style.getPropertyValue('--sheet')) || OPEN) });
  onClose = vi.fn<() => void>();
  sheet = createPanel(panel, onClose);
  sheet.show(document.createElement('p'), 'Walk-in only');
});

/** Drags the handle until the sheet is this tall, and lets go. */
function dragTo(height: number, end = 'pointerup') {
  const handle = panel.querySelector('.handle')!;
  const from = panel.offsetHeight;
  const send = (type: string, clientY: number) => handle.dispatchEvent(new MouseEvent(type, { clientY }));
  send('pointerdown', 0);
  send('pointermove', from - height);
  send(end, from - height);
}
const folded = () => panel.classList.contains('collapsed');

test.each(['pointerup', 'pointercancel'])('dragged to the bottom, the sheet closes (%s)', (end) => {
  dragTo(20, end);
  expect(panel.hidden).toBe(true);
  expect(onClose).toHaveBeenCalledOnce();
});

test('folded and dragged to the bottom, it closes too', () => {
  dragTo(200);
  expect(folded()).toBe(true);
  dragTo(20);
  expect(panel.hidden).toBe(true);
});

test('the next spot opens it at the size it had before it was dragged away', () => {
  dragTo(20);
  sheet.show(document.createElement('p'), 'Open');
  expect([panel.hidden, folded(), panel.offsetHeight]).toEqual([false, false, OPEN]);
});

test('let go a little below the answer, it settles on the answer', () => {
  dragTo(FOLDED - 20);
  expect([panel.hidden, panel.offsetHeight]).toEqual([false, FOLDED]);
  dragTo(FOLDED - 20);
  expect([panel.hidden, panel.offsetHeight]).toEqual([false, FOLDED]);
  expect(onClose).not.toHaveBeenCalled();
});

test('dragged taller, it stays where it was let go', () => {
  dragTo(600);
  expect([folded(), panel.offsetHeight]).toEqual([false, 600]);
});

// WCAG 2.4.11: what the sheet hides must not take the keyboard focus out of sight.
test('on a phone, the map key and the map buttons that lie wholly under the sheet cannot be focused while it is open', () => {
  const at = (top: number) => { const node = document.createElement('div'); node.getBoundingClientRect = () => ({ top, bottom: top + 44, left: 0, right: 44, width: 44, height: 44, x: 0, y: top, toJSON: () => ({}) }); return node; };
  const key = Object.assign(at(680), { id: 'legend' });
  const zoom = Object.assign(at(600), { className: 'maplibregl-ctrl' }), locate = Object.assign(at(250), { className: 'maplibregl-ctrl' });
  const corner = Object.assign(document.createElement('div'), { className: 'maplibregl-ctrl-bottom-right' });
  corner.append(zoom, locate);
  const map = Object.assign(document.createElement('main'), { id: 'map' });
  map.append(corner);
  document.body.append(map, key);
  panel.getBoundingClientRect = () => ({ top: panel.hidden ? 740 : 740 - panel.offsetHeight, bottom: 740, left: 0, right: 390, width: 390, height: panel.offsetHeight, x: 0, y: 0, toJSON: () => ({}) });

  sheet.show(document.createElement('p'), 'Walk-in only'); // 370 px tall: its top edge is at 370
  expect([key, zoom, locate].map((node) => node.hasAttribute('inert'))).toEqual([true, true, false]);
  sheet.hide();
  expect([key, zoom, locate].map((node) => node.hasAttribute('inert'))).toEqual([false, false, false]);
  map.remove(); key.remove();
});

// WCAG 2.4.3: after a search the keyboard is at the answer, not back at the top of the page.
test('the answer can take the focus after a search, but never takes it from something in use', () => {
  const answer = document.createElement('div');
  answer.innerHTML = '<h2>Rules not checked</h2><a href="#x">Directions</a>';
  const input = document.createElement('input');
  document.body.append(panel, input);
  sheet.show(answer, 'Rules not checked');
  expect(document.activeElement).toBe(document.body); // a click on the map leaves the focus alone
  sheet.focusAnswer();
  expect(document.activeElement!.textContent).toBe('Rules not checked');
  expect(answer.querySelector('h2')!.tabIndex).toBe(-1); // not a stop of its own for the Tab key
  input.focus(); // typing the next search while the first one loads
  sheet.focusAnswer();
  expect(document.activeElement).toBe(input);
  panel.remove(); input.remove();
});
