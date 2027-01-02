# Camping rules, Nevada

Read on 2026-12-25 from BLM pages and the Federal Register, and around Las Vegas again on 2027-01-01. The National Forest entries were carried over from the California edition (read 2026-12-12).

- `overrides.json` changes an area that is already in the data: `[{ match: { source, name } | { fieldOffice } | { forest } | { district }, status?, note, sourceUrl, checkedOn, expires?, unmapped? }]`. `unmapped` marks a closure the map cannot draw: open land there answers "Closures not mapped".
- `areas.geojson` holds areas no polygon is published for.

`npm run data:process` stops if an entry matches nothing.

## Checked

| Area | Result |
|---|---|
| Las Vegas Valley, Sloan Canyon | red: closed since 1998 (63 FR, February 26, 1998). Traced from BLM's closure map of 2024 (a PDF that carries its own coordinates), checked against the survey lines, and widened by 150 m |
| Sand Mountain | red within 3 miles, amber in the designated area (68 FR, February 10, 2003). The 3 miles are drawn as a box |
| Red Rock Canyon | red in the middle: campground, or above 5,000 feet with a permit. Amber north of La Madre Mountain and east of the Bird Spring Range: the management plan (4A.6, 4A.7) allows camping on disturbed spots there, but the rules (43 CFR 8365.1-6(3.16)(a)) only where posted. Where those two parts begin is read off the topo map |
| Jean and Roach lakes, Gold Butte, Avi Kwa Ame, Piute/Eldorado | green: BLM pages say camping is allowed |
| Las Vegas Valley, Muddy Mountains and Nelson recreation areas | green outside the closure: BLM's closure map and its list of special rules show no other |
| Spring Mountains | green, a mile from campgrounds. Upper Kyle Canyon is amber until July 10, 2027 |
| Parks and refuges | `src/parks.ts` |
| Black Rock Desert | green, except High Rock Canyon and Soldier Meadows (amber, designated sites) |
| Basin and Range | green: free camping, 14 days |
| Water Canyon, Zone 1 | green: 3 days (79 FR 9267) |

## Could not confirm: ask the office

- **Sierra Front**: closed areas exist only as PDF maps. Not drawn; the whole office answers "Closures not mapped".
- **Walker Lake**: a 1992 notice closed part of it. Its text was not found.
- **Numunaa Nobe**, and every ACEC and SRMA not listed above.
- **Highway 160 west of Las Vegas**: a temporary 1996 closure within a mile of the road. Whether it still applies is not known, and it is not drawn beyond the Las Vegas block.
- **Humboldt-Toiyabe**: the off-road parking distance, and closures in the Spring Mountains.
