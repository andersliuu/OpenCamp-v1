# OpenCamp: Nevada Edition

A local copy of OpenCamp with Nevada's data and rules. The app is the same; what differs is listed under "What was changed". It lives on the `nevada` branch of the OpenCamp repository, apart from the California edition on `main`, and keeps its own saved spots.

**Live map:** https://andersliuu.github.io/OpenCamp-v1/nevada/

## First run (Mac)

```sh
brew install tippecanoe osmium-tool pmtiles   # the same tools the California edition uses
npm install
npm run setup     # downloads and builds every data file
npm run dev       # http://localhost:5174
```

If a step of `setup` fails, run it again: finished steps are skipped. `npm run setup -- --all` does everything afresh.

**48-hour forecast (optional).** Without it, the National Weather Service answers for tonight and tomorrow, and the 48-hour line is not shown. To make the file (needs Python 3.13, and is good for about two days):

```sh
python3 -m pip install -r pipeline/forecast/requirements.txt
npm run forecast
```

## What the colours mean

Green is open, yellow means check first, red means no camping. Patterns say the same without relying on colour. On the dark map the colours are the same ones, darker, and lines are light instead of dark:

| On the map | Status | Meaning |
|---|---|---|
| Plain green | Open BLM land | The usual BLM rules apply. A dotted edge means local rules may apply too; click to see them. |
| Faint green with short level dashes | Not checked | Nobody has confirmed the camping rules here, or a forest district has closures that cannot be drawn. The answer is "Rules not checked" or "Closures not mapped". |
| Plain yellow-green | Open National Forest land | The usual Forest Service rules apply. Stay limits differ by forest; click to see them. |
| Violet dots on either | Walk-in | Wilderness or study area. No motor vehicles. |
| Yellow with diagonal lines | Check first | Camping is limited: to set places, by permit, or where posted. Includes Lake Mead and the Desert refuge. |
| Red crosshatch | No camping | A day-use site, a closed area, or land too close to a campground. |
| Strong green with a dark edge | Campground | An established campground: camp in its sites. It may charge a fee or take reservations. |
| Grey with bold diagonal lines | Military | Closed to the public. |
| Plain pink | Park | A national park or wildlife refuge whose rules this map does not have. Click to see which one it is. |
| Nothing | Not BLM, National Forest or any of the above | |

Solid dark brown lines are roads on the National Forests' Motor Vehicle Use Maps; paler ones are open only part of the year. An orange dotted edge means you may drive or park up to 30 feet off the road. Dashed dark brown lines are BLM routes listed as open to the public. Other road lines are from USGS and may be closed. Small green triangles are BLM and Forest Service campgrounds. The red highways on the dark map come from OpenStreetMap; on the light map they are USGS's.

An amber dashed outline is a ranger district with closures this map does not show.

Forest lots under 5 acres are marked "check first": most are offices, work yards or scraps between roads.

From zoom 10, small square signs show drinking water (blue) and, in dark ink, RV dump stations, gas, propane and trash. Springs (white with a blue outline: untreated, and may be dry) appear from zoom 13, and give way to the others where they would overlap. Each can be switched off under Layers.

