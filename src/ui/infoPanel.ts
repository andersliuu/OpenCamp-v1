import { FORESTS, forestUrl, mvumUrl } from '../forests.ts';
import { AGENCY, MILITARY, PARK, STATUS, UNMAPPED } from '../style.ts';
import type { LngLat, Nearby, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, ended, link, row } from './el.ts';
import { icon, type Icon } from './icons.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};
const NEARBY: Record<Nearby['label'], string> = { water: 'Water', 'dump station': 'Dump station', gas: 'Gas', spring: 'Spring' };
const SEVERITY = Object.keys(STATUS);
/** What applies on open land that has no rule of its own: the statewide rules, as in the Camping rules window. */
const UNCONFIRMED = /not confirmed/i;
const USUAL = { BLM: 'Stay up to 14 days in any 28, unless posted otherwise.', USFS: 'Camp at least 150 feet from water, and not near campgrounds, picnic areas or trailheads.' };

export function formatMiles(miles: number): string {
  if (miles < 0.05) return 'less than 0.1';
  return miles < 9.95 ? miles.toFixed(1) : miles.toFixed(0);
}

const strictestFirst = (rules: Restriction[]) => [...rules].sort((a, b) => SEVERITY.indexOf(b.status) - SEVERITY.indexOf(a.status));

/**
 * The answer, for the top of the panel and the hover card: the swatch of what is under the pin, the answer in a few words,
 * whose land it is, and the strictest rule that applies there.
 */
export function answerFor({ agency, status, military, park, fieldOffice, forest, restrictions }: PointReport): { swatch: string; title: string; where: string; rule: string; unconfirmed?: boolean } {
  if (agency && status) {
    const ranked = strictestFirst(restrictions);
    // Rules for a whole forest, district or office say nothing about where this is.
    const area = ranked.find((r) => r.kind !== 'override')?.name;
    const owner = forest ? FORESTS[forest.forest].name : 'BLM land';
    return {
      swatch: `land ${agency.toLowerCase()} ${status}`, title: STATUS[status].answer,
      where: [owner, area ?? (forest ? forest.district : fieldOffice?.name)].filter(Boolean).join(', '),
      // "Rules not confirmed" is no rule. The line is a real one, and the doubt gets a line of its own.
      rule: ranked.find((r) => r.note && !UNCONFIRMED.test(r.note))?.note ?? (status === 'open' ? USUAL[agency] : STATUS[status].meaning),
      unconfirmed: ranked.some((r) => UNCONFIRMED.test(r.note ?? '')),
    };
  }
  if (military) return { swatch: 'land military', title: MILITARY.answer, where: military.name ?? 'Military land', rule: MILITARY.meaning };
  if (park) return { swatch: 'land park', title: PARK.answer, where: park.name ?? PARK.band, rule: PARK.meaning };
  // The offices cover all of California.
  return fieldOffice
    ? { swatch: 'land none', title: 'Not public land', where: 'Not BLM or National Forest land', rule: 'It may be private, state, tribal or city land. This map cannot say whether you may camp here.' }
    : { swatch: 'land none', title: 'Outside California', where: 'This map only covers California', rule: '' };
}

/** The same in a word or two, for the flag on the pin. */
export function flagFor({ agency, status, military, park, fieldOffice }: PointReport): string {
  if (agency && status) return STATUS[status].label;
  return military ? MILITARY.label : park ? PARK.label : fieldOffice ? 'Not public' : 'Outside California';
}

const chip = (status: Status) => el('span', { className: 'chip' }, el('span', { className: `land ${status}` }), STATUS[status].label);

const OPEN_RULES = 2; // shown before "Show all"

