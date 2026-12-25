# Camping rules, Nevada

Read on 2026-12-25 from BLM pages and the Federal Register. The National Forest entries were carried over from the California edition (read 2026-12-12).

- `overrides.json` changes an area that is already in the data: `[{ match: { source, name } | { fieldOffice } | { forest } | { district }, status?, note, sourceUrl, checkedOn, expires?, unmapped? }]`. `unmapped` marks a closure the map cannot draw: open land there answers "Closures not mapped".
- `areas.geojson` holds areas no polygon is published for.

`npm run data:process` stops if an entry matches nothing.

## Checked

| Area | Result |
|---|---|
| Las Vegas Valley | red: closed since 1998 (63 FR, February 26, 1998). Drawn as T. 17-22 S., R. 59-63 E., from BLM's survey data; the order's own limits are roads and boundaries |
| Sand Mountain | red within 3 miles, amber in the designated area (68 FR, February 10, 2003). The 3 miles are drawn as a box |
| Red Rock Canyon | red: campground only. A 2015 BLM release also mentions backcountry permits; no current page was found |
| Black Rock Desert | green, except High Rock Canyon and Soldier Meadows (amber, designated sites) |
| Basin and Range | green: free camping, 14 days |
| Water Canyon, Zone 1 | green: 3 days (79 FR 9267) |

## Could not confirm: ask the office

- **Sierra Front**: closed areas exist only as PDF maps. Not drawn; the whole office answers "Closures not mapped".
- **Walker Lake**: a 1992 notice closed part of it. Its text was not found.
- **Sloan Canyon** (amber), **Gold Butte**, **Avi Kwa Ame**, **Numunaa Nobe**, and every ACEC and SRMA not listed above.
- **Highway 160 west of Las Vegas**: a temporary 1996 closure within a mile of the road. Whether it still applies is not known, and it is not drawn beyond the Las Vegas block.
- **Humboldt-Toiyabe**: the off-road parking distance, and closures in the Spring Mountains.
