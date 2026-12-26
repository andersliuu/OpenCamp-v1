import { FORESTS, forestUrl, mvumUrl } from '../forests.ts';
import { REACH, type CellCoverage } from '../geo/cell.ts';
import { cragMarks, cragUrl, type Crag } from '../geo/crags.ts';
import { AGENCY, MILITARY, PARK, STATUS, UNCHECKED, UNMAPPED } from '../style.ts';
import type { LngLat, Nearby, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, ended, endedOn, link, longDate, row } from './el.ts';
import { icon, type Icon } from './icons.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};
const NEARBY: Record<Nearby['label'], string> = { water: 'Water', 'dump station': 'Dump station', gas: 'Gas', spring: 'Spring' };
const SEVERITY = Object.keys(STATUS);
/** The words of a note that says nobody knows the rule, here or in the rest of its area. tests/rules.test.ts lists every note on open land with what it answers. */
const UNCONFIRMED = /not confirmed|rules may apply/i;
/** What applies on open land that has no rule of its own: the statewide rules, as in the Camping rules window. */
const USUAL = { BLM: 'Stay up to 14 days in any 28, unless posted otherwise.', USFS: 'Camp at least 150 feet from water, and not near campgrounds, picnic areas or trailheads.' };

export function formatMiles(miles: number): string {
  if (miles < 0.05) return 'less than 0.1';
  return miles < 9.95 ? miles.toFixed(1) : miles.toFixed(0);
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** What is on a crag, in words: "42 routes: 30 sport, 12 trad" with its grades, if OpenBeta has them. */
export function cragLines([, , name, where, routes, , sport, trad, boulders, grades]: Crag): { name: string; where: string; routes: string; summary: string } {
  const kinds = [sport && `${sport} sport`, trad && `${trad} trad`, boulders && count(boulders, 'boulder problem')].filter(Boolean) as string[];
  // One kind only: its count is the crag's, whatever the kinds add up to (a route can be led and top-roped).
  const said = kinds.length > 1 ? `${count(routes, 'route')}: ${kinds.join(', ')}` : boulders ? count(routes, 'boulder problem') : count(routes, sport ? 'sport route' : trad ? 'trad route' : 'route');
  return { name, where, routes: said, summary: [said, grades].filter(Boolean).join(' · ') };
}

/** A place with one crag or several on the same point: what to call it, and what is there in a line. */
export function placeLines(here: Crag[]): { name: string; summary: string } {
  if (here.length === 1) return cragLines(here[0]);
  const [{ name, n, routes }] = cragMarks(here);
  return { name, summary: `${n} crags on this point · ${count(routes, 'route')}` };
}

const strictestFirst = (rules: Restriction[]) => [...rules].sort((a, b) => SEVERITY.indexOf(b.status) - SEVERITY.indexOf(a.status));

/**
 * The answer, for the top of the panel and the hover card: the swatch of what is under the pin, the answer in a few words,
 * whose land it is, and the strictest rule that applies there.
 */
export interface Answer { swatch: string; title: string; where: string; rule: string; over?: string; doubted?: boolean; cautions?: string[] } // over: that the order behind the rule has ended, if it has. cautions: what the map does not know here, each a full sentence. doubted: they decide the answer, so they come before the rule

const isUnconfirmed = (rules: Restriction[]) => rules.some((r) => UNCONFIRMED.test(r.note ?? ''));
/** Some of what is closed here is not drawn: somewhere in the ranger district, or in an area around this point. */
const isUnmapped = ({ forest, restrictions }: PointReport) => !!forest?.unmapped || restrictions.some((r) => r.unmapped);
/** Open land that nobody can vouch for, and why; null where the answer stands. A closure that is known to exist outweighs rules nobody has read. */
const doubtAbout = (report: PointReport) =>
  report.status !== 'open' ? null : isUnmapped(report) ? UNMAPPED : isUnconfirmed(report.restrictions) ? UNCHECKED : null;

export function answerFor(report: PointReport): Answer {
  const { agency, status, military, park, fieldOffice, forest, restrictions } = report;
  if (agency && status) {
    const ranked = strictestFirst(restrictions);
    // Rules for a whole forest, district or office say nothing about where this is.
    const area = ranked.find((r) => r.kind !== 'override')?.name;
    const owner = forest ? FORESTS[forest.forest].name : 'BLM land';
    const doubt = doubtAbout(report);
    // "Rules not confirmed" is no rule. The line is a real one, and the doubt gets a line of its own.
    const lead = ranked.find((r) => r.note && !UNCONFIRMED.test(r.note));
    return {
      swatch: `land ${agency.toLowerCase()} ${status}`, title: (doubt ?? STATUS[status]).answer,
      where: [owner, area ?? (forest ? forest.district : fieldOffice?.name)].filter(Boolean).join(', '),
      rule: lead?.note ?? (status === 'open' ? USUAL[agency] : STATUS[status].meaning),
      over: endedOn(lead?.expires),
      doubted: !!doubt,
      cautions: [
        ...(isUnmapped(report) ? [UNMAPPED.caution[agency]] : []),
        // Stricter land has a rule that was checked, and only this part of it was not.
        ...(!isUnconfirmed(ranked) ? [] : doubt ? [UNCHECKED.caution] : [`An area here has rules of its own that are not confirmed. Ask the ${forest ? 'ranger station' : 'field office'} before you rely on this.`]),
      ],
    };
  }
  if (military) return { swatch: 'land military', title: MILITARY.answer, where: military.name ?? 'Military land', rule: MILITARY.meaning };
  if (park) return { swatch: 'land park', title: PARK.answer, where: park.name ?? PARK.band, rule: PARK.meaning };
  // The offices cover all of Nevada.
  return fieldOffice
    // Not "not public land": state parks, wildlife areas and city land are public, and the map draws them as other public land.
    ? { swatch: 'land none', title: 'Not covered by this map', where: 'Not BLM or National Forest land', rule: 'It may be state, local or other public land, tribal land or private land. This map cannot say whether you may camp here.' }
    : { swatch: 'land none', title: 'Outside Nevada', where: 'This map only covers Nevada', rule: '' };
}

/** The answer as one line for a screen reader: with its doubts, in the order of the panel. */
export const spoken = ({ title, where, rule, over, doubted, cautions = [] }: Answer): string => [`${title}.`, `${where}.`, ...(doubted ? [...cautions, rule, over] : [rule, over, ...cautions])].filter(Boolean).join(' ');

/** The same in a few words, for the flag on the pin. */
export function flagFor(report: PointReport): string {
  const { agency, status, military, park, fieldOffice } = report;
  if (agency && status) return doubtAbout(report)?.answer ?? STATUS[status].label;
  return military ? MILITARY.label : park ? PARK.label : fieldOffice ? 'Not covered' : 'Outside Nevada';
}

const chip = (status: Status) => el('span', { className: 'chip' }, el('span', { className: `land ${status}` }), STATUS[status].label);

const OPEN_RULES = 2; // shown before "Show all"

/** What renderInfo() leaves to others: showing the nearest open land, opening the statewide rules, and saving the point. noServices: the list of water and services did not load; toggle says whether it is saved now, or null if it could not be; landDate: when the land data was downloaded. */
export interface Actions { onShowNearest: () => void; onAllRules?: () => void; save?: { saved: boolean; toggle: () => boolean | null }; noServices?: boolean; landDate?: string; cell?: CellCoverage | null }
/** The two parts that go online: the short weather for the overview, and all of it for its own tab. */
export interface Live { glance: HTMLElement; full: HTMLElement }

/**
 * The answer with what to do about it, my spot, then four tabs. The overview has everything worth knowing at once: the rules, the weather,
 * what is nearby, who to call, and the small print. Each of the others shows one part in full.
 */
export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: Actions, spot?: Spot, nearby: Nearby[] = [], live?: Live, crags?: Crag[]): HTMLElement {
  const { agency, status, fieldOffice, forest, campground, nearestBlm, nearestOpen } = report;
  const { swatch, title, where, rule, over, doubted, cautions = [] } = answerFor(report);
  const office = forest ? { name: FORESTS[forest.forest].name, url: forestUrl(forest.forest) } : fieldOffice;
  const block = (heading: string, ...children: (Node | string)[]) => el('section', {}, el('h3', { textContent: heading }), ...children);

  // The nearest land in the colour of open land. What it answers itself ("Closures not mapped", say) is not looked up, so nothing here calls it open.
  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'land that may be open' : null;
  // BLM land that is closer than the nearest open land is worth its own line: it may be walk-in or permit land.
  const closerBlm = nearestBlm && nearestOpen && nearestOpen.miles - nearestBlm.miles >= 0.05;
  const around = (icons: boolean) => {
    const distance = (name: Icon, label: string, detail: string, { miles, bearing }: { miles: number; bearing: string }) => row(icons ? name : null, label, detail, `${formatMiles(miles)} mi`, bearing);
    return [
      ...(nearestOpen ? [distance('open land', 'May be open', AGENCY[nearestOpen.agency], nearestOpen)] : []),
      ...(closerBlm ? [distance('open land', 'BLM land', 'not all open', nearestBlm)] : []),
      ...(campground && !spot?.category ? [row(icons ? 'campground' : null, campground, 'campground', 'within 200 m')] : []),
      ...nearby.map((place) => distance(place.label, NEARBY[place.label], place.what, place)),
      ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
      ...(nearestOpen ? [el('button', { type: 'button', textContent: 'Show nearest land that may be open', onclick: on.onShowNearest }), el('p', { className: 'small', textContent: 'The dashed line on the map runs straight to it.' })] : []),
    ];
  };

  /** Each carrier's reach, with where it comes from. Nothing without the file. */
  const cell = () => {
    const found = on.cell?.at([lng, lat]);
    return found ? [block('Cell signal', ...found.map(({ carrier, reach }) => el('p', { className: 'carrier' }, el('span', { textContent: carrier }), el('span', { textContent: REACH[reach] }))),
      el('p', { className: 'small', textContent: 'Reported by the carriers to the FCC, to about 500 m. Real signal is often worse, above all in canyons.' }))] : [];
  };

  /** The same in a line, among the first things said. */
  const cellLine = () => {
    const found = on.cell?.at([lng, lat]);
    if (!found) return [];
    const said = found.some(({ reach }) => reach) ? found.map(({ carrier, reach }) => `${carrier} ${['none', 'outdoors only', 'yes'][reach]}`).join(', ') : 'none from any carrier';
    return [el('p', { className: 'rule signal' }, icon('signal'), el('span', { textContent: `Cell signal reported: ${said}` }))];
  };

  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const saveName = el('span', { className: 'said' });
  const save = el('button', { type: 'button', className: 'save', onclick: () => {
    const now = on.save!.toggle();
    if (now !== null) showSaved(now);
    say(save, saveName, now === null ? 'This browser keeps nothing' : now ? 'Saved on this device' : 'Removed');
  } }, icon('heart'), saveName);
  const showSaved = (saved: boolean) => { save.setAttribute('aria-pressed', String(saved)); save.title = saved ? 'Remove from my spots' : 'Save'; saveName.textContent = 'Save'; };
  showSaved(on.save?.saved ?? false);
  const shareName = el('span', { className: 'said', textContent: 'Share' });
  const share = el('button', { type: 'button', title: 'Share', onclick: async () => {
    const url = `${location.origin}${location.pathname}#${lat.toFixed(5)},${lng.toFixed(5)}`;
    // Where the device has nothing to share with, or fails, the link goes to the clipboard. Closing its window is not failing.
    try { if (navigator.share) return await navigator.share({ title: `OpenCamp: ${title}`, url }); } catch (error) { if ((error as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); say(share, shareName, 'Link copied'); } catch { say(share, shareName, 'Copy failed'); }
  } }, icon('share'), shareName);
  const copied = el('span', { className: 'said', textContent: 'Copy location' });
  const copy = el('button', { type: 'button', title: 'Copy location', onclick: async () => {
    try { await navigator.clipboard.writeText(coords); say(copy, copied, 'Copied'); } catch { say(copy, copied, 'Copy failed'); }
  } }, icon('copy'), copied);
  const directions = el('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(5)},${lng.toFixed(5)}`, target: '_blank', rel: 'noopener',
    // The main thing to do where camping is possible; elsewhere it is one button among others.
    className: status && status !== 'no' ? 'button primary' : 'button' }, icon('directions'), 'Directions');

  const officeLine = () => (office ? [block(forest ? 'Forest office' : 'Field office', el('p', {}, link(office.url, office.name), forest?.district ? `, ${forest.district}` : ''))] : []);
  // "Look them up before camping" comes with where to do that.
  const doubts = () => cautions.map((text) => el('p', { className: 'rule caution' }, icon('alert'),
    text === UNCHECKED.caution && office ? el('span', {}, text.replace(/\.$/, ': '), link(office.url, office.name), '.') : el('span', { textContent: text })));
  const ruleLine = rule ? [el('p', { className: 'rule' }, icon('rules'), el('span', { textContent: [rule, over].filter(Boolean).join(' ') }))] : [];
  const nearbyRows = around(true);

  return el('div', { className: 'info' },
    el('header', { className: `answer ${swatch.replace('land ', '')}` },
      el('p', { className: 'label' }, 'Can I camp here?', ' ', el('span', { className: 'number', textContent: coords })),
      el('h2', { textContent: title }),
      el('span', { className: `${swatch} swatch` }),
      el('p', { className: 'where', textContent: where }),
      el('div', { className: 'actions' }, directions, ...(on.save ? [save] : []), copy, share)),
    ...(spot && !spot.own ? [el('section', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }),
      ...(spot.category ? [el('p', { textContent: `Developed campground: ${campground ?? spot.name}` })] : []),
      ...(spot.note ? [el('p', { textContent: spot.note })] : []),
      el('p', {}, link(spot.url, 'Open the saved place in Google Maps')))] : []),
    ...(crags?.length ? [cragSection(crags)] : []),
    ...tabs([
      ['overview', 'Overview', [
        // What decides the answer. On a phone it stays when the sheet is folded down.
        el('div', { className: 'lead' },
          ...(doubted ? [...doubts(), ...ruleLine] : [...ruleLine, ...doubts()]),
          ...(nearestOpen ? [el('p', { className: 'rule' }, icon('open land'), el('span', { textContent: `Nearest land that may be open: ${formatMiles(nearestOpen.miles)} mi ${nearestOpen.bearing} (${AGENCY[nearestOpen.agency]})` }))] : []),
          ...cellLine()),
        ...(agency ? [Object.assign(block('Rules here', ...rules(report, office, rule)), { className: 'here' })] : []),
        ...(live ? [live.glance] : []),
        ...(nearbyRows.length ? [block('Nearby', ...around(false))] : []),
        el('footer', {}, el('p', {}, on.landDate ? `Land data from ${longDate(on.landDate)}. ` : '', 'A planning aid: boundaries are approximate, and most local closures and all fire restrictions are not shown. The local office has the final word',
          ...(office ? [': ', link(office.url, office.name), forest?.district ? `, ${forest.district}.` : '.'] : ['.']))),
      ]],
      ['rules', 'Rules', [
        ...(agency ? [block('Rules here', ...doubts(), ...rules(report, office))] : [el('p', { textContent: rule || 'No rules on record here.' })]),
        ...officeLine(),
        ...(on.onAllRules ? [block('Everywhere in Nevada', el('p', { textContent: 'Fires and stoves, stay limits, and how far to camp from water and roads.' }), el('button', { type: 'button', textContent: 'Open the camping rules', onclick: on.onAllRules }))] : []),
      ]],
      ['weather', 'Weather', live ? [live.full] : []],
      ['nearby', 'Nearby', [...cell(), ...(nearbyRows.length ? [block('Nearby', ...nearbyRows)] : [el('p', { textContent: on.noServices ? 'The list of water and services did not load.' : 'Nothing on record.' })])]],
    ]),
  );
}

