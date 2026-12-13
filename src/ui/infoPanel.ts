import { FORESTS, forestUrl, mvumUrl } from '../forests.ts';
import { AGENCY, MILITARY, PARK, STATUS, UNMAPPED } from '../style.ts';
import type { LngLat, Nearby, Nearest, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, link } from './el.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};

export function formatMiles(miles: number): string {
  if (miles < 0.05) return 'less than 0.1';
  return miles < 9.95 ? miles.toFixed(1) : miles.toFixed(0);
}

/** What the land is, for the top of the panel and the hover card. */
export function landBand({ agency, status, military, park, fieldOffice }: PointReport): { className: string; title: string } {
  if (agency && status) return { className: `band land ${agency.toLowerCase()} ${status}`, title: `${AGENCY[agency]}: ${STATUS[status].band}` };
  if (military) return { className: 'band land military', title: MILITARY.band };
  if (park) return { className: 'band land park', title: park.name ?? PARK.band };
  // The offices cover all of California.
  return { className: 'band land none', title: fieldOffice ? 'Not BLM or National Forest land' : 'Outside California' };
}

const chip = (status: Status) => el('span', { className: 'chip' }, el('span', { className: `land ${status}` }), STATUS[status].label);

/** nearby: water and services. live: the part that goes online, see liveInfo.ts. */
export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: { onShowBoth: () => void }, spot?: Spot, nearby: Nearby[] = [], live?: HTMLElement): HTMLElement {
  const { agency, status, military, park, fieldOffice, forest, restrictions, campground, nearestBlm, nearestOpen } = report;
  const { className, title } = landBand(report);
  const outside = !agency && !fieldOffice && !military && !park;
  const line = (label: string, { miles, bearing }: Nearest, suffix = '') => el('p', { textContent: `${label}: ${formatMiles(miles)} mi ${bearing}${suffix}` });
  const nearestIsOpen = nearestBlm && nearestOpen?.agency === 'BLM' && nearestOpen.miles - nearestBlm.miles < 0.05;
  const office = forest ? { name: FORESTS[forest.forest].name, url: forestUrl(forest.forest) } : fieldOffice;

  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'open land' : null;

  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const copy = el('button', { type: 'button', textContent: 'Copy', onclick: async () => {
    try { await navigator.clipboard.writeText(coords); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; }
  } });

  return el('div', { className: 'info' },
    el('div', { className }, el('div', {},
      el('strong', { textContent: title }),
      ...(status ? [el('p', { textContent: forest?.unmapped ? UNMAPPED : status === 'open' && restrictions.length ? 'Local rules apply, see below.' : STATUS[status].meaning })] : []),
      ...(military?.name ? [el('p', { textContent: military.name })] : []),
      ...(park && !military ? [el('p', { textContent: PARK.meaning })] : []),
      ...(outside ? [el('p', { textContent: 'This map only covers California.' })] : []),
      ...(nearestBlm ? [line('Nearest BLM land', nearestBlm, nearestIsOpen ? ' (open)' : '')] : []))),
    ...(spot ? [el('div', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }), ...(spot.note ? [el('p', { textContent: spot.note })] : []))] : []),
    ...(spot?.category ? [el('p', { textContent: `Developed campground: ${campground ?? spot.name}` })]
      : campground ? [el('p', { textContent: `Campground within about 200 m: ${campground}` })] : []),
    ...(agency ? [el('h3', { textContent: 'Rules here' }),
      ...(forest && (status === 'open' || status === 'check') ? [el('p', {}, `${FORESTS[forest.forest].offRoad} `, link(mvumUrl(forest.forest), 'Motor Vehicle Use Maps'))] : []),
      restrictions.length ? rules(restrictions, office) : el('p', { textContent: 'No local rules on record.' })] : []),
    ...(nearestOpen && !nearestIsOpen ? [line('Nearest open land', nearestOpen, ` (${AGENCY[nearestOpen.agency]})`)] : []),
    ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
    ...(nearestBlm || nearestOpen ? [el('button', { type: 'button', className: 'primary', textContent: 'Show both', onclick: on.onShowBoth })] : []),
    ...(nearby.length ? [el('div', { className: 'nearby' }, ...nearby.map(({ label, what, miles, bearing }) => el('p', { textContent: `Nearest ${label}: ${formatMiles(miles)} mi ${bearing}${what && ` (${what})`}` })))] : []),
    ...(live ? [live] : []),
    ...(forest ? [el('p', {}, link(forestUrl(forest.forest), FORESTS[forest.forest].name), forest.district && `, ${forest.district}`)]
      : fieldOffice ? [el('p', {}, 'Field office: ', link(fieldOffice.url, fieldOffice.name))] : []),
    el('footer', {},
      el('p', {}, `${coords} `, copy),
      el('p', {}, link(spot?.url ?? `https://www.google.com/maps?q=${coords.replace(' ', '')}`, 'Open in Google Maps')),
      el('p', { textContent: 'A planning aid: boundaries are approximate, most local closures and all fire restrictions are not shown, and the local office has the final word.' })),
  );
}

function rules(restrictions: Restriction[], office: PointReport['fieldOffice']): HTMLElement {
  const severity = Object.keys(STATUS);
  return el('ul', {}, ...[...restrictions].sort((a, b) => severity.indexOf(b.status) - severity.indexOf(a.status)).map(({ kind, name, status, note, sourceUrl }) =>
    el('li', {},
      el('div', {}, el('strong', { textContent: name }), ' ', ...(status === 'open' ? [] : [chip(status)])),
      el('div', { className: 'small', textContent: KIND[kind] }),
      ...(note ? [el('div', { textContent: note })] : []),
      ...(sourceUrl ? [link(sourceUrl, sourceUrl.includes('fs.usda.gov') ? 'Forest Service page' : 'BLM page')] : office ? [link(office.url, office.name)] : []),
    )));
}
