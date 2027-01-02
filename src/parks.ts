import type { Restriction } from './types.ts';

type Rule = Pick<Restriction, 'note' | 'sourceUrl'> & { status: 'check' | 'no' };
/** Parks and refuges whose camping rules have been read, by name. The map draws these like any other land with that answer; the rest stay pink, and say whose rules apply. Read on 2027-01-01. */
export const PARK_RULES: Record<string, Rule> = {
  'Desert National Wildlife Refuge': { status: 'check', note: 'Camping is allowed. With a car, only in existing turnouts along the public roads. Up to 14 days in any 28, and at least 100 yards from springs and water tanks. Arrive before sunset.', sourceUrl: 'https://www.fws.gov/locations/desert-national-wildlife-refuge/rules-and-policies' },
  'Lake Mead National Recreation Area': { status: 'check', note: 'With a car, camp only in campgrounds and designated backcountry sites. On foot, at least half a mile from any road.', sourceUrl: 'https://www.nps.gov/lake/learn/management/superintendent-s-compendium.htm' },
  'Pahranagat National Wildlife Refuge': { status: 'check', note: 'Camp only in the designated campsites.', sourceUrl: 'https://www.fws.gov/locations/pahranagat-national-wildlife-refuge/camping' },
  'Sheldon National Wildlife Refuge': { status: 'check', note: 'Camp only in the designated campgrounds, or with a backcountry permit.', sourceUrl: 'https://www.fws.gov/locations/sheldon-national-wildlife-refuge/camping' },
  'Ash Meadows National Wildlife Refuge': { status: 'no', note: 'Overnight camping is not allowed on the refuge.', sourceUrl: 'https://www.fws.gov/locations/ash-meadows-national-wildlife-refuge/rules-and-policies' },
  'Tule Springs Fossil Beds National Monument': { status: 'no', note: 'Camping is not allowed, and neither is sleeping in a vehicle.', sourceUrl: 'https://www.nps.gov/tusk/learn/management/laws-policies.htm' },
};