const SHOWN_CRAGS = 6; // of several on one point, before "Show all"
const CLIMBING = 'Being on this map does not mean climbing is allowed. Closures and access rules are not shown.';

/** The crag that was clicked: what it is, where to read about its routes, and what this map does not know about it. Several on one point: each of them, the largest first. */
function cragSection(here: Crag[]): HTMLElement {
  const { name, summary } = placeLines(here);
  const title = el('h3', {}, icon('crag'), name), small = el('p', { className: 'small', textContent: CLIMBING });
  if (here.length === 1) {
    const [crag] = here;
    return el('section', { className: 'spot crag' }, title,
      ...(crag[3] ? [el('p', { className: 'small', textContent: crag[3] })] : []),
      el('p', { textContent: summary }),
      el('p', {}, link(cragUrl(crag[10]), 'About this crag on OpenBeta')), small);
  }
  const items = here.map((crag) => {
    const lines = cragLines(crag);
    // The place is named for the area most of them are in; one from another area says so.
    return el('li', {}, link(cragUrl(crag[10]), lines.name), ' ', el('span', { className: 'small', textContent: [lines.where !== name && lines.where, lines.summary].filter(Boolean).join(' · ') }));
  });
  const extra = items.slice(SHOWN_CRAGS), more = el('button', { type: 'button' });
  const show = (all: boolean) => {
    for (const li of extra) li.hidden = !all;
    more.textContent = all ? 'Show fewer' : `Show all ${items.length} crags`;
    more.setAttribute('aria-expanded', String(all));
  };
  more.onclick = () => show(more.getAttribute('aria-expanded') === 'false');
  show(false);
  return el('section', { className: 'spot crag' }, title, el('p', { textContent: summary }), el('ul', {}, ...items), ...(extra.length ? [more] : []), small);
}

