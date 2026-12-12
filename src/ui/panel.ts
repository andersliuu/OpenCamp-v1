import { el } from './el.ts';

const isPhone = () => matchMedia('(max-width: 699px)').matches;

/** The side panel. On phones it is a bottom sheet: drag its bar, or tap it, to resize or collapse. */
export function createPanel(panel: HTMLElement, onClose: () => void) {
  const collapse = el('button', { type: 'button', className: 'collapse', onclick: () => setCollapsed(!panel.classList.contains('collapsed')) });
  const close = el('button', { type: 'button', textContent: '×', onclick: () => { panel.hidden = true; onClose(); } });
  close.setAttribute('aria-label', 'Close');
  const bar = el('div', { className: 'bar' }, el('h2', { textContent: 'About this spot' }), collapse, close);
  const content = el('div', { className: 'content' });
  content.setAttribute('aria-live', 'polite');
  panel.replaceChildren(bar, content);

  function setCollapsed(collapsed: boolean) {
    panel.classList.toggle('collapsed', collapsed);
    collapse.textContent = collapsed ? 'More' : 'Less';
    collapse.setAttribute('aria-expanded', String(!collapsed));
  }
  setCollapsed(false);

  bar.addEventListener('pointerdown', (down) => {
    if (!isPhone() || (down.target as HTMLElement).closest('button')) return;
    const height = panel.offsetHeight;
    let moved = false;
    bar.setPointerCapture(down.pointerId);
    const move = (e: PointerEvent) => {
      const dy = down.clientY - e.clientY;
      if (!moved && Math.abs(dy) < 6) return;
      moved = true;
      setCollapsed(false);
      panel.style.setProperty('--sheet', `${Math.min(Math.max(height + dy, bar.offsetHeight), innerHeight * 0.9)}px`);
    };
    bar.addEventListener('pointermove', move);
    const end = () => {
      bar.removeEventListener('pointermove', move);
      if (!moved) return setCollapsed(!panel.classList.contains('collapsed'));
      if (panel.offsetHeight > 170) return;
      setCollapsed(true);
      panel.style.removeProperty('--sheet');
    };
    bar.addEventListener('pointerup', end, { once: true });
    bar.addEventListener('pointercancel', end, { once: true });
  });

  return {
    show(node: HTMLElement) {
      content.replaceChildren(node);
      panel.hidden = false;
      content.scrollTop = 0;
    },
    /** How many pixels of the map's bottom edge it hides. */
    covered: () => (isPhone() && !panel.hidden ? panel.offsetHeight : 0),
  };
}
