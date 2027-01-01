<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/opencamp-logo-dark-3000.png">
  <img src="brand/opencamp-logo-3000.png" alt="OpenCamp: California Edition" width="480">
</picture>

# OpenCamp: California Edition

A personal map that answers one question on a California dirt road: can I camp here? Search for a place, or click or rest the mouse on the map. The answer comes first, in the colour and pattern of the land under the pin, with the strictest rule that applies there, and how far the nearest open land is. Under it are Directions, Save, Copy and Share, then the local rules, tonight and tomorrow, the next 48 hours as a line, the elevation, the nearest water, dump station and gas, and who to call. Rules, Weather and Nearby each have a tab with everything on them. On a phone, press and hold for the short version.

It opens dark, with a dark map on which highways are drawn in clear red. The sun at the top right switches to light and the light map; "Same as this device" is under Layers > Appearance. Satellite imagery looks the same in both.

The buttons along the top show drinking water, gas or campgrounds from any distance. Save keeps a point in this browser only; it is not sent anywhere, and clearing the browser's data removes it.

## Quickstart (Mac)

**Live map:** https://andersliuu.github.io/OpenCamp-v1/

To run it yourself you need Node 22.18 or newer (`brew install node`, with [Homebrew](https://brew.sh)):

```sh
git clone https://github.com/andersliuu/OpenCamp-v1.git
cd OpenCamp-v1
npm install
npm run dev
```

Open http://localhost:5173. The land data is included. With no internet, the land, clicking, place names, coordinates, BLM routes, water and services and your own spots still work, over a saved copy of the topo map with main roads and towns (see "Snapshots"). Imagery and online search do not. Elevation and weather are looked up online; your own spots keep their elevation, and a place you have looked at keeps its elevation and its last forecast, with its age. Elsewhere you get the typical temperatures for the month. The live map saves itself (about 60 MB) on the first visit, so it opens offline from then on. Keep the page open until the Layers menu says "Saved for offline use". On an iPhone, add it to the home screen as well: Safari may otherwise clear it after a week without use. When a new version is ready, a bar offers to reload; it also takes over after the app has been closed and opened again.

## Refresh the land data

Needs tippecanoe, for the map tiles (`brew install tippecanoe`).

```sh
npm run data:all
```

Takes about five minutes. If a server fails or the result looks wrong, it stops with a message and leaves the current map alone. Reload the page afterwards.

Water, services, main roads and towns are separate, because OpenStreetMap's California file is 1.3 GB. They need osmium (`brew install osmium-tool`). Delete `data/raw/california.osm.pbf` first to get a newer one.

```sh
npm run data:services
npm run data:roads
```

Climbing crags come from OpenBeta's API and take a minute or two (`npm run data:crags`). Run it after the land: each crag's distance to open land is measured on it. If OpenBeta does not answer, the last download is measured again.

The saved copy of the USGS topo map (`npm run data:basemap`, about 6 minutes at two requests a second, needs `brew install pmtiles`) and the typical temperatures (`npm run data:normals`, which only change when NOAA publishes a new 30 years) have their own commands too.

`npm run data:refresh` does all of it the way the monthly job does: each source on its own, then the checks. See "Snapshots" below.

Also check by hand at each refresh:

- **West Mojave route closure** (https://www.blm.gov/california/wmrnp). It is a court order and can change any day. Update the note in `pipeline/process.ts` and the text in `src/ui/rulesPanel.ts`.
- **Local rules:** see `rules/README.md`. `docs/data-notes.md` lists the end date of each order under Recheck, and `node scripts/watch-rules.ts` lists the ones that have ended, end within 45 days, or whose page stopped answering. The monthly job opens an issue with that list. In the app, a rule past its end date stays as strict as it was and says the order has ended.

**February 1, 2027:** BLM shuts off its old national map addresses. This project already uses the new ones (`gis.blm.gov/natl/...`), so nothing should change. If a download fails, look at `pipeline/sources.ts`.

## Add your Google Maps saved places

1. At https://takeout.google.com, click "Deselect all", then select only **Saved** and **Maps (your places)**. Export and download the zip.
2. Unzip it into `my-places/`, so that `my-places/Takeout/Saved/` exists.
3. Run the import, then reload the page:

   ```sh
   npm run spots:import
   ```

   The first run takes a few minutes, because it looks names up on OpenStreetMap's Nominatim one per second, and elevations at USGS. Later runs reuse those answers.
4. Places it could not find, or was not sure of, are in `my-places/unresolved.csv`. Open a row's URL, right-click the place in Google Maps, copy its coordinates, and fill in `lat` and `lon` (California longitudes start with a minus). Run the import again. Leave filled-in rows in the file: that is where they are kept.

To correct a wrong pin, add a row for it to `unresolved.csv` with its URL, `lat` and `lon`. Typed-in coordinates always win.

Spots outside California are in `public/data/my-spots.json` but not on the map. That file and `my-places/` are personal and are never committed.

## What the colours mean

Green is open, yellow means check first, red means no camping. Patterns say the same without relying on colour. On the dark map the colours are the same ones, darker, and lines are light instead of dark:

| On the map | Status | Meaning |
|---|---|---|
| Plain green | Open BLM land | The usual BLM rules apply. A dotted edge means local rules may apply too; click to see them. |
| Faint green with short level dashes | Not checked | Nobody has confirmed the camping rules here, or a forest district has closures that cannot be drawn. The answer is "Rules not checked" or "Closures not mapped". |
| Plain yellow-green | Open National Forest land | The usual Forest Service rules apply. Stay limits differ by forest; click to see them. |
| Violet dots on either | Walk-in | Wilderness or study area. No motor vehicles. |
| Yellow with diagonal lines | Check first | Permits, set campsites, off-road areas, or the West Mojave route closure. |
| Red crosshatch | No camping | A day-use site, a closed area, or land too close to a campground. |
| Strong green with a dark edge | Campground | An established campground: camp in its sites. It may charge a fee or take reservations. |
| Grey with bold diagonal lines | Military | Closed to the public. |
| Plain pink | Park | Run by the National Park Service, with its own camping rules. Includes preserves, seashores and recreation areas. Click to see which one it is. |
| Nothing | Not BLM, National Forest or any of the above | |

Solid dark brown lines are roads on the National Forests' Motor Vehicle Use Maps; paler ones are open only part of the year. An orange dotted edge means you may drive or park up to 30 feet off the road. Dashed dark brown lines are BLM routes listed as open to the public. Other road lines are from USGS and may be closed. Small green triangles are BLM and Forest Service campgrounds. The red highways on the dark map come from OpenStreetMap; on the light map they are USGS's.

An amber dashed outline is a ranger district with closures this map does not show.

Forest lots under 5 acres are marked "check first": most are offices, work yards or scraps between roads.

From zoom 10, small square signs show drinking water (blue) and, in dark ink, RV dump stations, gas, propane and trash. Springs (white with a blue outline: untreated, and may be dry) appear from zoom 13, and give way to the others where they would overlap. Each can be switched off under Layers.

Small rocks are climbing crags, from [OpenBeta](https://openbeta.io): walls, formations and boulders with routes on them. Zoomed out you see the ones with more than 15 routes, and from zoom 10 all 7,200 or so. The mark says how far open land is, in a straight line: white with a tent in it means within 2 miles, so you can camp at the crag or next to it; an outline means within 15 miles; small and grey means farther. **Camp and climb**, along the top, shows them from any distance and leaves out the grey ones. Click a crag for its routes and grades and a link to its page on OpenBeta. A larger rock with a number on it is that many crags on one point: click it for the list of them. They can be switched off under Layers.

Your spots are pink hearts. The mark inside is a tick (open), dots (walk-in), an exclamation mark (check first), a cross (no camping) or a tent (established campground, whoever runs it; click it for the land status underneath). A plain heart is on neither BLM nor National Forest land. Zoomed out, nearby pins join into a numbered circle.

## Known limits

- **Not a legal guarantee.** Boundaries are approximate, and the BLM field office or ranger station has the final word.
- **Temporary closures, fire restrictions and road conditions are not shown.** Green can still be closed.
- **National Forest closures are only partly drawn.** Some are known only from a PDF map or a description. Those ranger districts have an amber dashed outline, and the panel says what is missing; `rules/README.md` lists them.
- The Forest Service's road data has almost no roads for Modoc and Six Rivers. Use those forests' own Motor Vehicle Use Maps.
- Forest Service campgrounds and trailheads are points, so each is drawn as a circle of 200 m: green for a campground, red for a trailhead or picnic area. Where the forest bans camping for some distance around, the rest of that distance is red.
- Many areas answer "Rules not checked": no BLM page with their camping rules was found. "Nearest open land" and the climbing crags leave them out.
- The data does not say which campgrounds take reservations or are open now. The panel's link searches Recreation.gov for the campground's name; some are first come, first served, and are not there.
- Long-Term Visitor Area, Clear Creek, Eastern San Diego County and West Mojave closure boundaries are partly approximate.
- A saved spot found by name can be up to 2 km off. Check it before relying on its colour.
- Military land comes from BLM's ownership data, which still includes some closed bases and scattered parcels around Fort Irwin. Army Corps of Engineers lakes are left out because they are open to the public.
- **A crag on the map is not permission to climb.** Seasonal closures (nesting raptors above all), private land and access rules are not shown. Crags come from OpenBeta's volunteers: some are missing or misplaced, and in 211 places every wall of an area was given the area's own point. Those are one numbered mark, and where each wall really stands is not known. "Near open land" is a straight line; the drive can be much longer, and a campground does not count.
- Water and services come from OpenStreetMap volunteers. Some are missing, seasonal or gone; do not rely on a single tap. Only places in California are included, so near the border something closer may be in the next state.
- The forecast is a 3 km model. In a week of checks its lows in the mountains were usually 9°F off, mostly too warm in valleys, so with a connection the National Weather Service gives tonight and tomorrow: usually 6°F off there. The panel warns of colder valleys from 4,000 ft. Nothing is corrected. On the coast the nearest point of the model can lie in the sea, which is milder than the land.
- California only.

## Snapshots: what the map shows when a source stops

The app keeps a copy of everything it draws on, so that it still shows something useful when a server does not answer or there is no signal. A bar on the map says which source is down and what you are looking at instead, and the Layers menu lists the date of each copy.

| Source | When it does not answer |
|---|---|
| Land, forests, parks, military land, recreation sites, BLM routes, place names, water and services, climbing crags | Always drawn from the saved copy |
| USGS topo map | The saved copy of California (zoom 5 to 10), stretched when you zoom in further, with town names from OpenStreetMap |
| USGS road lines | Main roads from OpenStreetMap |
| USGS imagery | The topo map |
| "Other public land" | Not shown |
| Weather | The National Weather Service forecast for that place, if it was fetched in the last 12 hours. It shows at once, while a newer one is fetched. Otherwise the 48-hour HRRR forecast kept on the device, for any place in California, with its age. Once its hours have passed: the last National Weather Service forecast. Without either: the typical low and high for the month at the nearest NOAA station, marked "not a forecast" |
| Elevation (terrain tiles) | USGS, which takes 9 to 25 seconds. Without a connection: the answer already received for that spot, otherwise "unavailable" |
| Online place search | The saved place names |

**The monthly refresh** (`.github/workflows/refresh.yml`, the 3rd of each month, or "Run workflow" on the Actions tab) downloads every source again. It is careful in three ways:

- **Each source on its own.** One that fails, or suddenly sends a fifth more or fewer records, keeps its last good copy and its old date; the rest are refreshed.
- **A refresh must never open land.** The new data is compared with the last good data on a grid of 1.2 million points and rule by rule (`pipeline/compare.ts`). If more than 5,000 acres became more permissive, or any named area's rule loosened or vanished, or a known place in `tests/realdata.test.ts` changed, nothing is published and an issue is opened with the comparison. If the change is real, run the workflow by hand with "accept" ticked.
- **It watches the hand-written rules** and opens an issue for orders ending within 45 days and rule pages that stopped answering.

GitHub switches scheduled jobs off in a repository with no activity for 60 days. Every run pushes to `gh-pages`, which keeps it alive; if it stops anyway, the Layers menu says that the land data is over 60 days old. Then open the Actions tab and enable the workflow again.

Each published refresh is saved as a snapshot: a release named `data-YYYY-MM-DD` whose attachment holds the published files and every source's last good download. The newest six are kept. They live in releases so that the repository does not grow by the whole data set every month.

```sh
node scripts/snapshot.ts list                         # which snapshots exist
npm run publish:site -- --snapshot 2026-12-22         # put that day's data back on the live map
node scripts/snapshot.ts restore 2026-12-22           # copy it into this folder, to look at it with npm run dev
```

`npm run publish:site` without `--snapshot` uses the newest snapshot, so publishing new code never puts older data back. To publish data you refreshed by hand, save it first with `node scripts/snapshot.ts save`.

## The forecast

`.github/workflows/forecast.yml` runs four times a day, a little over two hours after each long run of NOAA's HRRR model. It downloads 48 hours, cuts out California and packs them into one file of about 2.4 MB, `hrrr.bin.gz` on the `forecast` branch. That branch is meant to hold a single commit, which each run replaces. The app reads the file from there and keeps it for offline use.

- The job that runs Python and its packages can only read. A second job, which can write, checks the file with the app's own reader (`scripts/forecast.ts`) before it publishes it.
- NOAA being late, or a run with something missing, ends green and leaves the last good forecast in place. If the live forecast is over 24 hours old, an issue is opened; it closes by itself.
- The packages are pinned with their hashes in `pipeline/forecast/requirements.txt`. To renew them, change `requirements.in` and run the `uv pip compile` line at the top of `docs/data-notes.md`, "The forecast".

To look at one by hand: `python pipeline/forecast.py out.bin.gz`, then `node scripts/forecast.ts check out.bin.gz`. What was measured, and the format, are in `docs/data-notes.md`.

## Publish the live map

```sh
npm run publish:site
```

This tests and builds your last commit and puts it on the `gh-pages` branch. The Nevada edition (https://andersliuu.github.io/OpenCamp-v1/nevada/) is published from the `nevada` branch and is left as it is. Your saved places are never included. It then waits for GitHub to deploy it and downloads every file of the live site five times over, comparing each with the build (`scripts/check-live.ts`, which needs the `gh` command). A publish is finished when that passes.

If the live site sends empty or damaged files although nothing changed, deploy it afresh with `npm run publish:site -- --force`. To check the live site at any time: `node scripts/check-live.ts`.

## Cell coverage

**Cell signal**, along the top, is a heat map of the 4G or 5G signal a carrier reports, from strong to weak. It takes the place of the land colours, signs, crags and spots, so that the map stays readable; press it again, or any other button beside it, to get them back. Verizon, AT&T or T-Mobile is chosen at the bottom. With it on or off, the panel says what all three report at the place you clicked. It is what the carriers tell the FCC, from computer models, to about 250 m. Real signal is often worse.

The FCC publishes new files twice a year, and its site has no open address to fetch them from, so this is done by hand. No account is needed:

1. Open https://broadbandmap.fcc.gov/data-download/data-by-provider
2. Type `Verizon` and choose "Verizon Communications Inc.".
3. Under Mobile Broadband, choose California. Next to 4G LTE, open the download menu and choose "Hexagon Coverage - GeoPackage". 5G-NR (7/1 Mbps) can be added the same way; where the two differ, the better one counts.
4. Do the same for AT&T and T-Mobile.
5. Run `npm run data:cell` and reload the page. It finds the files in Downloads, zipped or not. They can be deleted afterwards.

## Data sources

| What | Source | Licence |
|---|---|---|
| BLM land, wilderness and study areas, special areas, recreation sites, field offices, military and park land | [Bureau of Land Management](https://gis.blm.gov/natl/rest/services) | Public domain (US government) |
| National Forest land, ranger districts, wilderness, recreation sites, Motor Vehicle Use Map roads | [US Forest Service, Enterprise Data Warehouse](https://data.fs.usda.gov/geodata/edw/) | CC BY 4.0, USDA Forest Service |
| Park names | [National Park Service](https://public-nps.opendata.arcgis.com/) | Public domain (US government) |
| Desert tortoise habitat (West Mojave closure) | US Fish and Wildlife Service | Public domain (US government) |
| Inyo no-camping areas | Mono County, "Camp Like a Pro" map | Published without a stated licence |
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
python -m unittest pipeline/test_forecast.py   # needs numpy only
```

`PLAN.md` is the spec. `docs/data-notes.md` records what each data source returned and the acceptance checks.