/** Says for a moment, in place of the button's name, what a press did. */
function say(button: HTMLElement, name: HTMLElement, text: string): void {
  name.textContent = text;
  button.classList.add('told');
  const before = button.classList.contains('save') ? 'Save' : button.title; // a pressed button keeps its name: aria-pressed says the rest
  setTimeout(() => { name.textContent = before; button.classList.remove('told'); }, 2000);
}

/** Tabs as screen readers know them: one stop for the Tab key, and the arrow keys move between them. */
function tabs(views: [id: string, name: string, content: HTMLElement[]][]): HTMLElement[] {
  const panels = views.map(([id, , content], i) => {
    const panel = el('div', { id: `view-${id}`, className: 'view', hidden: i > 0, tabIndex: 0 }, ...content);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    return panel;
  });
  const buttons = views.map(([id, name], i) => {
    const button = el('button', { type: 'button', id: `tab-${id}`, textContent: name, onclick: () => choose(i) });
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', `view-${id}`);
    return button;
  });
  function choose(at: number) {
    buttons.forEach((button, i) => { button.setAttribute('aria-selected', String(i === at)); button.tabIndex = i === at ? 0 : -1; });
    panels.forEach((panel, i) => { panel.hidden = i !== at; });
  }
  const list = el('div', { className: 'tabs' }, ...buttons);
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'About this spot');
  list.addEventListener('keydown', (e) => {
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement), last = buttons.length - 1;
    const next = ({ ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last } as Record<string, number>)[e.key];
    if (at < 0 || next === undefined) return;
    e.preventDefault();
    choose(next);
    buttons[next].focus();
  });
  choose(0);
  return [list, ...panels];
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

