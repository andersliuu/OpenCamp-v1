import { AGENCY, signUrl, UNMAPPED } from '../style.ts';
import { FORESTS } from '../forests.ts';
import type { Nearby, PointReport, Spot } from '../types.ts';
import { el } from './el.ts';
import { formatMiles, landBand } from './infoPanel.ts';
import { formatFeet } from './liveInfo.ts';

const REST = 400, PRESS = 500, SLACK = 4, FINGER = 10; // ms, ms, px, px
const SEVERITY = ['open', 'walk-in', 'check', 'no'];
const COMPASS = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.8 5.2 9 9 5.2 10.8 7 7Z" fill="currentColor"/></svg>';
const PEAK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 13.5 6 4l3 5 1.5-2 4.5 6.5Z" fill="currentColor"/></svg>';
const SIGN_OF = { water: 'water', 'dump station': 'dump', gas: 'gas' } as const;

/** What the card says. Everything comes from the report, so hovering never goes online. */
export function cardContent(report: PointReport, spot?: Spot, nearby: Nearby[] = []): HTMLElement {
  const { className, title } = landBand(report);
  const { nearestOpen, forest, restrictions } = report;
  // Rules for a whole forest, ranger district or field office apply everywhere around, so they are no news here.
  const everywhere = [forest && FORESTS[forest.forest]?.name, forest?.district, report.fieldOffice?.name];
  const notable = restrictions.filter((r) => r.status !== 'open' || !everywhere.includes(r.name)).sort((a, b) => SEVERITY.indexOf(b.status) - SEVERITY.indexOf(a.status))[0];
  const fact = (icon: string | HTMLElement, text: string, wide = false) => {
    const item = el('li', { className: wide ? 'wide' : '' }, text);
    if (typeof icon === 'string') item.insertAdjacentHTML('afterbegin', icon); else item.prepend(icon);
    return item;
  };
  const facts = [
    ...(nearestOpen ? [fact(COMPASS, `Open land ${formatMiles(nearestOpen.miles)} mi ${nearestOpen.bearing} (${AGENCY[nearestOpen.agency]})`, true)] : []),
    ...nearby.map(({ label, miles, bearing }) => fact(el('img', { src: signUrl(SIGN_OF[label]), alt: `Nearest ${label}:` }), `${formatMiles(miles)} mi ${bearing}`)),
    ...(spot?.elevation !== undefined ? [fact(PEAK, formatFeet(spot.elevation))] : []),
  ];
  return el('div', {},
    ...(spot ? [el('div', { className: 'spot' }, el('b', { textContent: spot.name }), el('span', { textContent: spot.lists.join(', ') }))] : []),
    el('div', { className }, el('div', {}, el('strong', { textContent: title }))),
    ...(notable ? [el('p', { textContent: notable.name })] : forest?.district ? [el('p', { textContent: forest.district })] : []),
    ...(forest?.unmapped ? [el('p', { className: 'caution', textContent: UNMAPPED })] : []),
    ...(facts.length ? [el('ul', {}, ...facts)] : []),
    el('p', { className: 'hint', textContent: matchMedia('(hover: hover)').matches ? 'Click for details' : 'Tap for details' }),
  );
}

/**
 * Shows a card where the pointer rests, or under a long press. surface is the bare map; box is what the card must stay inside.
 * content runs once per rest, never on every move.
 */
export function createHoverCard(surface: HTMLElement, box: HTMLElement, content: (x: number, y: number) => HTMLElement | null, covered: () => number) {
  const card = el('div', { id: 'hover', hidden: true });
  card.setAttribute('role', 'tooltip');
  box.append(card);
  let timer = 0, from: [number, number] = [0, 0], enabled = true, pressed = false;

  function hide() {
    clearTimeout(timer);
    card.hidden = true;
  }

  function show(touch: boolean) {
    if (!enabled || document.querySelector('dialog[open], #results:not([hidden])')) return;
    const { left, top } = box.getBoundingClientRect();
    const [x, y] = [from[0] - left, from[1] - top];
    const node = content(x, y);
    if (!node) return;
    card.replaceChildren(node);
    card.hidden = false;
    const gap = touch ? 28 : 16; // clear of the finger
    const { offsetWidth: w, offsetHeight: h } = card;
    const [right, bottom] = [box.clientWidth, box.clientHeight - covered()];
    const place = (at: number, size: number, limit: number, before: boolean) => Math.max(4, Math.min(before ? at - gap - size : at + gap, limit - size - 4));
    card.style.left = `${place(x, w, right, x + gap + w > right - 4)}px`;
    card.style.top = `${place(y, h, bottom, touch || y + gap + h > bottom - 4)}px`;
    if (touch) {
      pressed = true;
      navigator.vibrate?.(10);
    }
  }

  function wait(e: PointerEvent, ms: number) {
    hide();
    from = [e.clientX, e.clientY];
    timer = window.setTimeout(show, ms, e.pointerType === 'touch');
  }
  const moved = (e: PointerEvent, slack: number) => Math.hypot(e.clientX - from[0], e.clientY - from[1]) > slack;

  surface.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') { if (moved(e, FINGER)) hide(); return; }
    if (e.buttons) return hide();
    if (moved(e, SLACK)) wait(e, REST);
  });
  surface.addEventListener('pointerdown', (e) => {
    pressed = false;
    if (e.pointerType === 'touch' && e.isPrimary) wait(e, PRESS); else hide();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) surface.addEventListener(type, (e) => { if (e.pointerType === 'touch' && !pressed) hide(); });
  surface.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
  surface.addEventListener('wheel', hide, { passive: true });
  // The tap that ends a long press must not also open the panel.
  surface.addEventListener('click', (e) => { if (pressed) { pressed = false; e.stopPropagation(); } }, true);
  surface.addEventListener('contextmenu', (e) => { if (pressed) e.preventDefault(); });

  return { hide, setEnabled(on: boolean) { enabled = on; hide(); } };
}
