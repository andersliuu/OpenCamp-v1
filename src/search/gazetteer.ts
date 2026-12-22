import MiniSearch from 'minisearch';
import type { SearchResult } from '../types.ts';

/** places: [name, index into kinds, index into counties or -1, lng, lat] */
export interface GazetteerFile { kinds: string[]; counties: string[]; places: [string, number, number, number, number][] }

/** The Geographic Names system's words for kinds of place, in the words people use. Kinds not listed are already plain. */
const PLAIN: Record<string, string> = {
  'Populated Place': 'Town', Summit: 'Peak', Stream: 'Creek or river', Gap: 'Pass', Bar: 'Sandbar', Bend: 'River bend', Arroyo: 'Wash', Pillar: 'Rock', Lava: 'Lava field',
  Bench: 'Terrace', Cape: 'Point', Gut: 'Channel', 'Trail Head': 'Trailhead', ACEC: 'Protected area', Military: 'Military site', 'Wilderness Study Area': 'Wilderness study area',
  'National Monument or Conservation Area': 'National monument', 'Recreation Area': 'Recreation area', 'Recreation Site': 'Recreation site', 'Point of Interest': 'Point of interest',
  'Natural Area/Endangered Area': 'Natural area', 'BLM Ranger Station/Field Office/Contact Station': 'BLM office', 'OHV Designated Area': 'Off-road area',
};

export class Gazetteer {
  #data: GazetteerFile;
  #index: MiniSearch;

  constructor(data: GazetteerFile) {
    this.#data = data;
    this.#index = new MiniSearch({
      fields: ['name'],
      searchOptions: {
        combineWith: 'AND',
        prefix: true,
        boostDocument: (id) => (data.kinds[data.places[id][1]] === 'Populated Place' ? 1.5 : 1),
      },
    });
    this.#index.addAll(data.places.map(([name], id) => ({ id, name })));
  }

  search(query: string): SearchResult[] {
    const q = query.trim().toLowerCase();
    const exact = (id: number) => Number(this.#data.places[id][0].toLowerCase() === q);
    const find = (typos: number) => this.#index.search(q, { fuzzy: (term) => (term.length > 3 ? typos : false) });
    const close = find(1);
    return (close.length ? close : find(2))
      .sort((a, b) => exact(b.id) - exact(a.id) || b.score - a.score)
      .slice(0, 8)
      .map(({ id }) => {
        const [label, kind, county, lng, lat] = this.#data.places[id];
        const detail = (PLAIN[this.#data.kinds[kind]] ?? this.#data.kinds[kind]) + (county < 0 ? '' : `, ${this.#data.counties[county]} County`);
        return { label, detail, lngLat: [lng, lat], source: 'gazetteer' };
      });
  }
}