/** The strictest first. said: the rule already printed above, which is not printed again; without it, the list is complete and nothing is folded. */
function rules({ restrictions, forest, status }: PointReport, office: PointReport['fieldOffice'], said?: string): HTMLElement[] {
  const item = (name: string, kind: string, note: string | undefined, source: HTMLElement | null, limit?: Status, over?: HTMLElement | null) => el('li', {},
    el('strong', { textContent: name }), ' ',
    ...(limit && limit !== 'open' ? [chip(limit), ' '] : []), el('span', { className: 'small', textContent: kind }),
    ...(note && note !== said ? [el('p', { textContent: note })] : []),
    ...(over ? [over] : []), ' ',
    ...(source ? [source] : []));
  /** Short to look at; a screen reader hears which page it is. */
  const page = (url: string, whose: string, name: string) => { const a = link(url, `${whose} page`); a.append(el('span', { className: 'sr-only', textContent: ` for ${name}` })); return a; };
  const who = forest ? 'forest' : 'field office';
  const items = joined(strictestFirst(restrictions)).map(({ kinds, name, status: limit, note, sourceUrl, expires }) =>
    item(name, kinds.join(', '), note, sourceUrl ? page(sourceUrl, sourceUrl.includes('fs.usda.gov') ? 'Forest Service' : 'BLM', name.split(' · ')[0]) : office && link(office.url, office.name), limit, ended(expires, who)));
  if (forest && (status === 'open' || status === 'check')) items.push(item('Driving off the road', 'Forest rule', FORESTS[forest.forest].offRoad, link(mvumUrl(forest.forest), `Motor Vehicle Use Maps, ${FORESTS[forest.forest].name}`)));
  if (!items.length) return [el('p', { textContent: 'No local rules on record.' })];
  const extra = said === undefined ? [] : items.slice(OPEN_RULES);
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
