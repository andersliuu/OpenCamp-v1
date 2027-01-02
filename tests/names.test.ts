import { expect, test } from 'vitest';
import { displayName, roadName } from '../pipeline/names.ts';

test.each([
  ['Alabama Hills - Climbing Area Centroid', 'Alabama Hills - Climbing Area'], ['Donner Summit  Trailhead', 'Donner Summit Trailhead'],
  ["Brown's Meadow  (Ohv) Trailhead  33E45", "Brown's Meadow OHV Trailhead"], ['Piute Mtn Trailhead 34E43', 'Piute Mtn Trailhead'], ['Barton Flats CG', 'Barton Flats Campground'],
  ['Vetter Mountain Lookout  Interpretive Si', 'Vetter Mountain Lookout Interpretive Site'], ["Children's Forest Visitor Center (Deerli", "Children's Forest Visitor Center"],
  ['Big Pine Creek North Fork Trail Trailhea', 'Big Pine Creek North Fork Trail Trailhead'], ['Pacific Crest Trail Domingo Springs Trai', 'Pacific Crest Trail Domingo Springs Trail'],
  ['Mill Creek (family Campground )', 'Mill Creek (Family Campground)'], ['Pit River Th (Trailhead)', 'Pit River Trailhead'], ['Mosquito Lakes/ Heiser Trailhead', 'Mosquito Lakes/Heiser Trailhead'],
  ['Crab Flats CG', 'Crab Flats Campground'], ['PROTECTION AREA USFS', 'Protection Area (USFS)'], ['Lake Almanor Trail Pg&e Trailhead', 'Lake Almanor Trail PG&E Trailhead'],
  ["Howard'S Gulch Th", "Howard's Gulch Trailhead"], ['Parking ', 'Parking'],
  // Left alone
  ["6000' Trailhead", "6000' Trailhead"], ['Hirz Bay #1 Group Campground', 'Hirz Bay #1 Group Campground'], ['Big Pine Canyon', 'Big Pine Canyon'], ['Granite Mountain Wilderness (CA)', 'Granite Mountain Wilderness (CA)'],
  ['Caples Dam Trailhead/Emigrant Lake Trail', 'Caples Dam Trailhead/Emigrant Lake Trail'], ['Hot Spring LTVA', 'Hot Spring LTVA'], ['BLM - Palm Springs Field Office', 'BLM - Palm Springs Field Office'],
])('"%s" is shown as "%s"', (stored, shown) => {
  expect(displayName(stored)).toBe(shown);
  expect(displayName(shown)).toBe(shown); // so an old snapshot and a new one compare as equal
});

test.each([
  [['COUMP ROAD', '45586'], { name: 'Coump Rd', num: '45586' }], [["MACK'S CANYON ROAD", '45085'], { name: "Mack's Canyon Rd", num: '45085' }], [['Camp Rock Rd', null], { name: 'Camp Rock Rd' }],
  [['2097: 3-MILE PLAYA ACCESS', null, '2097'], { name: '3-Mile Playa Access', num: '2097' }], [['O68095: AF253A', 'AF253A'], { name: 'AF253A' }], [[null, 'OM131A', null], { name: 'OM131A' }],
  [['', '11E03-C20'], { name: '11E03-C20' }], [['10M12', '10M12'], { name: '10M12' }], [['CR 1150'], { name: 'CR 1150' }], [['MAHOGANY GROVE PICNIC AREA RD', '45079'], { name: 'Mahogany Grove Picnic Area Rd', num: '45079' }], [[null, ' ', undefined], {}],
])('a road stored as %j is written as %j', ([stored, ...numbers], shown) => expect(roadName(stored, ...numbers)).toEqual(shown));
