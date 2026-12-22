import overrides from '../../rules/overrides.json';
import { FORESTS } from '../forests.ts';
import { el, ended, link } from './el.ts';

const GENERAL = 'https://www.blm.gov/programs/recreation/recreation-activities/california';
const CAMPING = 'https://www.blm.gov/programs/recreation/camping';
const FOREST = 'https://www.fs.usda.gov/r05/recreation/dispersed-camping';
const N = 'https://www.blm.gov/programs/national-conservation-lands/california/';

const RULES: [heading: string, items: [text: string, href: string, source: string, expires?: string][]][] = [
  ['Fires and stoves', [
    ['You need a free California Campfire Permit, all year, for campfires, charcoal, gas stoves and lanterns outside developed sites. Fire restrictions can still ban them.', 'https://permit.preventwildfiresca.org/', 'Get the permit'],
  ]],
  ['Anywhere in a National Forest', [
    ['Camp at least 150 feet from water, and not near campgrounds, picnic areas or trailheads.', FOREST, 'Forest Service California'],
    ["Cars must stay on the roads shown on the forest's Motor Vehicle Use Map. On most forests you may park within one vehicle length of the road; on Klamath and Modoc, up to 30 feet.", 'https://www.fs.usda.gov/r05/data-tools/interactive-maps/mvum-finder', 'Find the map'],
  ]],
  ['National Forest stay limits', overrides.filter(({ match }) => match.forest).map(({ match, note, sourceUrl, expires }) => [`${FORESTS[match.forest!].name}: ${note.replace('Stay limit: ', '')}`, sourceUrl, 'Forest order', expires])],
  ['Anywhere on BLM land in California', [
    ['Stay up to 14 days in any 28, unless posted otherwise. Then move at least 25 miles away.', GENERAL, 'BLM California'],
    ['Use existing sites, and camp at least 200 feet from water.', 'https://www.blm.gov/sites/blm.gov/files/BLM%20Camping%20Guidelines.pdf', 'BLM Camping Guidelines'],
    ['Camp near the road, within 150 feet of a designated route, and not within a mile of a campground, trailhead or picnic area.', CAMPING, 'BLM Camping on Public Lands'],
  ]],
  ['Closed by court order: West Mojave', [
    ['BLM routes in desert tortoise habitat are closed to recreational driving (since March 24, 2026). County roads and highways remain open. Check the BLM page before driving in. Checked December 10, 2026.', 'https://www.blm.gov/california/wmrnp', 'BLM West Mojave'],
  ]],
  ['Different stay limits', [
    ['Bishop Field Office: 14 days a year.', 'https://www.blm.gov/office/bishop-field-office', 'BLM Bishop'],
    ['Mother Lode Field Office: 14 days in any 90.', 'https://www.blm.gov/office/mother-lode-field-office', 'BLM Mother Lode'],
    ['Central Coast Field Office: 14 days in any three months.', 'https://www.blm.gov/visit/panoche-hills', 'BLM Panoche Hills'],
  ]],
  ['Permit needed', [
    ['Alabama Hills: free permit, designated sites only.', N + 'alabama-hills-national-scenic-area', 'BLM Alabama Hills'],
    ['Clear Creek: vehicle permit, plus a free permit for the Serpentine ACEC.', 'https://www.blm.gov/visit/clear-creek', 'BLM Clear Creek'],
    ['King Range Wilderness: overnight permit all year.', N + 'king-range-national-conservation-area', 'BLM King Range'],
    ['Rand Mountains: free permit, designated areas only.', 'https://www.blm.gov/sites/default/files/docs/2026-03/RandMountainsManagementArea_Brochure_Final_23March2026_saa_508.pdf', 'BLM Rand Mountains'],
    ['Long-Term Visitor Areas: fee permit September 15 to April 15. The rest of the year the 14-day limit applies, and Imperial Dam still charges.', 'https://www.blm.gov/visit/midland-long-term-visitor-area', 'BLM LTVA rules'],
  ]],
];

export function createRules(): HTMLElement[] {
  const dialog = el('dialog', { id: 'rules' });
  dialog.append(
    el('h2', { textContent: 'Camping rules' }),
    ...RULES.flatMap(([heading, items]) => [
      el('h3', { textContent: heading }),
      el('ul', {}, ...items.map(([text, href, source, expires]) => el('li', {}, `${text} `, link(href, source), ...[ended(expires, 'forest')].filter((note) => note !== null)))),
    ]),
    el('p', { className: 'small', textContent: 'Fire restrictions change often and are not shown on this map. Local closures may not be either. Ask the field office or ranger station: it has the final word.' }),
    el('button', { type: 'button', textContent: 'Close', className: 'primary', onclick: () => dialog.close() }),
  );
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return [el('button', { type: 'button', textContent: 'Camping rules', onclick: () => dialog.showModal() }), dialog];
}