Small rocks are climbing crags, from [OpenBeta](https://openbeta.io): walls, formations and boulders with routes on them. Zoomed out you see the ones with more than 15 routes, and from zoom 10 all of them. The mark says how far open land is, in a straight line: white with a tent in it means within 2 miles, so you can camp at the crag or next to it; an outline means within 15 miles; small and grey means farther. **Camp and climb**, along the top, shows them from any distance and leaves out the grey ones. Click a crag for its routes and grades and a link to its page on OpenBeta. A larger rock with a number on it is that many crags on one point: click it for the list of them. They can be switched off under Layers.

Your spots are pink hearts. The mark inside is a tick (open), dots (walk-in), an exclamation mark (check first), a cross (no camping) or a tent (established campground, whoever runs it; click it for the land status underneath). A plain heart is on neither BLM nor National Forest land. Zoomed out, nearby pins join into a numbered circle.

## Known limits

- **Not a legal guarantee.** Boundaries are approximate, and the BLM field office or ranger station has the final word.
- **Temporary closures, fire restrictions and road conditions are not shown.** Green can still be closed.
- **The Las Vegas Valley closure** is traced from BLM's own map and drawn about 500 feet wide of it. The trace is within about 500 feet of the survey lines.
- **Sierra Front closures (Reno, Carson City, Douglas and Lyon counties) are not drawn**: BLM publishes them only as PDF maps. Open land in that office answers "Closures not mapped".
- **Most Nevada ACECs and recreation areas have not been checked by hand.** They answer "Rules not checked". See `rules/README.md`.
- Land run by the Department of Energy (the Nevada National Security Site) may answer "Not covered by this map". It is closed to the public.
- Water and services come from OpenStreetMap volunteers. Do not rely on a single tap.
- A crag on the map is not permission to climb.
- Nevada only.

## What was changed

- `pipeline/sources.ts`: Nevada's box and state outline; recreation areas from BLM's national layer, as BLM Nevada has none of its own. The West Mojave and Inyo layers are gone.
- `rules/`, `pipeline/offices.ts`, `src/ui/rulesPanel.ts`: Nevada's rules and offices.
- `pipeline/process.ts`: day use areas are red; areas wholly in the next state no longer stop the build; the accuracy check allows for Nevada's smaller box.
- `pipeline/roads.ts` also makes `highways.pmtiles`. `scripts/setup.ts` is new.
- `src/sw.js` and `src/saved.ts`: names of their own, because both editions are on the same site.
- The monthly refresh, the forecast workflow and the old reports were left out.

## Publish

Every push to the `nevada` branch downloads the data afresh, runs the tests and publishes the map (`.github/workflows/nevada.yml`). Nothing is published if a step fails. To refresh the data without a change, open the last run under Actions on GitHub and choose Re-run all jobs. The live map has no 48-hour forecast and no cell signal: both need files made by hand.

## Cell coverage

**Cell signal**, along the top, is a heat map of the 4G or 5G signal a carrier reports, from strong to weak. It takes the place of the land colours, signs, crags and spots, so that the map stays readable; press it again, or any other button beside it, to get them back. Verizon, AT&T or T-Mobile is chosen at the bottom. With it on or off, the panel says what all three report at the place you clicked. It is what the carriers tell the FCC, from computer models, to about 250 m. Real signal is often worse.

The FCC publishes new files twice a year, and its site has no open address to fetch them from, so this is done by hand. No account is needed:

1. Open https://broadbandmap.fcc.gov/data-download/data-by-provider
2. Type `Verizon` and choose "Verizon Communications Inc.".
3. Under Mobile Broadband, choose Nevada. Next to 4G LTE, open the download menu and choose "Hexagon Coverage - GeoPackage". 5G-NR (7/1 Mbps) can be added the same way; where the two differ, the better one counts.
4. Do the same for AT&T and T-Mobile.
5. Run `npm run data:cell` and reload the page. It finds the files in Downloads, zipped or not. They can be deleted afterwards.

## Data sources

| What | Source | Licence |
|---|---|---|
| BLM land, wilderness and study areas, special areas, recreation sites, field offices, military and park land | [Bureau of Land Management](https://gis.blm.gov/natl/rest/services) | Public domain (US government) |
| National Forest land, ranger districts, wilderness, recreation sites, Motor Vehicle Use Map roads | [US Forest Service, Enterprise Data Warehouse](https://data.fs.usda.gov/geodata/edw/) | CC BY 4.0, USDA Forest Service |
| Refuge boundaries | [US Fish and Wildlife Service](https://gis-fws.opendata.arcgis.com/) | Public domain (US government) |
| Park names | [National Park Service](https://public-nps.opendata.arcgis.com/) | Public domain (US government) |
| State border | US Census Bureau | Public domain (US government) |
| Place names, background maps, the saved copy of the topo map, roads, elevation when the terrain tiles fail and of your own spots | [US Geological Survey, The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map). Map services and data available from U.S. Geological Survey, National Geospatial Program. | Public domain, no restrictions ([terms](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map), read 2026-12-21) |
| Elevation, to the nearest 10 ft | [Terrain Tiles on AWS Open Data](https://registry.opendata.aws/terrain-tiles/) (Mapzen, a Linux Foundation project). United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. | Public domain in the United States, with credit ([terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), read 2026-12-23) |
| BLM routes | [BLM Ground Transportation Linear Features](https://gis.blm.gov/natl/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer), public display layers 0 and 1 | Public domain (US government) |
| Climbing crags: names, places, route counts and grades. No photos or descriptions | [OpenBeta](https://openbeta.io), through its [GraphQL API](https://github.com/OpenBeta/openbeta-graphql) | CC0 (public domain); OpenBeta's photos are not, and none are used |
| Water and services, the highways on the dark map, the saved main roads and town names, online place search | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), extract by [Geofabrik](https://download.geofabrik.de/) | ODbL 1.0 |
| Weather, next 48 hours, gusts and smoke, and without a connection | [NOAA High-Resolution Rapid Refresh (HRRR)](https://registry.opendata.aws/noaa-hrrr-pds/), downloaded with [Herbie](https://github.com/blaylockbk/Herbie) (Brian Blaylock, MIT, [doi 10.5281/zenodo.4567540](https://doi.org/10.5281/zenodo.4567540)) | Public domain (US government) |
| Weather, tonight and tomorrow | [National Weather Service](https://www.weather.gov/documentation/services-web-api) | Public domain (US government) |
| Typical temperatures | [NOAA NCEI, U.S. Climate Normals 1991–2020](https://www.ncei.noaa.gov/products/land-based-station/us-climate-normals), monthly | Public domain (US government) |
| Cell coverage | [FCC National Broadband Map](https://broadbandmap.fcc.gov), from the carriers' own reports | Public domain (US government) |
| Camping rules | BLM and Forest Service pages, linked from each rule | |
| Geist and Geist Mono typefaces | The Geist Project Authors, by way of [Fontsource](https://fontsource.org/fonts/geist) | SIL OFL 1.1 |

`public/data/services.json`, `public/data/roads.pmtiles` and `public/data/highways.pmtiles` are databases made from OpenStreetMap, so they are shared under the ODbL too, and the map credits © OpenStreetMap contributors.

The bulk copies are small and slow on purpose: the topo copy is 731 tiles at two requests a second, once a month.

## Tests

```sh
npm test
```

`tests/realdata.test.ts` and `tests/tiles.test.ts` read the real map, so they are skipped until `npm run setup` has made it. Run the tests once after it.
