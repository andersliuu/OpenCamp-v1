import { MILITARY, PARK, STATUS } from '../style.ts';
import type { LngLat, Nearest, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, link } from './el.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};

export function formatMiles(miles: number): string {
  if (miles < 0.05) return 'less than 0.1';
  return miles < 9.95 ? miles.toFixed(1) : miles.toFixed(0);
}

const chip = (status: Status) => el('span', { className: 'chip' }, el('span', { className: `land ${status}` }), STATUS[status].label);

export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: { onShowBoth: () => void }, spot?: Spot): HTMLElement {
  const { onBlm, status, military, park, fieldOffice, restrictions, campground, nearestBlm, nearestOpen } = report;
  const outside = !onBlm && !fieldOffice && !military && !park; // the offices cover all of California
  const line = (label: string, { miles, bearing }: Nearest, suffix = '') => el('p', { textContent: `${label}: ${formatMiles(miles)} mi ${bearing}${suffix}` });
  const nearestIsOpen = nearestBlm && nearestOpen && nearestOpen.miles - nearestBlm.miles < 0.05;

  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'open land' : null;

  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const copy = el('button', { type: 'button', textContent: 'Copy', onclick: async () => {
    try { await navigator.clipboard.writeText(coords); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; }
  } });

  return el('div', { className: 'info' },
    el('div', { className: `band land ${status ?? (military ? 'military' : park ? 'park' : 'none')}` }, el('div', {},
      el('strong', { textContent: status ? STATUS[status].band : military ? MILITARY.band : park ? park.name ?? PARK.band : outside ? 'Outside California' : 'Not BLM land' }),
      ...(status ? [el('p', { textContent: STATUS[status].meaning })] : []),
      ...(military?.name ? [el('p', { textContent: military.name })] : []),
      ...(park && !military ? [el('p', { textContent: PARK.meaning })] : []),
      ...(outside ? [el('p', { textContent: 'This map only covers California.' })] : []),
      ...(nearestBlm ? [line('Nearest BLM land', nearestBlm, nearestIsOpen ? ' (open)' : '')] : []))),
    ...(spot ? [el('div', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }), ...(spot.note ? [el('p', { textContent: spot.note })] : []))] : []),
    ...(spot?.category ? [el('p', { textContent: `Developed campground: ${campground ?? spot.name}` })]
      : campground ? [el('p', { textContent: `Campground within about 200 m: ${campground}` })] : []),
    ...(onBlm ? [el('h3', { textContent: 'Rules here' }), restrictions.length ? rules(restrictions, fieldOffice) : el('p', { textContent: 'No local rules on record.' })] : []),
    ...(nearestOpen && !nearestIsOpen ? [line('Nearest open land', nearestOpen)] : []),
    ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
    ...(nearestBlm || nearestOpen ? [el('button', { type: 'button', className: 'primary', textContent: 'Show both', onclick: on.onShowBoth })] : []),
    ...(fieldOffice ? [el('p', {}, 'Field office: ', link(fieldOffice.url, fieldOffice.name))] : []),
    el('footer', {},
      el('p', {}, `${coords} `, copy),
      el('p', {}, link(spot?.url ?? `https://www.google.com/maps?q=${coords.replace(' ', '')}`, 'Open in Google Maps')),
      el('p', { textContent: 'A planning aid: boundaries are approximate, most local closures and all fire restrictions are not shown, and the field office has the final word.' })),
  );
}

function rules(restrictions: Restriction[], office: PointReport['fieldOffice']): HTMLElement {
  const severity = Object.keys(STATUS);
  return el('ul', {}, ...[...restrictions].sort((a, b) => severity.indexOf(b.status) - severity.indexOf(a.status)).map(({ kind, name, status, note, sourceUrl }) =>
    el('li', {},
      el('div', {}, el('strong', { textContent: name }), ' ', ...(status === 'open' ? [] : [chip(status)])),
      el('div', { className: 'small', textContent: KIND[kind] }),
      ...(note ? [el('div', { textContent: note })] : []),
      ...(sourceUrl ? [link(sourceUrl, 'BLM page')] : office ? [link(office.url, office.name)] : []),
    )));
}
