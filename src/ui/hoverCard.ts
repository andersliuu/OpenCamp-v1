import { AGENCY } from '../style.ts';
import { FORESTS } from '../forests.ts';
import type { Crag } from '../geo/crags.ts';
import type { Nearby, PointReport, Spot } from '../types.ts';
import { el } from './el.ts';
import { icon } from './icons.ts';
import { answerFor, formatMiles, placeLines } from './infoPanel.ts';
import { formatHeight } from './liveInfo.ts';

const REST = 400, PRESS = 500, SLACK = 4, FINGER = 10; // ms, ms, px, px
const SEVERITY = ['open', 'walk-in', 'check', 'no'];

/** What the card says. Everything comes from the report, so hovering never goes online. */
export function cardContent(report: PointReport, spot?: Spot, nearby: Nearby[] = [], crags?: Crag[]): HTMLElement {
  const climbing = crags?.length ? placeLines(crags) : null;
  const { swatch, title, where, cautions = [] } = answerFor(report);
  const { nearestOpen, forest, restrictions } = report;
  // Rules for a whole forest, ranger district or field office apply everywhere around, so they are no news here.
  const everywhere = [forest && FORESTS[forest.forest]?.name, forest?.district, report.fieldOffice?.name];
  const notable = restrictions.filter((r) => r.status !== 'open' || !everywhere.includes(r.name)).sort((a, b) => SEVERITY.indexOf(b.status) - SEVERITY.indexOf(a.status))[0];
  const fact = (picture: SVGSVGElement, text: string, wide = false) => el('li', { className: wide ? 'wide' : '' }, picture, text);
  const facts = [
    ...(nearestOpen ? [fact(icon('open land'), `Open land ${formatMiles(nearestOpen.miles)} mi ${nearestOpen.bearing} (${AGENCY[nearestOpen.agency]})`, true)] : []),
    ...nearby.filter(({ label }) => label !== 'spring').map(({ label, miles, bearing }) => fact(icon(label, `Nearest ${label}:`), `${formatMiles(miles)} mi ${bearing}`)),
    ...(spot?.elevation !== undefined ? [fact(icon('peak', 'Elevation:'), formatHeight(spot.elevation))] : []),
  ];
  return el('div', {},
    ...(spot ? [el('div', { className: 'spot' }, el('b', { textContent: spot.name }), el('span', { textContent: spot.lists.join(', ') }))] : []),
    ...(climbing ? [el('div', { className: 'spot' }, el('b', { textContent: climbing.name }), el('span', { textContent: climbing.summary }))] : []),
    el('div', { className: 'answer' }, el('span', { className: `${swatch} swatch` }), el('div', {}, el('strong', { textContent: title }), el('span', { textContent: notable && !report.camp && !where.includes(notable.name) ? notable.name : where }))),
    ...cautions.map((text) => el('p', { className: 'caution', textContent: text })),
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
