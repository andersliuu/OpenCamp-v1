const VEHICLE = 'Park within one vehicle length of the road. Driving farther off it to camp is not allowed.';
const UNKNOWN = "Park next to the road; check the forest's Motor Vehicle Use Map for off-road distance.";

/**
 * National Forests with land in Nevada, or close enough to its border to be downloaded with it, by their name in the Forest Service data.
 * offRoad is the parking note printed on each forest's Motor Vehicle Use Map (read 2026-12-12); no GIS data carries it.
 * far: vehicles may leave the road by more than their own length. clear: no camping this close to a developed site, in metres.
 */
export const FORESTS: Record<string, { name: string; path: string; offRoad: string; far?: true; clear?: number; clearIn?: Record<string, number> }> = {
  'Angeles National Forest': { name: 'Angeles National Forest', path: 'r05/angeles', offRoad: VEHICLE },
  'Cleveland National Forest': { name: 'Cleveland National Forest', path: 'r05/cleveland', offRoad: 'Park next to the road. Driving off it to camp is not allowed.' },
  'Dixie National Forest': { name: 'Dixie National Forest', path: 'r04/dixie', offRoad: UNKNOWN },
  'Eldorado National Forest': { name: 'Eldorado National Forest', path: 'r05/eldorado', offRoad: VEHICLE },
  'Fremont-Winema National Forest': { name: 'Fremont-Winema National Forest', path: 'r06/fremont-winema', offRoad: UNKNOWN },
  'Humboldt-Toiyabe National Forest': { name: 'Humboldt-Toiyabe National Forest', path: 'r04/humboldt-toiyabe', offRoad: UNKNOWN, clearIn: { 'Spring Mountains National Recreation Area': 1609 } },
  'Inyo National Forest': { name: 'Inyo National Forest', path: 'r05/inyo', offRoad: VEHICLE },
  'Klamath National Forest': { name: 'Klamath National Forest', path: 'r05/klamath', offRoad: 'You may park up to 30 feet from the edge of the road.', far: true },
  'Lake Tahoe Basin Management Unit': { name: 'Lake Tahoe Basin Management Unit', path: 'r05/laketahoebasin', offRoad: UNKNOWN },
  'Lassen National Forest': { name: 'Lassen National Forest', path: 'r05/lassen', offRoad: VEHICLE },
  'Los Padres National Forest': { name: 'Los Padres National Forest', path: 'r05/lospadres', offRoad: VEHICLE },
  'Mendocino National Forest': { name: 'Mendocino National Forest', path: 'r05/mendocino', offRoad: VEHICLE, clear: 1609 },
  'Modoc National Forest': { name: 'Modoc National Forest', path: 'r05/modoc', offRoad: 'You may drive up to 30 feet from the centre of the road to camp.', far: true },
  'Plumas National Forest': { name: 'Plumas National Forest', path: 'r05/plumas', offRoad: VEHICLE },
  'Rogue River-Siskiyou National Forests': { name: 'Rogue River-Siskiyou National Forest', path: 'r06/rogue-siskiyou', offRoad: UNKNOWN },
  'San Bernardino National Forest': { name: 'John Wayne National Forest (formerly San Bernardino)', path: 'r05/johnwayne', offRoad: VEHICLE, clear: 402 },
  'Sawtooth National Forest': { name: 'Sawtooth National Forest', path: 'r04/sawtooth', offRoad: UNKNOWN },
  'Sequoia National Forest': { name: 'Sequoia National Forest', path: 'r05/sequoia', offRoad: UNKNOWN },
  'Shasta-Trinity National Forest': { name: 'Shasta-Trinity National Forest', path: 'r05/shasta-trinity', offRoad: VEHICLE, clear: 402 },
  'Sierra National Forest': { name: 'Sierra National Forest', path: 'r05/sierra', offRoad: VEHICLE },
  'Six Rivers National Forest': { name: 'Six Rivers National Forest', path: 'r05/sixrivers', offRoad: VEHICLE },
  'Stanislaus National Forest': { name: 'Stanislaus National Forest', path: 'r05/stanislaus', offRoad: VEHICLE },
  'Tahoe National Forest': { name: 'Tahoe National Forest', path: 'r05/tahoe', offRoad: VEHICLE },
};

export const forestUrl = (forest: string) => `https://www.fs.usda.gov/${FORESTS[forest].path}`;
export const mvumUrl = (forest: string) => `${forestUrl(forest)}/maps-guides`;
