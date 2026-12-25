import overrides from '../../rules/overrides.json';
import { FORESTS } from '../forests.ts';
import { closeButton, el, ended, link } from './el.ts';
import { icon } from './icons.ts';

const GENERAL = 'https://www.blm.gov/nevada/recreation';
const SOUTH = 'https://blm.gov/southern-nevada-district-recreation';
const CAMPING = 'https://www.blm.gov/programs/recreation/camping';
const FIRE = 'https://www.nevadafireinfo.org/restrictions';

type Rule = [text: string, href: string, source: string, expires?: string];
type Group = [heading: string, items: Rule[]];

/** What applies everywhere: always open. */
const STATEWIDE: Group[] = [
  ['Fires and stoves', [
    ['Fire restrictions change by district and season. Look them up before any campfire, charcoal or stove.', FIRE, 'Nevada fire restrictions'],
  ]],
  ['Anywhere on BLM land in Nevada', [
    ['Stay up to 14 days in any 28, unless posted otherwise. Then move at least 25 miles away.', SOUTH, 'BLM Southern Nevada recreation'],
    ['Do not leave belongings unattended for more than 10 days.', GENERAL, 'BLM Nevada recreation'],
    ['Use existing sites, and camp at least 200 feet from water.', 'https://www.blm.gov/sites/blm.gov/files/BLM%20Camping%20Guidelines.pdf', 'BLM Camping Guidelines (PDF)'],
    ['Stay on designated roads, and out of any area posted closed to camping.', CAMPING, 'BLM Camping on Public Lands'],
  ]],
  ['Anywhere in a National Forest', [
    ["Cars must stay on the roads shown on the forest's Motor Vehicle Use Map.", 'https://www.fs.usda.gov/r04/humboldt-toiyabe/maps-guides', 'Humboldt-Toiyabe maps'],
  ]],
];

/** What differs from place to place: folded until asked for. */
const LOCAL: [summary: string, groups: Group[]][] = [
  ['By forest', [
    ['Stay limits', overrides.filter(({ match }) => match.forest).map(({ match, note, sourceUrl, expires }): Rule => [`${FORESTS[match.forest!].name}: ${note.replace('Stay limit: ', '')}`, sourceUrl, `${FORESTS[match.forest!].name.replace(/ National Forests?| Management Unit| \(formerly.*/, '')} order`, expires])],
  ]],
  ['By BLM office', [
    ['Closed to camping', [
      ['Las Vegas Valley: closed to camping. The edge on this map is approximate.', SOUTH, 'BLM closure map'],
      ['Sierra Front Field Office: parts of the Reno, Carson City, Douglas County and Lyon County areas are closed, and are not drawn here.', 'https://blm.gov/office/carson-city-district-office', 'BLM closure maps'],
      ['Red Rock Canyon: camp only in the campground.', 'https://blm.gov/site-page/nevada-RRCNCA-recreation', 'BLM Red Rock Canyon'],
    ]],
    ['Designated sites only', [
      ['Sand Mountain: camp only in the designated area, with the fee paid. No camping within 3 miles of the recreation area.', 'https://www.govinfo.gov/content/pkg/FR-2003-02-10/pdf/03-3168.pdf', 'Sand Mountain rules'],
      ['High Rock Canyon and Soldier Meadows: designated campsites only.', 'https://www.blm.gov/black-rock-desert-high-rock-canyon-emigrant-trails-nca', 'BLM Black Rock Desert'],
    ]],
    ['Different stay limits', [
      ['Water Canyon near Winnemucca, Zone 1: 3 days.', 'https://www.govinfo.gov/content/pkg/FR-2014-02-18/pdf/2014-03386.pdf', 'Water Canyon rules'],
    ]],
  ]],
];

const group = ([heading, items]: Group): HTMLElement[] => [
  el('h3', { textContent: heading }),
  el('ul', {}, ...items.map(([text, href, source, expires]) => el('li', {}, `${text} `, link(href, source), ...[ended(expires, 'forest')].filter((note) => note !== null)))),
];

export function createRules(): HTMLElement[] {
  const dialog = el('dialog', { id: 'rules' });
  dialog.append(
    closeButton(() => dialog.close()),
    el('h2', { textContent: 'Camping rules' }),
    ...STATEWIDE.flatMap(group),
    ...LOCAL.map(([summary, groups]) => el('details', {}, el('summary', {}, summary, el('span', { textContent: `${groups.reduce((n, [, items]) => n + items.length, 0)} rules` })), ...groups.flatMap(group))),
    el('p', { className: 'small', textContent: 'Fire restrictions change often and are not shown on this map. Local closures may not be either. Ask the field office or ranger station: it has the final word.' }),
    el('button', { type: 'button', textContent: 'Close', className: 'primary', onclick: () => dialog.close() }),
  );
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return [el('button', { type: 'button', id: 'rules-button', className: 'tile', onclick: () => dialog.showModal() }, icon('rules'), el('span', {}, el('span', { className: 'long', textContent: 'Camping rules' }), el('span', { className: 'short', textContent: 'Rules' }))), dialog];
}
