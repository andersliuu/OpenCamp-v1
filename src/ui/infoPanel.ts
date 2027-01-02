import { FORESTS, forestUrl, mvumUrl } from '../forests.ts';
import { strength, type CellCoverage, type Signal } from '../geo/cell.ts';
import { isCampRule } from '../geo/camp.ts';
import { cragMarks, cragUrl, type Crag } from '../geo/crags.ts';
import { doubtAt, notConfirmed, unconfirmedHere, undrawn } from '../geo/doubt.ts';
import { AGENCY, CAMP, MILITARY, PARK, STATUS, UNMAPPED } from '../style.ts';
import type { LngLat, Nearby, PointReport, Restriction, Spot, Status } from '../types.ts';
import { el, ended, endedOn, link, longDate, row } from './el.ts';
import { icon, type Icon } from './icons.ts';

const KIND: Record<Restriction['kind'], string> = {
  wilderness: 'Wilderness', wsa: 'Wilderness study area', acec: 'Area of Critical Environmental Concern', srma: 'Special recreation area',
  nlcs: 'National monument or conservation area', recsite: 'Recreation site', closure: 'Route closure', override: 'Local rule',
};
const NEARBY: Record<Nearby['label'], string> = { water: 'Water', 'dump station': 'Dump station', gas: 'Gas', spring: 'Spring' };
const SEVERITY = Object.keys(STATUS);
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

/** Of two as strict, the one that tells of a closure the map does not draw: a stay limit must not hide it. */
const strictestFirst = (rules: Restriction[]) => [...rules].sort((a, b) => SEVERITY.indexOf(b.status) - SEVERITY.indexOf(a.status) || Number(!!b.unmapped) - Number(!!a.unmapped));

/**
 * The answer, for the top of the panel and the hover card: the swatch of what is under the pin, the answer in a few words,
 * whose land it is, and the strictest rule that applies there.
 */
export interface Answer { swatch: string; title: string; where: string; rule: string; over?: string; unconfirmed?: boolean; cautions?: string[] } // over: that the order behind the rule has ended; cautions: what the map does not know here, each a full sentence

const UNSURE = { rules: { title: 'Rules not checked', flag: 'Not checked' }, closures: { title: 'Closures not mapped', flag: 'Closures not mapped' } };
/** What to say in place of "open" where that is in doubt, or null. */
const unsure = (report: PointReport) => { const doubt = report.camp ? null : doubtAt(report); return doubt && UNSURE[doubt]; };

/** The forests that keep campers a distance away from campgrounds say so at the end of the note. */
const CLEAR = /This forest allows no camping within (.+) of one\.$/;
/** The campground rule as it reads from where the pin is. In the campground itself only the forest's distance is left to say; around it, that this is too close. */
function reworded(restrictions: Restriction[], camp: PointReport['camp']): Restriction[] {
  return restrictions.flatMap((r) => {
    if (!isCampRule(r)) return [r];
    const clear = CLEAR.exec(r.note!)?.[1];
    if (camp) return clear ? [{ ...r, note: `Outside the campground, this forest allows no camping within ${clear} of it.` }] : [];
    return [clear ? { ...r, note: `Too close to this campground: the forest allows no camping within ${clear} of one.` } : r];
  });
}

