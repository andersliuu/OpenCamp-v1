# Camping rules

Both files were filled from BLM pages on 2026-12-10. Re-check them when refreshing the data, starting with the West Mojave court order (https://www.blm.gov/california/wmrnp).

- `overrides.json` changes an area that is already in the data: `[{ match: { source, name } | { fieldOffice }, status?, note, sourceUrl, checkedOn }]`. `source` is a key from `pipeline/sources.ts`. Without `status`, only the note changes.
- `areas.geojson` holds areas BLM publishes no polygon for, with `name`, `status`, `note`, `sourceUrl` and `checkedOn`.

`npm run data:process` stops if an entry matches nothing or has a status other than `open`, `walk-in`, `check` or `no`.

## Checked

**Field offices.** All 14 California office pages, plus Yuma, Lake Havasu and Sierra Front. Pages with a rule that differs from 14 days in 28: Bishop (14 days a year), Mother Lode (14 in 90), Central Coast (14 in three months, from its Panoche Hills page), El Centro (distance from routes, from its brochures).

**National monuments and similar.**

| Area | Result |
|---|---|
| Mojave Trails, Santa Rosa-San Jacinto, Berryessa Snow Mountain | green: BLM says dispersed camping is allowed |
| Chuckwalla, Sand to Snow | green: the page mentions camping and gives no limits |
| Alabama Hills | amber: designated sites, free permit |
| Carrizo Plain | amber: campgrounds and designated dispersed areas only |
| King Range | Wilderness amber (overnight permit); the rest green |
| Fort Ord, Headwaters, California Coastal, Piedras Blancas | red: closed at night, no camping, or tours only |

**10 largest ACECs**, by BLM acres.

| ACEC | Result |
|---|---|
| Chuckwalla | green: previously disturbed spots; 100 ft from routes in Imperial County |
| Picacho | green: 100 ft from routes |
| Superior-Cronese, Fremont-Kramer, Ord-Rodman | amber where the court order applies |
| Chemehuevi, Bristol, Cadiz Valley | green; the Mojave Trails rule covers the parts inside the monument; no page of their own found |
| Chuckwalla to Chemehuevi tortoise linkage, Shadow Valley | could not confirm |

**10 largest SRMAs.**

| SRMA | Result |
|---|---|
| Meccacopia | green: 14 days, disturbed spots |
| Jawbone | green: open to primitive camping |
| Stoddard/Johnson | green: the Stoddard Valley page allows camping anywhere in the riding area |
| El Paso/Rand | amber in the Western Rand Mountains ACEC (designated sites, permit) |
| National Trails | green; the Mojave Trails rule covers the part inside the monument |
| Superior/Rainbow, Red Mountain | amber where the court order applies; otherwise could not confirm |
| Chuckwalla | green; see the monument |
| Chemehuevi Valley, Panamint Valley | could not confirm |

**Long-Term Visitor Areas.** Imperial Dam, Hot Spring, Pilot Knob, Midland and Mule Mountain are amber with season and fee. BLM's rules also ban camping within 1 mile of Hot Spring, Pilot Knob and Tamarisk and within 2 miles of Midland; those rings are red.

## Could not confirm: ask the office

Every ACEC, SRMA and monument without its own entry here, including the smaller ones nobody has checked, shows "Special rules may apply here. Rules not confirmed, call the field office." with a link to the office.

- **Desert ACECs and SRMAs** (Barstow, Needles, Palm Springs-South Coast, Ridgecrest). Their rules are in the DRECP plan's Appendices B and C on eplanning.blm.gov, which was not serving files. Ask about vehicle camping distance from routes.
- **Cascade-Siskiyou** and **Avi Kwa Ame** (small California pieces): no BLM page responded.
- **McCain Valley** (El Centro): designated campsites only, but no boundary was found. The note on Eastern San Diego County says so.
- **El Centro ACECs** other than West Mesa, Yuha Basin, Picacho and Chuckwalla: BLM's brochures give 50 ft in western and 100 ft in eastern Imperial County without listing them. The office note gives both.
- **San Joaquin River Gorge** (Bakersfield): the page does not say whether dispersed camping is allowed.
- **Dunes Vista LTVA**: in BLM's site points, but not on its list of LTVAs.
- **Tamarisk LTVA** is just outside BLM land in the data, so it cannot be shown in amber; the red ring around it is.
- **No stated camping rule** on the Bakersfield, Ridgecrest, Barstow, Needles, Palm Springs, Ukiah, Redding, Arcata, Applegate and Eagle Lake office pages.
- **Temporary closures** are not mapped (fires, Osborne Overlook holiday weekends, Walters Camp Road, Mendo-Lake Road, Lacks Creek, Wiley's Well Road). Check the office page.

Approximate shapes: Imperial Dam (half a mile around BLM's site points; about 3,500 acres, which matches BLM's figure), Mule Mountain (a quarter mile around each campground), Clear Creek and Eastern San Diego County (BLM plan areas).
