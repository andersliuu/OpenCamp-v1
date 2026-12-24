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