/** Top to bottom: the answer and what to do about it, my spot, the rules, what is nearby, weather, who to call, and the small print. nearby: water and services. live: the part that goes online, see liveInfo.ts. */
export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: { onShowNearest: () => void }, spot?: Spot, nearby: Nearby[] = [], live?: HTMLElement): HTMLElement {
  const { agency, status, fieldOffice, forest, campground, nearestBlm, nearestOpen } = report;
  const { swatch, title, where, rule, unconfirmed } = answerFor(report);
  const office = forest ? { name: FORESTS[forest.forest].name, url: forestUrl(forest.forest) } : fieldOffice;
  const block = (heading: string, ...children: (Node | string)[]) => el('section', {}, el('h3', { textContent: heading }), ...children);
  const distance = (name: Icon, label: string, detail: string, { miles, bearing }: { miles: number; bearing: string }) => row(name, label, detail, `${formatMiles(miles)} mi`, bearing);

  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'open land' : null;
  // BLM land that is closer than the nearest open land is worth its own line: it may be walk-in or permit land.
  const closerBlm = nearestBlm && nearestOpen && nearestOpen.miles - nearestBlm.miles >= 0.05;
  const around = [
    ...(nearestOpen ? [distance('open land', 'Open land', AGENCY[nearestOpen.agency], nearestOpen)] : []),
    ...(closerBlm ? [distance('open land', 'BLM land', 'not all open', nearestBlm)] : []),
    ...(campground && !spot?.category ? [row('campground', campground, 'campground', 'within 200 m')] : []),
    ...nearby.map((place) => distance(place.label, NEARBY[place.label], place.what, place)),
    ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
    ...(nearestOpen ? [el('button', { type: 'button', textContent: 'Show nearest open land', onclick: on.onShowNearest }), el('p', { className: 'small', textContent: 'The dashed line on the map runs straight to it.' })] : []),
  ];

  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const copied = el('span', { textContent: 'Copy location' });
  const copy = el('button', { type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(coords); copied.textContent = 'Copied'; } catch { copied.textContent = 'Copy failed'; }
  } }, icon('copy'), copied);
  const directions = el('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(5)},${lng.toFixed(5)}`, target: '_blank', rel: 'noopener',
    // The main thing to do where camping is possible; elsewhere it is one link among others.
    className: status && status !== 'no' ? 'button primary' : 'button' }, icon('directions'), 'Directions');

  return el('div', { className: 'info' },
    el('header', { className: `answer ${swatch.replace('land ', '')}` },
      el('span', { className: `${swatch} swatch` }),
      el('div', {}, el('h2', { textContent: title }), el('p', { className: 'where', textContent: where })),
      ...(rule ? [el('p', { className: 'rule', textContent: rule })] : []),
      ...(forest?.unmapped ? [el('p', { className: 'rule caution', textContent: UNMAPPED })] : []),
      ...(unconfirmed ? [el('p', { className: 'rule caution', textContent: `An area here has rules of its own that are not confirmed. Ask the ${forest ? 'ranger station' : 'field office'} before you rely on this.` })] : []),
      ...(nearestOpen ? [el('p', { className: 'rule', textContent: `Nearest open land: ${formatMiles(nearestOpen.miles)} mi ${nearestOpen.bearing} (${AGENCY[nearestOpen.agency]})` })] : []),
      el('div', { className: 'actions' }, directions, copy)),
    ...(spot ? [el('section', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }),
      ...(spot.category ? [el('p', { textContent: `Developed campground: ${campground ?? spot.name}` })] : []),
      ...(spot.note ? [el('p', { textContent: spot.note })] : []),
      el('p', {}, link(spot.url, 'Open the saved place in Google Maps')))] : []),
    ...(agency ? [block('Rules here', ...rules(report, office, rule))] : []),
    ...(around.length ? [block('Nearby', ...around)] : []),
    ...(live ? [live] : []),
    ...(office ? [block(forest ? 'Forest office' : 'Field office', el('p', {}, link(office.url, office.name), forest?.district ? `, ${forest.district}` : ''))] : []),
    el('footer', {},
      el('p', { className: 'number', textContent: coords }),
      el('p', { textContent: 'A planning aid: boundaries are approximate, most local closures and all fire restrictions are not shown, and the local office has the final word.' })),
  );
}

/** Rules that say the same thing, from the same page, become one entry that keeps every name: an area is often both a monument and a recreation area. */
export function joined(rules: Restriction[]): (Restriction & { kinds: string[] })[] {
  const out: (Restriction & { kinds: string[] })[] = [];
  for (const rule of rules) {
    const same = out.find((r) => r.status === rule.status && r.note === rule.note && r.sourceUrl === rule.sourceUrl && r.expires === rule.expires);
    if (!same) out.push({ ...rule, kinds: [KIND[rule.kind]] });
    else {
      if (!same.name.split(' · ').includes(rule.name)) same.name += ` · ${rule.name}`;
      if (!same.kinds.includes(KIND[rule.kind])) same.kinds.push(KIND[rule.kind]);
    }
  }
  return out;
}

/** The strictest first. */
function rules({ restrictions, forest, status }: PointReport, office: PointReport['fieldOffice'], said: string): HTMLElement[] {
  const item = (name: string, kind: string, note: string | undefined, source: HTMLElement | null, limit?: Status, over?: HTMLElement | null) => el('li', {},
    el('strong', { textContent: name }),
    el('div', { className: 'small' }, ...(limit && limit !== 'open' ? [chip(limit), ' '] : []), kind),
    // The rule already printed under the answer is not printed again.
    ...(note && note !== said ? [el('div', { textContent: note })] : []),
    ...(over ? [over] : []),
    ...(source ? [source] : []));
  const who = forest ? 'forest' : 'field office';
  const items = joined(strictestFirst(restrictions)).map(({ kinds, name, status: limit, note, sourceUrl, expires }) =>
    item(name, kinds.join(', '), note, sourceUrl ? link(sourceUrl, `${sourceUrl.includes('fs.usda.gov') ? 'Forest Service' : 'BLM'} page for ${name.split(' · ')[0]}`) : office && link(office.url, office.name), limit, ended(expires, who)));
  if (forest && (status === 'open' || status === 'check')) items.push(item('Driving off the road', 'Forest rule', FORESTS[forest.forest].offRoad, link(mvumUrl(forest.forest), `Motor Vehicle Use Maps, ${FORESTS[forest.forest].name}`)));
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
