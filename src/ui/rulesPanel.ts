import overrides from '../../rules/overrides.json';
import { FORESTS } from '../forests.ts';
import { closeButton, el, ended, link } from './el.ts';
import { icon } from './icons.ts';

const GENERAL = 'https://www.blm.gov/programs/recreation/recreation-activities/california';
const CAMPING = 'https://www.blm.gov/programs/recreation/camping';
const FOREST = 'https://www.fs.usda.gov/r05/recreation/dispersed-camping';
const N = 'https://www.blm.gov/programs/national-conservation-lands/california/';

type Rule = [text: string, href: string, source: string, expires?: string];
type Group = [heading: string, items: Rule[]];

/** What applies everywhere: always open. */
const STATEWIDE: Group[] = [
  ['Fires and stoves', [
    ['You need a free California Campfire Permit, all year, for campfires, charcoal, gas stoves and lanterns outside developed sites. Fire restrictions can still ban them.', 'https://permit.preventwildfiresca.org/', 'Get the campfire permit'],
  ]],
  ['Anywhere on BLM land in California', [
    ['Stay up to 14 days in any 28, unless posted otherwise. Then move at least 25 miles away.', GENERAL, 'BLM California recreation'],
    ['Use existing sites, and camp at least 200 feet from water.', 'https://www.blm.gov/sites/blm.gov/files/BLM%20Camping%20Guidelines.pdf', 'BLM Camping Guidelines (PDF)'],
    ['Camp near the road, within 150 feet of a designated route, and not within a mile of a campground, trailhead or picnic area.', CAMPING, 'BLM Camping on Public Lands'],
  ]],
  ['Anywhere in a National Forest', [
    ['Camp at least 150 feet from water, and not near campgrounds, picnic areas or trailheads.', FOREST, 'Forest Service California: dispersed camping'],
    ["Cars must stay on the roads shown on the forest's Motor Vehicle Use Map. On most forests you may park within one vehicle length of the road; on Klamath and Modoc, up to 30 feet.", 'https://www.fs.usda.gov/r05/data-tools/interactive-maps/mvum-finder', 'Find a Motor Vehicle Use Map'],
  ]],
];

/** What differs from place to place: folded until asked for. */
const LOCAL: [summary: string, groups: Group[]][] = [
  ['By forest', [
    ['Stay limits', overrides.filter(({ match }) => match.forest).map(({ match, note, sourceUrl, expires }): Rule => [`${FORESTS[match.forest!].name}: ${note.replace('Stay limit: ', '')}`, sourceUrl, `${FORESTS[match.forest!].name.replace(/ National Forests?| Management Unit| \(formerly.*/, '')} order`, expires])],
  ]],
  ['By BLM office', [
    ['Closed by court order: West Mojave', [
      ['BLM routes in desert tortoise habitat are closed to recreational driving (since March 24, 2026). County roads and highways remain open. Check the BLM page before driving in. Checked December 10, 2026.', 'https://www.blm.gov/california/wmrnp', 'BLM West Mojave route network'],
    ]],
    ['Different stay limits', [
      ['Bishop Field Office: 14 days a year.', 'https://www.blm.gov/office/bishop-field-office', 'BLM Bishop Field Office'],
      ['Mother Lode Field Office: 14 days in any 90.', 'https://www.blm.gov/office/mother-lode-field-office', 'BLM Mother Lode Field Office'],
      ['Central Coast Field Office: 14 days in any three months.', 'https://www.blm.gov/visit/panoche-hills', 'BLM Panoche Hills'],
    ]],
    ['Permit needed', [
      ['Alabama Hills: free permit, designated sites only.', N + 'alabama-hills-national-scenic-area', 'BLM Alabama Hills'],
      ['Clear Creek: vehicle permit, plus a free permit for the Serpentine ACEC.', 'https://www.blm.gov/visit/clear-creek', 'BLM Clear Creek'],
      ['King Range Wilderness: overnight permit all year.', N + 'king-range-national-conservation-area', 'BLM King Range'],
      ['Rand Mountains: free permit, designated areas only.', 'https://www.blm.gov/sites/default/files/docs/2026-03/RandMountainsManagementArea_Brochure_Final_23March2026_saa_508.pdf', 'BLM Rand Mountains brochure (PDF)'],
      ['Long-Term Visitor Areas: fee permit September 15 to April 15. The rest of the year the 14-day limit applies, and Imperial Dam still charges.', 'https://www.blm.gov/visit/midland-long-term-visitor-area', 'BLM Long-Term Visitor Area rules'],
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
