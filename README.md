<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/opencamp-logo-dark-3000.png">
  <img src="brand/opencamp-logo-3000.png" alt="OpenCamp: California Edition" width="480">
</picture>

# OpenCamp v1

A personal map of where dispersed camping is generally allowed on BLM and National Forest land in California. Search for a place, or click or rest the mouse on the map, to see whose land it is, what rules apply, who to call, and where the nearest water, dump station and gas are. Clicking also shows the elevation and the weather forecast. On a phone, press and hold for the short version.

## Quickstart (Mac)

**Live map:** https://andersliuu.github.io/OpenCamp-v1/

To run it yourself you need Node 22.18 or newer (`brew install node`, with [Homebrew](https://brew.sh)):

```sh
git clone https://github.com/andersliuu/OpenCamp-v1.git
cd OpenCamp-v1
npm install
npm run dev
```

Open http://localhost:5173. The land data is included. With no internet, the land, clicking, place names, coordinates and your own spots still work; water and services also work. The background map, USGS roads, BLM routes and online search do not. Elevation and weather are looked up online; your own spots keep their elevation, and a place you have looked at keeps its last forecast, with its age. The live map saves itself (about 35 MB) on the first visit, so it opens offline from then on. Keep the page open until the Layers menu says "Saved for offline use". On an iPhone, add it to the home screen as well: Safari may otherwise clear it after a week without use. When a new version is ready, a bar offers to reload; it also takes over after the app has been closed and opened again.

## Refresh the land data

Needs tippecanoe, for the map tiles (`brew install tippecanoe`).

```sh
npm run data:all
```

Takes about five minutes. If a server fails or the result looks wrong, it stops with a message and leaves the current map alone. Reload the page afterwards.

Water and services are separate, because OpenStreetMap's California file is 1.3 GB. This needs osmium (`brew install osmium-tool`). Delete `data/raw/california.osm.pbf` first to get a newer one.

```sh
npm run data:services
```

Also check by hand at each refresh:

- **West Mojave route closure** (https://www.blm.gov/california/wmrnp). It is a court order and can change any day. Update the note in `pipeline/process.ts` and the text in `src/ui/rulesPanel.ts`.
- **Local rules:** see `rules/README.md`. The refresh warns about orders that have run out; `docs/data-notes.md` lists their dates under Recheck.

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

Green is open, yellow means check first, red means no camping. Patterns say the same without relying on colour:

| On the map | Status | Meaning |
|---|---|---|
| Plain green | Open BLM land | The usual BLM rules apply. A dotted edge means local rules may apply too; click to see them. |
| Plain yellow-green | Open National Forest land | The usual Forest Service rules apply. Stay limits differ by forest; click to see them. |
| Violet dots on either | Walk-in | Wilderness or study area. No motor vehicles. |
| Yellow with diagonal lines | Check first | Permits, set campsites, off-road areas, or the West Mojave route closure. |
| Red crosshatch | No camping | A campground or a closed area. |
| Grey with bold diagonal lines | Military | Closed to the public. |
| Plain pink | Park | Run by the National Park Service, with its own camping rules. Includes preserves, seashores and recreation areas. Click to see which one it is. |
| Nothing | Not BLM, National Forest or any of the above | |

Solid dark brown lines are roads on the National Forests' Motor Vehicle Use Maps; paler ones are open only part of the year. An orange dotted edge means you may drive or park up to 30 feet off the road. Dashed dark brown lines are BLM routes listed as open to the public. Other road lines are from USGS and may be closed. Small dark triangles are BLM and Forest Service campgrounds.

An amber dashed outline is a ranger district with closures this map does not show.

Forest lots under 5 acres are marked "check first": most are offices, work yards or scraps between roads.

From zoom 10, small square signs show drinking water (blue), RV dump stations (brown), gas (black), propane (orange), trash (green) and springs (white with a blue outline: untreated, and may be dry). Each can be switched off under Layers.

Your spots are pink hearts. The mark inside is a tick (open), dots (walk-in), an exclamation mark (check first), a cross (no camping) or a tent (developed campground, whoever runs it; click it for the land status underneath). A plain heart is on neither BLM nor National Forest land. Zoomed out, nearby pins join into a numbered circle.

## Known limits

- **Not a legal guarantee.** Boundaries are approximate, and the BLM field office or ranger station has the final word.
- **Temporary closures, fire restrictions and road conditions are not shown.** Green can still be closed.
- **National Forest closures are only partly drawn.** Some are known only from a PDF map or a description. Those ranger districts have an amber dashed outline, and the panel says what is missing; `rules/README.md` lists them.
- The Forest Service's road data has almost no roads for Modoc and Six Rivers. Use those forests' own Motor Vehicle Use Maps.
- Forest Service campgrounds and trailheads are points, so each is drawn as a circle: 200 m, or as wide as the forest's own no-camping distance.
- Many areas say "Rules not confirmed, call the field office": no BLM page with their camping rules was found.
- Most campgrounds are single points, so the land around them is not red. The panel names any campground within about 200 m.
- Long-Term Visitor Area, Clear Creek, Eastern San Diego County and West Mojave closure boundaries are partly approximate.
- A saved spot found by name can be up to 2 km off. Check it before relying on its colour.
- Military land comes from BLM's ownership data, which still includes some closed bases and scattered parcels around Fort Irwin. Army Corps of Engineers lakes are left out because they are open to the public.
- Water and services come from OpenStreetMap volunteers. Some are missing, seasonal or gone; do not rely on a single tap. Only places in California are included, so near the border something closer may be in the next state.
- California only.

## Publish the live map

```sh
npm run publish:site
```

This tests and builds your last commit and puts it on the `gh-pages` branch. Your saved places are never included. It then waits for GitHub to deploy it and downloads every file of the live site five times over, comparing each with the build (`scripts/check-live.ts`, which needs the `gh` command). A publish is finished when that passes.

If the live site sends empty or damaged files although nothing changed, deploy it afresh with `npm run publish:site -- --force`. To check the live site at any time: `node scripts/check-live.ts`.

## Data sources

| What | Source | Licence |
|---|---|---|
| BLM land, wilderness and study areas, special areas, recreation sites, field offices, military and park land | [Bureau of Land Management](https://gis.blm.gov/natl/rest/services) | Public domain (US government) |
| National Forest land, ranger districts, wilderness, recreation sites, Motor Vehicle Use Map roads | [US Forest Service, Enterprise Data Warehouse](https://data.fs.usda.gov/geodata/edw/) | CC BY 4.0, USDA Forest Service |
| Park names | [National Park Service](https://public-nps.opendata.arcgis.com/) | Public domain (US government) |
| Desert tortoise habitat (West Mojave closure) | US Fish and Wildlife Service | Public domain (US government) |
| Inyo no-camping areas | Mono County, "Camp Like a Pro" map | Published without a stated licence |
| State border | US Census Bureau | Public domain (US government) |
| Place names, background maps, roads, elevation | [US Geological Survey, The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) | Public domain (US government) |
| Water and services, online place search | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), extract by [Geofabrik](https://download.geofabrik.de/) | ODbL 1.0 |
| Weather | [National Weather Service](https://www.weather.gov/documentation/services-web-api) | Public domain (US government) |
| Camping rules | BLM and Forest Service pages, linked from each rule | |
| Public Sans typeface | US Web Design System | SIL OFL 1.1 |

`public/data/services.json` is a database made from OpenStreetMap, so it is shared under the ODbL too.

## Tests

```sh
npm test
```

`PLAN.md` is the spec. `docs/data-notes.md` records what each data source returned and the acceptance checks.
