# Camping rules

The BLM entries were filled from BLM pages on 2026-12-10, the National Forest ones from Forest Service orders and pages on 2026-12-12. Re-check them when refreshing the data, starting with the West Mojave court order (https://www.blm.gov/california/wmrnp).

- `overrides.json` changes an area that is already in the data: `[{ match: { source, name } | { fieldOffice } | { forest } | { district }, status?, note, sourceUrl, checkedOn, expires?, unmapped? }]`. `expires` is the last day of the order. `unmapped` marks an area or a district with a closure the map cannot draw: where it is open it answers "Closures not mapped", and a district gets an amber outline. `source` is a key from `pipeline/sources.ts`. Without `status`, only the note changes.
- `areas.geojson` holds areas no polygon is published for, with `name`, `status`, `note`, `sourceUrl` and `checkedOn`, and `expires` or `unmapped` where they apply; National Forest ones also have `agency: "USFS"`.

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
| King Range | Wilderness amber (overnight permit); the rest answers "Rules not checked": neither BLM's pages nor its rules for the area (71 FR 29974, May 24, 2006) say whether dispersed camping is allowed there |
| Fort Ord, Headwaters, California Coastal, Piedras Blancas | red: closed at night, no camping, or tours only |

**10 largest ACECs**, by BLM acres.

| ACEC | Result |
|---|---|
| Chuckwalla | green: previously disturbed spots; 100 ft from routes in Imperial County |
| Picacho | green: 100 ft from routes |
| Superior-Cronese, Fremont-Kramer, Ord-Rodman | amber where the court order applies |
| Chemehuevi, Bristol, Cadiz Valley | green; the Mojave Trails rule covers the parts inside the monument; no page of their own found |
| Chuckwalla to Chemehuevi tortoise linkage, Shadow Valley | could not confirm |

**Other ACECs and SRMAs with a rule of their own.** Big Morongo Canyon is red: BLM's page for the preserve gives its stay limit as "Day Use" (read 2026-12-24). The Sand to Snow monument around it stays green. Cosumnes River is red: BLM's page says "No camping at the Preserve. Day-Use area only." (read 2026-12-25). Dos Palmas is red: BLM's page gives its stay limit as "Day Use" (read 2026-12-25). Pine Hill is red: BLM's supplementary rules for the Mother Lode Field Office (75 FR 26981, May 13, 2010, in effect until final rules are published) say "Camping is not allowed" in the ACEC (read 2026-12-25). BLM's page for the preserve says the same only of Kanaka Valley next to it. Ione Manzanita is red: the same notice closes the ACEC to all public entry without written permission, to stop a plant disease. Mill Creek is red: BLM's King Range rules (71 FR 29974, May 24, 2006, in effect until final rules are published) make the ACEC day use only. The same rules also close part of the Mattole ACEC around its campground, which is not drawn. South Fork American River is amber: designated sites with a special recreation permit only, no dispersed camping (BLM's page, read 2026-12-25, and 75 FR 26981). Its Ponderosa parcel allows none at all and is not drawn. Swasey Drive is amber: camping needs a special recreation permit from the Redding Field Office (71 FR 20725, April 21, 2006). Merced River stays green but answers "Closures not mapped": the same Mother Lode notice allows no camping on the south side of the river within a quarter mile of it without written permission, and page 27 of BLM's Merced River Recreation Area Business Plan (February 2023, https://www.blm.gov/sites/default/files/docs/2023-05/Merced_River_Recreation_Area_Business_Plan_2023_508.pdf) says "Dispersed camping is not allowed anywhere throughout the Merced River Canyon from Yosemite, the USFS, and BLM" (both read 2026-12-26). Neither gives a boundary, so the area is marked `unmapped`.

**Drawn from rules in the Federal Register.** BLM publishes no polygon for these, so they are in `areas.geojson` (read 2026-12-25).

- Kanaka Valley, 695 acres next to the Pine Hill Preserve (79 FR 65985, November 6, 2014): no camping. Drawn as the sections the notice names; all other BLM land in them is in the Pine Hill ACEC or along the South Fork American River.
- East Mesa No Camping Zone, about 5,900 acres of BLM land near Interstate 8 (69 FR 19221, April 12, 2004): no camping. Drawn as the sections the notice names, cut at the Coachella Canal as USGS draws it.
- Tumco Historic Townsite (60 FR 27775, May 25, 1995, until revoked; BLM's 2020 Imperial Sand Dunes brochure still says it is closed to camping): day use only. Drawn as the two whole pieces the notice names; a strip west of them that follows a fence line is not drawn.
- Middle Fork Cosumnes River at Mt. Aukum Road, about 240 acres of BLM land in two sections (60 FR 46856, September 8, 1995, until rescinded): no overnight camping.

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

Every ACEC, SRMA and monument without its own entry here, including the smaller ones nobody has checked, shows "Special rules may apply here. Rules not confirmed, call the field office." with a link to the office. The words "not confirmed" in a note make open land answer "Rules not checked" instead of "Open to camping", so keep them until somebody has read the rule. `tests/rules.test.ts` lists every note on open land with what it answers; a new one goes on that list.

- **Desert ACECs and SRMAs** (Barstow, Needles, Palm Springs-South Coast, Ridgecrest). Their rules are in the DRECP plan's Appendices B and C on eplanning.blm.gov, which was not serving files. Ask about vehicle camping distance from routes.
- **Cascade-Siskiyou** and **Avi Kwa Ame** (small California pieces): no BLM page responded.
- **McCain Valley** (El Centro): designated campsites only, but no boundary was found. BLM's Cottonwood Campground page says "Except for backpacking, all camping in McCain Valley must be in a designated campsite" (https://www.blm.gov/visit/cottonwood-campground, read 2026-12-26). The note on Eastern San Diego County says so, and the area is marked `unmapped`.
- **El Centro ACECs** other than West Mesa, Yuha Basin, Picacho and Chuckwalla: BLM's brochures give 50 ft in western and 100 ft in eastern Imperial County without listing them. The office note gives both.
- **San Joaquin River Gorge** (Bakersfield): the page does not say whether dispersed camping is allowed.
- **Dunes Vista LTVA**: in BLM's site points, but not on its list of LTVAs.
- **Tamarisk LTVA** is just outside BLM land in the data, so it cannot be shown in amber; the red ring around it is.
- **No stated camping rule** on the Bakersfield, Ridgecrest, Barstow, Needles, Palm Springs, Ukiah, Redding, Arcata, Applegate and Eagle Lake office pages.
- **Temporary closures** are not mapped (fires, Osborne Overlook holiday weekends, Walters Camp Road, Mendo-Lake Road, Lacks Creek, Wiley's Well Road). Check the office page.

Approximate shapes: Imperial Dam (half a mile around BLM's site points; about 3,500 acres, which matches BLM's figure), Mule Mountain (a quarter mile around each campground), Clear Creek and Eastern San Diego County (BLM plan areas).

## National Forests, checked 2026-12-12

Stay limits come from each forest's current order and are in `overrides.json`. **Angeles' order ends December 15, 2026.**

**Drawn closures** (approximate, in `areas.geojson`): McCloud River Loop and Mount Shasta Plantation (survey sections named in the orders), San Carpoforo Beach, Twin Lakes near Bridgeport, Highway 180 east of Tenmile Road, Nacimiento-Fergusson Road, Highway 20, Lower Kern River (distance from the road or river). Truckee South (Order 17-25-05, Appendix A, read 2026-12-24): Tahoe National Forest land south of Interstate 80 and east of Highway 89, about 8,500 acres, drawn from the Census road lines and the ranger district's boundary, and held 20 m clear of the Lake Tahoe Basin: where the two touched, rounding moved the Basin's border and left slivers of it "Open to camping". Its exception, within 300 feet of the Pacific Crest and Tahoe Rim trails, is in the note and not drawn. The Lake Tahoe Basin is red outside wilderness, because its order forbids dispersed camping.

**Closed, but not drawn** because only a PDF map or a description exists. The panel names them for the whole ranger district:

- Hume Lake and Stony Creek recreation areas (Hume Lake district)
- Tule Canyon and Wishon Road (Western Divide)
- Chico Flat, within 350 ft of the river (Kern River)
- The restricted areas of the Truckee and Sierraville districts, which are large, except Truckee South
- Lake Almanor (Almanor)
- Cherry Lake shore and island (Groveland)
- Dog Valley staging areas (Carson)
- Within a quarter mile of state highways and private property, in the whole John Wayne (San Bernardino) and Shasta-Trinity forests

**Unclear, ask the ranger station:**

- Sequoia: the off-road parking distance. Its Kern River North map explains a dispersed-camping symbol without giving a distance.
- Humboldt-Toiyabe (Bridgeport, Carson): the off-road distance was not checked.
- Rogue River-Siskiyou and Fremont-Winema (small pieces at the Oregon border): no rules checked, and the panel says so.
- Shasta-Trinity: the 7-day area around Mount Shasta City is in the note but not drawn.
- John Wayne (San Bernardino): no camping within a quarter mile of state highways or private property. Only the part around developed sites and trailheads is drawn.
- Inyo: the map of restricted areas is the county's, last edited May 2025.
- Fire, storm and logging closures are not shown for any forest.
