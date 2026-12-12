import { STATUS } from '../style.ts';
import type { LngLat, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, link } from './el.ts';

const SUMMARY: Record<Status, string> = {
  open: 'Generally open to dispersed camping.',
  'walk-in': 'Camping is generally allowed, but no motor vehicles.',
  check: 'Camping may be allowed. Read the rules below first.',
  no: 'No dispersed camping here.',
};
const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};

export function formatMiles(miles: number): string {
  if (miles < 0.05) return 'less than 0.1';
  return miles < 9.95 ? miles.toFixed(1) : miles.toFixed(0);
}

const chip = (status: Status) => el('span', { className: `chip ${status}`, textContent: STATUS[status].label });

export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: { onShowBoth: () => void; onClose: () => void }, spot?: Spot): HTMLElement {
  const { onBlm, status, fieldOffice, restrictions, campground, nearestBlm, nearestOpen } = report;
  const outside = !onBlm && !fieldOffice; // the offices cover all of California
  const line = (label: string, { miles, bearing }: NonNullable<PointReport['nearestBlm']>, suffix = '') => el('p', { textContent: `${label}: ${formatMiles(miles)} mi ${bearing}${suffix}` });
  const nearestIsOpen = nearestBlm && nearestOpen && nearestOpen.miles - nearestBlm.miles < 0.05;

  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const copy = el('button', { type: 'button', textContent: 'Copy', onclick: async () => {
    try { await navigator.clipboard.writeText(coords); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; }
  } });
  const close = el('button', { type: 'button', className: 'close', textContent: '×', onclick: on.onClose });
  close.setAttribute('aria-label', 'Close');

  return el('div', { className: 'info' },
    close,
    ...(spot ? [el('div', { className: 'spot' }, el('strong', { textContent: spot.name }), el('div', { className: 'small', textContent: spot.lists.join(', ') }), ...(spot.note ? [el('div', { textContent: spot.note })] : []))] : []),
    el('h2', { textContent: onBlm ? 'On BLM land' : outside ? 'Outside California' : 'Not on BLM land' }),
    ...(outside ? [el('p', { textContent: 'This map only covers BLM land in California.' })] : []),
    ...(status ? [el('p', {}, chip(status), ` ${SUMMARY[status]}`)] : []),
    ...(campground ? [el('p', { className: 'campground', textContent: `Campground close by: ${campground} (within about 200 m).` })] : []),
    ...(nearestBlm ? [line('Nearest BLM land', nearestBlm, nearestIsOpen ? ' (open)' : '')] : []),
    ...(nearestOpen && !nearestIsOpen ? [line('Nearest open land', nearestOpen)] : []),
    ...(nearestBlm || nearestOpen ? [el('button', { type: 'button', textContent: 'Show both', onclick: on.onShowBoth })] : []),
    ...(onBlm ? [el('h3', { textContent: 'Rules here' }), restrictions.length ? rules(restrictions, fieldOffice) : el('p', { textContent: 'None known.' })] : []),
    ...(fieldOffice ? [el('p', {}, 'Field office: ', link(fieldOffice.url, fieldOffice.name))] : []),
    el('p', {}, `${coords} `, copy),
    el('p', {}, link(spot?.url ?? `https://www.google.com/maps?q=${coords.replace(' ', '')}`, 'Open in Google Maps')),
    el('p', { className: 'small', textContent: 'A planning aid: boundaries are approximate, most local closures and all fire restrictions are not shown, and the field office has the final word.' }),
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
