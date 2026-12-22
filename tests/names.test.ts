import { expect, test } from 'vitest';
import { displayName } from '../pipeline/names.ts';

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