export function answerFor(report: PointReport): Answer {
  const { agency, status, military, park, fieldOffice, forest, camp } = report, restrictions = reworded(report.restrictions, camp);
  if (camp) {
    return {
      swatch: 'land camp', title: CAMP.answer, where: [camp, forest ? FORESTS[forest.forest].name : agency && 'BLM land'].filter(Boolean).join(', '),
      rule: CAMP.rule, cautions: undrawn(report) ? [UNMAPPED] : [],
    };
  }
  if (agency && status) {
    const ranked = strictestFirst(restrictions);
    // Rules for a whole forest, district or office say nothing about where this is.
    const area = ranked.find((r) => r.kind !== 'override')?.name;
    const owner = forest ? FORESTS[forest.forest].name : 'BLM land';
    const unconfirmed = unconfirmedHere(ranked);
    const lead = ranked.find((r) => r.note && !notConfirmed(r));
    return {
      swatch: `land ${agency.toLowerCase()} ${unsure(report) ? 'unsure' : restrictions.some((r) => r.nca) && restrictions.every((r) => r.nca || r.status !== 'no') ? 'nca' : status}`, title: unsure(report)?.title ?? STATUS[status].answer,
      where: [owner, area ?? (forest ? forest.district : fieldOffice?.name)].filter(Boolean).join(', '),
      // "Rules not confirmed" is no rule. The line is a real one, and the doubt gets a line of its own.
      // Where they are not confirmed, the statewide rule is not offered in their place: it would read as permission.
      rule: lead?.note ?? (status !== 'open' ? STATUS[status].meaning : unconfirmed ? '' : USUAL[agency]),
      over: endedOn(lead?.expires),
      unconfirmed,
      cautions: [
        ...(undrawn(report) ? [UNMAPPED] : []),
        ...(unconfirmed ? [`The camping rules for this area are not confirmed. Ask the ${forest ? 'ranger station' : 'field office'} before you camp.`] : []),
      ],
    };
  }
  if (military) return { swatch: 'land military', title: MILITARY.answer, where: military.name ?? 'Military land', rule: MILITARY.meaning };
  if (park) {
    const [own] = restrictions;
    if (own) return { swatch: `land ${own.status}`, title: STATUS[own.status].answer, where: own.name, rule: own.note! };
    return { swatch: 'land park', title: PARK.answer, where: park.name ?? PARK.band, rule: PARK.meaning };
  }
  // The offices cover all of Nevada.
  return fieldOffice
    // Not "not public land": state parks, wildlife areas and city land are public, and the map draws them as other public land.
    ? { swatch: 'land none', title: 'Not covered by this map', where: 'Not BLM or National Forest land', rule: 'It may be state, local or other public land, tribal land or private land. This map cannot say whether you may camp here.' }
    : { swatch: 'land none', title: 'Outside Nevada', where: 'This map only covers Nevada', rule: '' };
}

/** The answer as one line for a screen reader: with its doubts, so that nobody hears "Open to camping" without the warning that is printed under it. */
export const spoken = ({ title, where, rule, over, cautions = [] }: Answer): string => [`${title}.`, `${where}.`, rule, over, ...cautions].filter(Boolean).join(' ');

/** The same in a word or two, for the flag on the pin. */
export function flagFor(report: PointReport): string {
  const { agency, status, military, park, fieldOffice, camp, restrictions } = report;
  if (camp) return CAMP.label;
  if (agency && status) return unsure(report)?.flag ?? STATUS[status].label;
  return military ? MILITARY.label : park ? (restrictions[0] ? STATUS[restrictions[0].status].label : PARK.label) : fieldOffice ? 'Not covered' : 'Outside Nevada';
}

/** In a campground, a rule against camping is about the land around it. */
const chip = (status: Status, camp = false) => el('span', { className: 'chip' }, el('span', { className: `land ${status}` }), camp && status === 'no' ? 'No dispersed camping' : STATUS[status].label);

/** There is no list of which campgrounds take reservations in the data, so this searches for the name. */
const reservations = (camp: string) => `https://www.recreation.gov/search?q=${encodeURIComponent(camp)}`;

const OPEN_RULES = 2; // shown before "Show all"

/** What renderInfo() leaves to others: showing the nearest open land, opening the statewide rules, and saving the point. noServices: the list of water and services did not load; toggle says whether it is saved now, or null if it could not be; landDate: when the land data was downloaded. */
export interface Actions { onShowNearest: () => void; onAllRules?: () => void; save?: { saved: boolean; toggle: () => boolean | null }; noServices?: boolean; cell?: CellCoverage | null; landDate?: string }
/** The two parts that go online: the short weather for the overview, and all of it for its own tab. */
export interface Live { glance: HTMLElement; full: HTMLElement }

/**
 * The answer with what to do about it, my spot, then four tabs. The overview has everything worth knowing at once: the rules, the weather,
 * what is nearby, who to call, and the small print. Each of the others shows one part in full.
 */
