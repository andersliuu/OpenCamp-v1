import { closeButton, el } from './el.ts';

const isPhone = () => matchMedia('(max-width: 699px)').matches;

/** The panel about the chosen spot. On phones it is a bottom sheet: drag its handle to resize it, fold it down to the answer or, at the bottom, close it; a tap folds and unfolds it. */
export function createPanel(panel: HTMLElement, onClose: () => void) {
  const handle = el('button', { type: 'button', className: 'handle', onclick: () => { if (!dragged) setCollapsed(!panel.classList.contains('collapsed')); } });
  const close = closeButton(hide);
  const content = el('div', { className: 'content' });
  // Screen readers hear the answer, not the whole panel.
  const said = el('p', { className: 'sr-only' });
  said.setAttribute('role', 'status');
  panel.replaceChildren(handle, close, content, said);
  let dragged = false;

  function hide() {
    if (panel.hidden) return;
    panel.hidden = true;
    onClose();
  }

  function setCollapsed(collapsed: boolean) {
    panel.classList.toggle('collapsed', collapsed);
    handle.setAttribute('aria-label', collapsed ? 'Show more' : 'Show less');
    handle.setAttribute('aria-expanded', String(!collapsed));
  }
  setCollapsed(false);

  handle.addEventListener('pointerdown', (down) => {
    if (!isPhone()) return;
    const height = panel.offsetHeight;
    const wasCollapsed = panel.classList.contains('collapsed');
    dragged = false;
    handle.setPointerCapture(down.pointerId);
    const move = (e: PointerEvent) => {
      const dy = down.clientY - e.clientY;
      if (!dragged && Math.abs(dy) < 6) return;
      dragged = true;
      setCollapsed(false);
      panel.style.setProperty('--sheet', `${Math.min(Math.max(height + dy, handle.offsetHeight), innerHeight * 0.9)}px`);
    };
    handle.addEventListener('pointermove', move);
    const end = () => {
      handle.removeEventListener('pointermove', move);
      if (!dragged) return;
      const left = panel.offsetHeight;
      setCollapsed(true);
      const answer = panel.offsetHeight;
      if (left > answer) return setCollapsed(false);
      // Shorter than the answer, it goes to whichever is nearer: the answer, or closed.
      panel.style.removeProperty('--sheet');
      if (left > answer / 2) return;
      setCollapsed(wasCollapsed);
      hide();
    };
    handle.addEventListener('pointerup', end, { once: true });
    handle.addEventListener('pointercancel', end, { once: true });
  });

  return {
    /** answer is what a screen reader should hear. */
    show(node: HTMLElement, answer: string) {
      content.replaceChildren(node);
      panel.hidden = false;
      content.scrollTop = 0;
      said.textContent = answer;
    },
    hide,
    /** How many pixels of the map's bottom edge it hides. */
    covered: () => (isPhone() && !panel.hidden ? panel.offsetHeight : 0),
  };
}
