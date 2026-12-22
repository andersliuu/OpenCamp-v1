import { FORESTS, forestUrl, mvumUrl } from '../forests.ts';
import { AGENCY, MILITARY, PARK, STATUS, UNMAPPED } from '../style.ts';
import type { LngLat, Nearby, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, ended, link, row } from './el.ts';
import type { Icon } from './icons.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};

const NEARBY: Record<Nearby['label'], string> = { water: 'Water', 'dump station': 'Dump station', gas: 'Gas', spring: 'Spring' };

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

const OPEN_RULES = 2; // shown before "Show all"

/** Top to bottom: the answer, my spot, weather, what is nearby, the rules, who to call, and the small print. nearby: water and services. live: the part that goes online, see liveInfo.ts. */
export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: { onShowBoth: () => void }, spot?: Spot, nearby: Nearby[] = [], live?: HTMLElement): HTMLElement {
  const { agency, status, military, park, fieldOffice, forest, restrictions, campground, nearestBlm, nearestOpen } = report;
  const { className, title } = landBand(report);
  const outside = !agency && !fieldOffice && !military && !park;
  const nearestIsOpen = nearestBlm && nearestOpen?.agency === 'BLM' && nearestOpen.miles - nearestBlm.miles < 0.05;
  const office = forest ? { name: FORESTS[forest.forest].name, url: forestUrl(forest.forest) } : fieldOffice;
  const block = (heading: string, ...children: (Node | string)[]) => el('section', {}, el('h3', { textContent: heading }), ...children);
  const distance = (name: Icon, label: string, detail: string, { miles, bearing }: { miles: number; bearing: string }) => row(name, label, detail, `${formatMiles(miles)} mi`, bearing);

  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'open land' : null;
  const around = [
    ...(nearestOpen ? [distance('open land', 'Open land', AGENCY[nearestOpen.agency], nearestOpen)] : []),
    ...(campground && !spot?.category ? [row('campground', campground, 'campground', 'within 200 m')] : []),
    ...nearby.map((place) => distance(place.label, NEARBY[place.label], place.what, place)),
    ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
    ...(nearestBlm || nearestOpen ? [el('button', { type: 'button', textContent: 'Show both', onclick: on.onShowBoth })] : []),
  ];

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
      ...(nearestBlm ? [el('p', { textContent: `Nearest BLM land: ${formatMiles(nearestBlm.miles)} mi ${nearestBlm.bearing}${nearestIsOpen ? ' (open)' : ''}` })] : []))),
    ...(spot ? [el('section', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }),
      ...(spot.category ? [el('p', { textContent: `Developed campground: ${campground ?? spot.name}` })] : []),
      ...(spot.note ? [el('p', { textContent: spot.note })] : []))] : []),
    ...(live ? [live] : []),
    ...(around.length ? [block('Nearby', ...around)] : []),
    ...(agency ? [block('Rules here', ...rules(report, office))] : []),
    ...(office ? [block(forest ? 'Forest office' : 'Field office', el('p', {}, link(office.url, office.name), forest?.district ? `, ${forest.district}` : ''))] : []),
    el('footer', {},
      el('p', {}, `${coords} `, copy),
      el('p', {}, link(spot?.url ?? `https://www.google.com/maps?q=${coords.replace(' ', '')}`, 'Open in Google Maps')),
      el('p', { textContent: 'A planning aid: boundaries are approximate, most local closures and all fire restrictions are not shown, and the local office has the final word.' })),
  );
}

/** The strictest first. */
function rules({ restrictions, forest, status }: PointReport, office: PointReport['fieldOffice']): HTMLElement[] {
  const severity = Object.keys(STATUS);
  const item = (name: string, kind: string, note: string | undefined, source: HTMLElement | null, limit?: Status, over?: HTMLElement | null) => el('li', {},
    el('div', {}, el('strong', { textContent: name }), ' ', ...(limit && limit !== 'open' ? [chip(limit)] : [])),
    el('div', { className: 'small', textContent: kind }),
    ...(note ? [el('div', { textContent: note })] : []),
    ...(over ? [over] : []),
    ...(source ? [source] : []));
  const items = [...restrictions].sort((a, b) => severity.indexOf(b.status) - severity.indexOf(a.status)).map(({ kind, name, status: limit, note, sourceUrl, expires }) =>
    item(name, KIND[kind], note, sourceUrl ? link(sourceUrl, sourceUrl.includes('fs.usda.gov') ? 'Forest Service page' : 'BLM page') : office && link(office.url, office.name), limit, ended(expires, forest ? 'forest' : 'field office')));
  if (forest && (status === 'open' || status === 'check')) items.push(item('Driving off the road', 'Forest rule', FORESTS[forest.forest].offRoad, link(mvumUrl(forest.forest), 'Motor Vehicle Use Maps')));
  if (!items.length) return [el('p', { textContent: 'No local rules on record.' })];
  const extra = items.slice(OPEN_RULES);
  if (!extra.length) return [el('ul', {}, ...items)];
  const more = el('button', { type: 'button' });
  more.onclick = () => show(more.getAttribute('aria-expanded') === 'false');
  const show = (all: boolean) => {
    for (const li of extra) li.hidden = !all;
    more.textContent = all ? 'Show fewer rules' : `Show all ${items.length} rules`;
    more.setAttribute('aria-expanded', String(all));
  };
  show(false);
  return [el('ul', {}, ...items), more];
}