export function renderInfo(report: PointReport, [lng, lat]: LngLat, on: Actions, spot?: Spot, nearby: Nearby[] = [], live?: Live, crags?: Crag[]): HTMLElement {
  const { agency, status, fieldOffice, forest, campground, camp, nearestBlm, nearestOpen } = report;
  const { swatch, title, where, rule, over, cautions = [] } = answerFor(report);
  const office = forest ? { name: FORESTS[forest.forest].name, url: forestUrl(forest.forest) } : fieldOffice;
  const block = (heading: string, ...children: (Node | string)[]) => el('section', {}, el('h3', { textContent: heading }), ...children);

  const crossing = nearestBlm?.crossesMilitary ? 'BLM land' : nearestOpen?.crossesMilitary ? 'open land' : null;
  // BLM land that is closer than the nearest open land is worth its own line: it may be walk-in or permit land.
  const closerBlm = nearestBlm && nearestOpen && nearestOpen.miles - nearestBlm.miles >= 0.05;
  const around = (icons: boolean) => {
    const distance = (name: Icon, label: string, detail: string, { miles, bearing }: { miles: number; bearing: string }) => row(icons ? name : null, label, detail, `${formatMiles(miles)} mi`, bearing);
    return [
      ...(nearestOpen ? [distance('open land', 'Open land', AGENCY[nearestOpen.agency], nearestOpen)] : []),
      ...(closerBlm ? [distance('open land', 'BLM land', 'not all open', nearestBlm)] : []),
      ...(campground && !camp && !spot?.category ? [row(icons ? 'campground' : null, campground, 'campground', 'within 200 m')] : []),
      ...nearby.map((place) => distance(place.label, NEARBY[place.label], place.what, place)),
      ...(crossing ? [el('p', { className: 'warning', textContent: `The direct line to the nearest ${crossing} crosses a closed military range. The real route may be much longer.` })] : []),
      ...(nearestOpen ? [el('button', { type: 'button', textContent: 'Show nearest open land', onclick: on.onShowNearest }), el('p', { className: 'small', textContent: 'The dashed line on the map runs straight to it.' })] : []),
    ];
  };

  // The files end at the state line: beyond it, "none" would only mean that nobody looked.
  const signal = agency || fieldOffice ? on.cell?.at([lng, lat]) : null;
  const inFull = ({ dbm, car }: Signal, word: string) => `${word[0].toUpperCase()}${word.slice(1)}, ${car ? 'in a car too' : 'outdoors only'} (${dbm} dBm)`;
  const carriers = () => signal!.map(({ carrier, signal: s }) => el('p', { className: 'carrier' }, el('span', { textContent: carrier }), el('span', { textContent: s ? inFull(s, strength(s)) : 'None reported' })));
  /** Each carrier's signal, with where it comes from. Nothing without the file. */
  const cell = () => {
    return signal ? [block('Cell signal', ...carriers(),
      el('p', { className: 'small', textContent: 'Reported by the carriers to the FCC, to about 250 m. Real signal is often worse, above all in canyons.' }))] : [];
  };

  /** The same right under the answer, on every tab: only seen while the map shows the cell signal (body.cell-only), when it is what the click asked about. */
  const cellNow = () => (on.cell ? [Object.assign(block('Cell signal here', ...(signal ? carriers() : [el('p', { textContent: 'This map only has cell signal for Nevada.' })])), { className: 'cell-now' })] : []);

  /** The same in a line, among the first things said. */
  const cellLine = () => {
    if (!signal) return [];
    const said = signal.some(({ signal: s }) => s) ? signal.map(({ carrier, signal: s }) => `${carrier} ${s ? strength(s) : 'none'}`).join(', ') : 'none from any carrier';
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
    className: camp || (status && status !== 'no') ? 'button primary' : 'button' }, icon('directions'), 'Directions');

  const officeLine = () => (office ? [block(forest ? 'Forest office' : 'Field office', el('p', {}, link(office.url, office.name), forest?.district ? `, ${forest.district}` : ''))] : []);
  const doubts = () => cautions.map((text) => el('p', { className: 'rule caution' }, icon('alert'), el('span', { textContent: text })));
  const nearbyRows = around(true);

  return el('div', { className: 'info' },
    el('header', { className: `answer ${swatch.replace('land ', '')}` },
      el('p', { className: 'label' }, 'Can I camp here?', ' ', el('span', { className: 'number', textContent: coords })),
      el('h2', { textContent: title }),
      el('span', { className: `${swatch} swatch` }),
      el('p', { className: 'where', textContent: where }),
      el('div', { className: 'actions' }, directions, ...(on.save ? [save] : []), copy, share)),
    ...cellNow(),
    ...(spot && !spot.own ? [el('section', { className: 'spot' }, el('h3', { textContent: spot.name }), el('p', { className: 'small', textContent: spot.lists.join(', ') }),
      ...(spot.category ? [el('p', { textContent: `Established campground: ${campground ?? spot.name}` })] : []),
      ...(spot.note ? [el('p', { textContent: spot.note })] : []),
      el('p', {}, link(spot.url, 'Open the saved place in Google Maps')))] : []),
    ...(crags?.length ? [cragSection(crags)] : []),
    ...tabs([
      ['overview', 'Overview', [
        // What decides the answer. On a phone it stays when the sheet is folded down.
        el('div', { className: 'lead' },
          // Where the doubt is the answer, it comes first.
          ...(unsure(report) ? doubts() : []),
          ...(rule ? [el('p', { className: 'rule' }, icon('rules'), el('span', { textContent: [rule, over].filter(Boolean).join(' ') }))] : []),
          ...(camp ? [el('p', { className: 'rule' }, icon('campground'), link(reservations(camp), 'Look for reservations on Recreation.gov'))] : []),
          ...(unsure(report) ? [] : doubts()),
          ...(nearestOpen ? [el('p', { className: 'rule' }, icon('open land'), el('span', { textContent: `Nearest open land: ${formatMiles(nearestOpen.miles)} mi ${nearestOpen.bearing} (${AGENCY[nearestOpen.agency]})` }))] : []),
          ...cellLine()),
        ...(agency || (report.park && report.restrictions.length) ? [Object.assign(block('Rules here', ...rules(report, office, rule)), { className: 'here' })] : []),
        ...(live ? [live.glance] : []),
        ...(nearbyRows.length ? [block('Nearby', ...around(false))] : []),
        el('footer', {}, el('p', {}, on.landDate ? `Land data from ${longDate(on.landDate)}. ` : '', 'A planning aid: boundaries are approximate, and most local closures and all fire restrictions are not shown. The local office has the final word',
          ...(office ? [': ', link(office.url, office.name), forest?.district ? `, ${forest.district}.` : '.'] : ['.']))),
      ]],
      ['rules', 'Rules', [
        ...(agency || (report.park && report.restrictions.length) ? [block('Rules here', ...doubts(), ...rules(report, office))] : [el('p', { textContent: rule || 'No rules on record here.' })]),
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

/** Whose page a source is, where it is not BLM's. */
const PUBLISHERS = [['fs.usda.gov', 'Forest Service'], ['gomtcharleston.com', 'Mt. Charleston visitor'], ['fws.gov', 'Fish and Wildlife Service'], ['nps.gov', 'Park Service']] as const;

/** The strictest first. said: the rule already printed above, which is not printed again; without it, the list is complete and nothing is folded. */
function rules({ restrictions, forest, status, camp }: PointReport, office: PointReport['fieldOffice'], said?: string): HTMLElement[] {
  const item = (name: string, kind: string, note: string | undefined, source: HTMLElement | null, limit?: Status, over?: HTMLElement | null) => el('li', {},
    el('strong', { textContent: name }), ' ',
    ...(limit && limit !== 'open' ? [chip(limit, !!camp), ' '] : []), el('span', { className: 'small', textContent: kind }),
    ...(note && note !== said ? [el('p', { textContent: note })] : []),
    ...(over ? [over] : []), ' ',
    ...(source ? [source] : []));
  /** Short to look at; a screen reader hears which page it is. */
  const page = (url: string, whose: string, name: string) => { const a = link(url, `${whose} page`); a.append(el('span', { className: 'sr-only', textContent: ` for ${name}` })); return a; };
  const who = forest ? 'forest' : 'field office';
  const items = joined(strictestFirst(reworded(restrictions, camp))).map(({ kinds, name, status: limit, note, sourceUrl, expires }) =>
    item(name, kinds.join(', '), note, sourceUrl ? page(sourceUrl, PUBLISHERS.find(([host]) => sourceUrl.includes(host))?.[1] ?? 'BLM', name.split(' · ')[0]) : office && link(office.url, office.name), limit, ended(expires, who)));
  if (forest && !camp && (status === 'open' || status === 'check')) items.push(item('Driving off the road', 'Forest rule', FORESTS[forest.forest].offRoad, link(mvumUrl(forest.forest), `Motor Vehicle Use Maps, ${FORESTS[forest.forest].name}`)));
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
