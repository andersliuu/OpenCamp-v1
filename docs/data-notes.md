# Data notes

Checked 2026-12-10 against the live services. "Count" is features intersecting the
California bounding box (west -124.48, south 32.53, east -114.13, north 42.01).

## Services

| Key | Layer | Count | Name field | Notes |
|---|---|---|---|---|
| `state` | Census TIGERweb `State_County/MapServer/0` | 1 | `NAME` | California border, `STUSAB='CA'`. Added so land is clipped to the real border. |
| `blm` | `BLM_Natl_SMA_Cached_BLM_Only/MapServer/2` | 26 (20 CA, 2 AZ, 2 NV, 1 ID, 1 OR) | `ADMIN_UNIT_NAME` | See "BLM polygons" below. |
| `offices` | `BLM_Natl_AdminUnit/MapServer/3` ("Field Boundary") | 43 (14 CA) | `ADMU_NAME` | Layers: 0 office points, 1 state, 2 district, **3 field**, 4 other. `ADMU_ST_URL` is only the state page, so office URLs need a hand-made table. |
| `wilderness` | `BLM_Natl_NLCS_WLD_WSA/MapServer/0` | 162 (101 CA) | `NLCS_NAME` | |
| `wsa` | `BLM_Natl_NLCS_WLD_WSA/MapServer/1` | 178 (63 CA) | `NLCS_NAME` | |
| `acec` | `BLM_Natl_ACEC/MapServer/0` ("Designated") | 304 (238 CA) | `ACEC_NAME` | Used instead of the plan's CA layer: the 238 CA records are identical, and it adds Arizona-run ACECs inside California (e.g. Big Marias). |
| `nlcs` | `BLM_Natl_NLCS_NM_NCA/MapServer/0` | 21 (12 CA) | `NCA_NAME` | State field `STATE_ADMN`. `BLM_Natl_NLCS_NM_NCA_poly` is the same areas in 983 pieces. Does not include the California Desert Conservation Area. |
| `rma` | `BLM_CA_RMA/FeatureServer/0` | 79 | `RMA_Name` | `RMA_DSG` = `SRMA` (59, 3.73M acres) or `ERMA` (20, 1.23M acres). CA-administered only. |
| `recs` | `BLM_CA_RECS/FeatureServer/1` (polygons) | 90 | `FET_NAME` | See "Recreation polygons". CA-administered only. |
| `recpts` | `BLM_CA_RECS/FeatureServer/0` (points) | 622 | `FET_NAME` | Type in `FET_SUBTYPE`; `LAT`/`LONG` attributes are 0 for some records, so use the geometry. |

All layers support pagination, `f=geojson`, and have `maxRecordCount` 2000 except TIGERweb (100000). Object id field is `OBJECTID` everywhere.

## Findings that changed the plan (user decisions, 2026-12-10)

**Recreation polygons.** The plan made every polygon in `recs` red. By `FET_SUBTYPE` the 90 polygons are:

| Subtype | Polygons | Acres (sum of `GIS_ACRES`, overlaps counted twice) | Treatment |
|---|---|---|---|
| Campground | 14 | 120 | `no` |
| OHV Designated Area | 10 | 455,212 | `check`, with a note: camping usually allowed, may need a permit or fee |
| SRMA | 54 | 4,147,039 | ignored; `rma` covers it |
| ERMA | 12 | 1,182,082 | ignored; `rma` covers it |

Standing rule from the user: any other layer that would paint large areas red or amber where dispersed camping is actually allowed must be raised before it is applied.

**State filter.** `ADMIN_ST='CA'` means California-*administered*: it includes part of northwest Nevada and drops California land run by Arizona offices (Imperial Dam is `ADMIN_ST='AZ'`, Yuma Field Office). So: download by bounding box, clip to the California border, and name whichever office manages the land.

**Base map.** `USGSImageryTopo` returns 404 and is not in the server's list (`USGSHydroCached`, `USGSImageryOnly`, `USGSShadedReliefOnly`, `USGSTopo`). Using `USGSImageryOnly`.

## Other findings

- **BLM polygons.** Not parcels: one California record holds 6,492 separate pieces (about 250,000 vertices). They must be split into single polygons. `ADMIN_UNIT_NAME` is always "Bureau of Land Management", so the field office has to come from the `offices` polygons.
- **LTVAs.** No attribute marks them. In `rma` they are four SRMAs with "LTVA" in the name (Midland, Hot Spring, Tamarisk, Pilot Knob). Imperial Dam LTVA (Arizona-run) is in none of these layers.
- **Campgrounds.** 54 of the points have subtype "Campground" but only 14 campground polygons exist, so most campgrounds have no red area, only a symbol.
- **Coverage gap.** `rma` and `recs` hold nothing for the Arizona- and Nevada-run land inside California.
- **`sma_all`** cached tiles respond at `/MapServer/tile/{z}/{y}/{x}` (JPEG, levels 0-23).
- **Nominatim** responds (200).
- **GNIS**: `https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_CA_Text.zip` (2.8 MB, dated 2026-12-08) contains `Text/DomesticNames_CA.txt`: 52,725 rows, pipe-delimited, UTF-8 with BOM and CRLF. Columns used: `feature_name`, `feature_class`, `county_name`, `state_name`, `prim_lat_dec`, `prim_long_dec`. Some rows have a primary point in Arizona or Nevada.

## Tools

Node 22.23.5, tippecanoe 2.79.0, pmtiles (Homebrew), mapshaper 0.8.21.

## First download (2026-12-10, 26 seconds, 82 MB in `data/raw/`)

| File | Features | Size |
|---|---|---|
| state | 1 | 0.3 MB |
| blm | 26 | 24.8 MB |
| offices | 43 | 12.2 MB |
| wilderness | 162 | 14.6 MB |
| wsa | 178 | 11.9 MB |
| acec | 304 | 6.2 MB |
| nlcs | 21 | 8.4 MB |
| rma | 79 | 1.6 MB |
| recs | 90 | 1.5 MB |
| recpts | 622 | 0.1 MB |

These are whole features that touch the bounding box (so they include other states' land); clipping to California happens in `process.ts`.

## Task 3 measurements and decisions (2026-12-10)

**Mapshaper clips this data wrongly unless it is repaired first.** Clipping the raw `blm` file kept only 7.8M of 15.0M acres, with no error. `-clean allow-overlaps gap-fill-area=0 sliver-control=0` before `-clip` fixes it. It also drops pieces when areas within one layer overlap (ACECs, monuments), so each restriction area is clipped as its own layer. `-erase` still gave wrong answers on this data and is not used. `process.ts` therefore compares its output with the downloads at 100,000 points and refuses to publish if more than 8 disagree (last run: 0 to 2 per layer). The numbers below come from GEOS (via Shapely), where area inside plus area outside adds up exactly.

BLM land inside California: **15.0M acres**. Share covered by each layer (they overlap):

| Layer | Acres | Share |
|---|---|---|
| ACEC | 6.42M | 43% |
| Wilderness | 4.17M | 28% |
| SRMA | 2.95M | 20% |
| National monuments and similar | 2.88M | 19% |
| WSA | 0.50M | 3% |
| OHV areas | 0.36M | 2% |
| Campground polygons | 120 acres | 0% |

The plan as first written would have been 23% open, 19% walk-in, 57% check. With ACEC, SRMA and monuments kept green: about 67% open, 31% walk-in, 2% check.

**West Mojave route closure.** BLM's page (https://www.blm.gov/california/wmrnp) says that since March 24, 2026, under a federal court order, all routes in desert tortoise and Lane Mountain milk-vetch critical habitat in the West Mojave planning area are closed to recreational driving, street-legal vehicles included; about 37% of the area's OHV routes. **This comes from a court order and can change at any time: re-check that page whenever the data is refreshed.**

**Closure boundary (applied 2026-12-10 with the user's approval).** The January 2026 court order closes routes in "desert tortoise and LMMV designated critical habitat" and says all of the milk-vetch habitat is inside the tortoise habitat, so the tortoise habitat is the legal boundary. BLM publishes its closure only as PDF maps. Source used: US Fish & Wildlife critical habitat, `https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer/0`, `sciname='Gopherus agassizii'`.

- **Planning-area clip.** The user asked for BLM's own boundary. `https://eplanning.blm.gov/arcgis/rest/services/Hosted/BLM_CA_WEMO_Final/FeatureServer` returned 502 on every try on 2026-12-10, `BLM_CA_LUPA` has no West Mojave entry, and ArcGIS Online has no BLM copy. Fallback: longitude -115.563, read off BLM's September 30, 2026 Joshua Tree map. It affects only the Pinto Mountains unit (about 2,300 acres of BLM land east of the line); the other units lie wholly inside the boundary.
- **Holes.** The service's GeoJSON sends each hole as its own polygon (the Randsburg hole came back as habitat). `closureAreas` treats a nested piece as a hole. The BLM layers do not have this fault.

## Task 3 output (2026-12-10)

| File | Size | Contents |
|---|---|---|
| `public/data/index.json` | 8.2 MB (target was under 40) | simplified to 10 m: 6,756 BLM polygons, 3,417 restriction polygons, 21 offices |

Resulting split of BLM land: 66.7% open, 30.9% walk-in, 2.4% check, 117 acres no.

Vector tiles were built at first and then dropped: drawing `index.json` directly took 0.36 s for the whole state, versus 0.32 to 0.51 s with tiles (Chrome, M5 Pro).

## Land index (Task 5, 2026-12-10)

`index.json` grew to 14.8 MB when the rules and the `open` and `zones` layers were added; in the production build the land is on screen about 0.75 s after the page starts loading (Chrome). Parsing takes about 56 ms and a click about 2 ms (worst 9 ms) in Node on an M5 Pro, so no spatial index or worker is used. With Task 4's rules, BLM land is about 58% open, 30% walk-in, 12% check and 0.4% no (sampled).

## Gazetteer (Task 6, 2026-12-10)

`public/data/gazetteer.json`: 47,052 places, 2.0 MB (target under 8). From the California GNIS file, minus:

- classes **Canal, Channel, Gut, Levee** (waterworks nobody navigates to), **Civil** (counties, city limits, reservations) and **Census** (repeats each town's name);
- names ending "(historical)";
- points outside the California bounding box.

Current GNIS has no campgrounds or parks, and calls the Trona Pinnacles just "The Pinnacles". So the BLM names the app already has (areas, recreation sites other than toilets) are added, which is why `data:gnis` runs after `data:process`.

## Roads (added 2026-12-10 at the user's request)

Drawn live, not downloaded: `https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer` (USGS) and `https://gis.blm.gov/natl/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer` layers 0 and 1 (BLM routes; 6,574 and 15,399 in California).

BLM's layer includes routes the public may not drive. 4,066 carry the explanation "Closed to OHV recreation..." from the West Mojave court order; others are for staff or permit holders. The `DRIVABLE` filter in `src/map.ts` leaves them out. It matches BLM's wording, so check that the wording has not changed at each refresh.

## Acceptance checks

Run in Chrome on 2026-12-10.

1. **Search "Lone Pine":** pin in town; "Not on BLM land"; nearest BLM land 0.7 mi W, with a dashed line to it; nearest open land 0.8 mi NW. Pass.
2. **Search "Trona Pinnacles":** "On BLM land", Open, Ridgecrest Field Office, with the Trona Pinnacles ACEC listed. Pass.
3. **Paste `34.0522, -118.2437`:** "Not on BLM land"; nearest BLM land 26 mi N; "Show both" fits the pin and the land. Pass.
4. **Internet off** (everything but localhost blocked): 1 and 3 gave the same answers, the land stayed drawn, clicking worked, and the legend said "Base map unavailable (offline?)". Pass.

## Military land (2026-12-12)

`military` is `BLM_Natl_SMA_Cached_with_PriUnk/MapServer/21` (Department of Defense), without `ADMIN_AGENCY_CODE = 'USACE'`: that is Army Corps of Engineers dams and lakes, open to the public. One record with the plain code `DOD` holds 301 pieces and also contains such lakes (Success, Kaweah, Pine Flat, Prado, Mojave River dam, Englebright); `pipeline/installations.ts` drops them by position. `ADMIN_UNIT_NAME` is empty on every record, so names come from USGS GNIS points in the same file. None of 736 sampled points on military land were also BLM land.

`parks` is layer 23 of the same service (National Park Service), also without names. The names come from the Park Service's own boundary layer, cut to that land because its boundaries include private land. 99.7% of the land is named; the rest lies just outside the published boundaries (mostly around Redwood) and shows as "National Park Service land". Parks change no status or distance.

## First load (2026-12-12)

The land used to wait for MapLibre's `load` event, which needs every visible tile, so it was as slow as the slowest server. USGS's road service (`carto.nationalmap.gov`) takes up to 5 s a tile when busy and sometimes answers `502` without a CORS header, which the browser reports as "Failed to fetch". The land now waits only for the style, and road tiles are tried three times.

## National Forests (2026-12-12)

Forest Service Enterprise Data Warehouse, `https://apps.fs.usda.gov/arcx/rest/services/EDW/`. It answers with an error 500 now and then; the same query works on a retry.

| Key | Layer | Count | Notes |
|---|---|---|---|
| `forests` | `EDW_BasicOwnership_01/0`, `ownerclassification = 'USDA FOREST SERVICE'` | 24 | **Ownership, not `EDW_ForestSystemBoundaries`:** the administrative boundary also takes in private land. Of 8,806 sample points on this layer, 3 were also BLM land, none military or park. |
| `districts` | `EDW_RangerDistricts_03/1` | 76 | Names only; cut to the land above. The Lake Tahoe Basin has no districts. |
| `fswild` | `EDW_Wilderness_02/0` | 87 | Walk-in. |
| `fssites` | `EDW_InfraRecreationSites_01/0` | 2,334 | Points. `development_scale` 0 and 1 are dispersed sites, so only 2 to 5 are used. |
| `mvum` | `EDW_MVUM_02/1` | 27,429 | Roads. `EDW_MVUM_01` has the same fields. Even `symbol` values are seasonal. Only 7 roads for Modoc and 2 for Six Rivers. |
| `mvumtrails` | `EDW_MVUM_02/2` | 5,166 | Only trails open to 4x4s (`fourwd_gt50inches`) are drawn. |
| `inyo` | Mono County's "Camp Like a Pro" map, which the Inyo camping page sends people to | 22 | Inyo's recreation restriction areas, research areas and the bristlecone forest. Entries without a description are left out. |

**No field marks dispersed camping.** The service, its legend and its metadata never mention it. `TA_SYMBOL` looked likely but is the road surface (3 is exactly the 2,103 paved roads). The rule is printed on the PDF maps instead, so it was read from 60 sheets covering all 18 forests in the region's MVUM finder:

| Forest | Parking note on the map |
|---|---|
| Modoc | dispersed camping up to 30 ft from the road's centre line, all year |
| Klamath | park up to 30 ft from the edge of the road |
| Cleveland | no driving off the road for dispersed camping |
| Angeles, Inyo, Lassen, Los Padres, Mendocino, Plumas, San Bernardino, Shasta-Trinity, Sierra, Six Rivers, Stanislaus, Tahoe | one vehicle length from the edge of the road |
| Eldorado | the sheets read are images; its camping page says one vehicle length |
| Sequoia, Lake Tahoe Basin | no distance found |
| Humboldt-Toiyabe, Rogue River-Siskiyou, Fremont-Winema | sheets not checked |

No California forest was found with the 300 ft corridor common elsewhere.

**San Bernardino** is now the John Wayne National Forest on the Forest Service's site; the data still has the old name.

**Sizes.** `index.json` went from 15.3 to 29.5 MB (3.1 to 6.5 MB compressed). The roads are vector tiles (`forest-roads.pmtiles`, 6.5 MB, read in pieces as you zoom in), against 14.9 MB as GeoJSON. That made the land appear after 7 s on a slow connection instead of 4 s, so the next day the drawing moved to tiles as well.

## Land tiles and offline use (2026-12-13)

`land.pmtiles` (10.1 MB, read in pieces) holds everything the map draws. `index.json` only answers clicks, and loads behind the map. It stores coordinates as steps from one point to the next (`src/geo/packed.ts`), which took it from 5.7 to 3.2 MB compressed. Median of three first visits, base map blocked:

| Connection | | Land drawn | Clicks answered |
|---|---|---|---|
| 50 Mbps | before | 2.35 s | 2.32 s |
| | after | 1.17 s | 1.48 s |
| 10 Mbps, processor slowed 4 times | before | 7.64 s | 7.66 s |
| | after | 1.74 s | 5.46 s |

`src/sw.js` then saves the whole app, about 35 MB, so it opens without a connection. Every file is checked against its hash, because browsers can hand over an older copy or only part of a tile file. Each build has a cache of its own name; a new version is saved in the background and takes over once the app has been closed.

## Decisions on National Forest land (2026-12-13)

- **Parcels under 5 acres** are "check first". There are about 1,100: ranger station lots in towns, such as the one in Lone Pine, and scraps between roads.
- **Military land wins where it overlaps** forest land. The records overlap by about 245 acres at Fort Hunter Liggett.
- **BLM wilderness study areas are not applied to forest land.** The outline of the Casa Diablo study area covers about 4,300 acres of Inyo National Forest, which stay open. The study is BLM's and covers BLM land; not confirmed with either agency.

## Water and services (2026-12-13)

OpenStreetMap, Geofabrik's California extract of 2026-12-12 (1.3 GB, checked against its published MD5), filtered with osmium. `services.json` is 0.6 MB: 5,525 drinking water taps, 115 water points, 144 RV dump stations, 8,082 gas stations, 147 propane sellers, 2,818 trash containers, 6,044 springs. Left out: anything tagged private, closed to the public, disused, abandoned or broken, and water tagged not for drinking. osmium gives each building outline twice, so places are told apart by position. Buildings are shown at the middle of their outline. Springs are never offered as the nearest water.

One Overpass request was tried first; the server answered 502.

## Climbing crags (2026-12-24)

OpenBeta's GraphQL API (`https://api.openbeta.io`, no key), the `areas` query for leaves under USA > California, 500 at a time sorted by name: 16 requests, under a minute. A leaf is a wall, formation or boulder with the routes themselves on it. 7,698 leaves came back; 7,208 have routes and a place inside California, with 36,521 routes between them. Only 359 have more than 15 routes, and 9 more than 50, so "all crags" is not too much to map: `crags.json` is 0.9 MB. The limit of 30,000, past which only crags over 15 routes would be kept, is nowhere near.

Distance to open land, straight line, from the land index (18 seconds for all): 2,351 are on open land, 3,958 within 2 miles, 7,015 within 15, 193 farther. So the 15-mile line leaves out little (the Bay Area, the coast, Malibu); the 2-mile mark is the one that tells crags apart. Joshua Tree's Hidden Valley is 9 miles from open BLM land, Yosemite Valley 7 to 10.

Names carry Mountain Project's ordering marks ("6. Middle Cathedral Rock", "B. El Capitan", "(t) Eagle Pinnacle", "* Tuolumne Bouldering") and 1,260 are inverted ("Cookie Cliff, The"). `cragName()` cleans both, for display only. Grades come as labels with counts; the range shown is the lowest to the highest Yosemite grade and V grade, and "Unknown", "4th", "Easy 5th", aid and ice grades are left out. 74 crags have no grade it knows, and 97 no kind of route.

211 places hold more than one crag on exactly the same point (768 crags; 94 pairs, up to 27 at Williamson Rock): an area's own coordinates given to every wall in it. Each is drawn as one mark with the number of crags on it, named for the area most of them are in (in 187 of the 211 they all share one), and a click lists them. That leaves 6,651 marks for 7,208 crags. The marks are joined in the app (`cragMarks()`), so the file still has every crag. The numbered mark follows Mountain Project's map, which draws one numbered ring per area; unlike there, crags are only joined when they are on the same point, not by zoom.

The server sorts by name only, and names repeat, so a page boundary could in theory drop one crag and repeat another. A repeat makes the download ask for everything once more and keep what either round saw.

The workspace this was built in could not reach the API, so the first download ran as a one-off GitHub Actions job on the branch; the monthly refresh does it from now on, after the land.

Not used: photos (not CC0), descriptions, route lists. Not known: closures and access.

## Elevation and weather (2026-12-13)

- **Elevation, since 1.5.0 the fallback and what `npm run spots:import` uses:** `https://epqs.nationalmap.gov/v1/json?x=LNG&y=LAT&units=Feet&wkid=4326`, no key, allows browsers. Outside its coverage it answers with plain text or -1000000, both treated as no elevation.
- **Weather:** `https://api.weather.gov/points/LAT,LNG` gives the address of the forecast for that 2.5 km square. No key, allows browsers. Answers are reused for an hour, and the last 100 are kept for offline use. Tonight and tomorrow are picked by the clock, so a forecast from two days ago still gives the right night.

## Elevation from terrain tiles (2026-12-23)

USGS takes 9 to 25 seconds, and its other service (3DEP `getSamples`) 14 and 19. So the panel reads the Terrain Tiles on AWS Open Data first (`src/terrain.ts`): `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`, no key, allows browsers. Height in metres is `R * 256 + G + B / 256 - 32768`. In the United States they are made from USGS 3DEP.

Feet above (+) or below (−) USGS, the pixel under the point, at four zooms:

| Place | USGS | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|
| Pismo Beach, sand | 7 ft | +10 | +9 | +9 | +9 |
| Bodega Head | 215 ft | −7 | −3 | −1 | +1 |
| Big Sur, slope over the sea | 1,051 ft | +27 | +6 | +10 | +3 |
| Crescent City | 41 ft | +8 | +5 | 0 | 0 |
| Fresno | 296 ft | −1 | −1 | −1 | −1 |
| Davis | 49 ft | +4 | +4 | +4 | +4 |
| Buttonwillow | 267 ft | +1 | +1 | +1 | +1 |
| Badwater Basin | -267 ft | +15 | +15 | +15 | +16 |
| Searles Valley | 1,906 ft | −25 | −1 | +2 | +4 |
| Alabama Hills | 4,651 ft | −12 | −10 | −10 | −10 |
| Joshua Tree, Queen Valley | 4,438 ft | +3 | +2 | +2 | +2 |
| Imperial Valley | -39 ft | +3 | +3 | +4 | +4 |
| Tuolumne Meadows | 8,589 ft | −5 | −5 | −5 | −5 |
| Tioga Pass | 9,951 ft | −5 | −8 | −9 | −8 |
| Mammoth Lakes | 7,871 ft | +10 | +8 | +7 | +7 |
| Mount Whitney summit | 14,489 ft | −13 | −12 | −12 | −12 |
| Kings Canyon wall | 3,862 ft | +15 | +33 | +24 | +29 |
| Yosemite, below Glacier Point | 4,856 ft | −41 | −14 | −17 | −15 |
| Kern Canyon side | 1,958 ft | +79 | +41 | +24 | +16 |
| Feather River canyon side | 2,349 ft | +35 | +12 | −7 | −14 |

The last four are steep; the others are at most 16 ft out at zoom 15. The limits were 20 ft on flat ground and 150 ft on steep. Four steep places were too few to choose a zoom, so 16 more, in canyons and on sea cliffs:

| Place | USGS | 13 | 14 | 15 |
|---|---|---|---|---|
| 39.302, −123.781 | 85 ft | +79 | +72 | +23 |
| 36.02, −121.55 | 306 ft | −6 | −3 | −1 |
| 36.8, −118.83 | 5,756 ft | +76 | +73 | +66 |
| 37.735, −119.64 | 6,772 ft | +46 | +28 | +32 |
| 37.86, −119.45 | 9,081 ft | +14 | +15 | +14 |
| 34.27, −117.63 | 6,886 ft | +20 | +23 | +18 |
| 34.33, −118.02 | 5,185 ft | +9 | +7 | +6 |
| 40.93, −123.55 | 2,813 ft | −18 | −15 | −12 |
| 41.3, −123.35 | 2,010 ft | +48 | +41 | +38 |
| 35.5, −118.68 | 3,209 ft | +31 | +25 | +25 |
| 38.68, −120.12 | 7,088 ft | +5 | +5 | +5 |
| 36.44, −117.08 | 3,986 ft | −23 | −26 | −24 |
| 36.86, −118.44 | 11,284 ft | −76 | −45 | −27 |
| 39.36, −120.9 | 3,352 ft | −52 | −53 | −53 |
| 34.51, −119.27 | 2,517 ft | +17 | +26 | +24 |
| 33.78, −116.66 | 7,991 ft | −2 | +2 | +4 |

- **Zoom 15**, whose worst miss there was the smallest: 66 ft, against 73 at 14 and 79 at 13. The middle miss was about the same (24, 26 and 23 ft). At the worst places the ground rises 20 ft or more within 11 m, so a step to the side changes the answer.
- Shown to 10 ft, wherever it comes from. Kept to 1 ft.
- **The numbers survive the browser:** Chrome and WebKit read the same heights as a separate decoder at the first 20 places (at zoom 14). Half a picture is an error in Chrome and empty pixels in WebKit; both go to USGS.
- Some browsers change colours slightly when a page reads a canvas, against tracking. One step of red is 256 m, so if the 9 pixels around the point differ by over 200 m, USGS is asked instead.
- Below −300 ft counts as no data. Over the sea the tiles say about 0.
- Credit, from `github.com/tilezen/joerd`, `docs/attribution.md`: it asks for the sources to be named in a place reasonable to the medium. The map names them with a link to that page, and the README has the full wording.

**The next 48 hours as a line (1.6.0).** When the Weather Service gives tonight and tomorrow, the line is its hourly temperatures (`forecastHourly` in the answer from `/points`), kept with the saved forecast. The numbers on the lows and highs are those of its 12-hour periods, so that they agree with the figures above; the hourly values can differ from them by a degree or two. Otherwise the line is HRRR's 3-hour steps, each at its middle and half way between its low and high, except that the step with a night's low or a day's high goes all the way. A low or high at the very start or end is not marked. Rain bars: the chance of rain or snow, from 15% up, or HRRR's amounts.

**The dark map (1.6.0).** The topo tiles are turned inside out with MapLibre's raster settings; land, roads and names have a second set of colours (`DARK` in `src/style.ts`). USGS's red comes out a dull pink that way, so highways are drawn from `roads.pmtiles`, where OpenStreetMap calls them motorway, trunk or primary, or secondary with a number. Contrast of that red (`#ff675c`) with the middle colour of each kind of land, measured in screenshots: open BLM land 3.1 (zoom 9), 4.1 (zoom 12) and 3.8 (zoom 14), forest 3.3, check first 3.7, park 3.9, military 4.0, bare ground 6.2 to 6.7. On sunlit slopes the land is lighter than its middle, and there the line's dark edge sets it off. `roads.pmtiles` starts at zoom 5, and a phone's first view of the state is farther out. `highways.pmtiles` (195 KB) has the highways for zoom 4 to 8 (motorways and trunk roads, and from zoom 7 primary roads), and `roads.pmtiles` takes over at zoom 9. It was made once (1.6.2) from the zoom 11 tiles of the December 12 file: OpenStreetMap's short pieces joined into long lines, simplified, and a second line within half a pixel of the first, such as the other side of a divided highway, left out. A zoom 5 tile has 3,200 points instead of 38,400; no point of the real highways is more than 0.9 pixels from a drawn line. It is not part of the refresh or the snapshots: publishing puts the snapshot's `roads.pmtiles` in place, which would undo a change to that file.

**What painting costs (1.6.2).** Measured per layer with a software renderer at an iPhone's size. The dark map at zoom 7 took 680 ms a frame, of which the highways 285; now 265, of which 26. From zoom 10 the cost is the full-screen pictures (topo, its saved copy below it, USGS roads), about a fifth each, and follows the number of pixels: 225 ms at three to the point, 108 at two. Only the proportions mean anything for a phone. The blur behind the buttons could not be measured there; it went because at 92% opacity it did not show.

**Other public land.** `BLM_Natl_SMA_Cached_without_PriUnk`; the one `with_PriUnk` paints private and unknown land white. `export` with `dynamicLayers` draws only layers 24, 25, 27, 28 and 29 (Fish and Wildlife, Reclamation, other federal, state, local) and in our colour, in 0.2 to 0.45 seconds. BLM's own colour for Fish and Wildlife, `#7fcca7`, looks like open BLM land.

**Waiting for the forecast.** A Weather Service forecast saved in the last 12 hours shows at once, and a newer one replaces it. Otherwise the panel waits up to 4 seconds, then shows HRRR or, until that file is there, the month's typical temperatures with "The forecast is still loading". The two questions to the Weather Service share one limit of 15 seconds.

## The forecast (2026-12-22)

HRRR, 3 km, hourly to 48 hours at the 00, 06, 12 and 18 UTC runs. `pipeline/forecast.py` takes 11 fields for each hour (about 510 MB a run, 1.5 to 2.5 minutes), keeps the 54,770 grid cells inside California plus 10 miles (`pipeline/forecast/california.json`), and packs them for `src/hrrr.ts`.

Renew the pinned packages: `uv pip compile --generate-hashes --python-version 3.13 --python-platform x86_64-manylinux_2_28 --only-binary :all: --no-header pipeline/forecast/requirements.in -o pipeline/forecast/requirements.txt`

**The file.** gzip. First line: a JSON header (format, run, grid, rows of cells, fields). Then one or two bytes for each cell and field, each stored as the difference from the cell before. 16 steps of 3 hours, and every whole night (6 PM to 6 AM, Pacific) and day (6 AM to 6 PM). A night already begun is kept while 6 hours of it are left. `high` is stored as the distance above `low`, and `gust` above `wind`. 2.4 MB, 13.6 MB unpacked. A week of storms and smoke was estimated at 2.9 MB. A reader refuses a format number it does not know.

**When a warning line shows** (`WARN` in `src/weather.ts`):

| Warning | From | Why |
|---|---|---|
| Gusts | 35 mph | The low end of the wind advisory the NWS office in Hanford has used for the San Joaquin Valley. Offices set their own; San Diego has used 45 |
| Below freezing | under 32°F, night only | Water freezes |
| Snow | 0.1 in | The smallest amount that is usually measured |
| Thunderstorms, icy rain | any, with at least 0.01 in of rain | |
| Heavy rain | over 0.30 in within an hour | NOAA JetStream's definition |
| Thick smoke, very thick smoke | 55.5 and 125.5 µg/m³ | Where EPA's 2024 PM2.5 scale starts "Unhealthy" and "Very Unhealthy". Those are 24-hour averages and ours is the highest hour, so the app gives the amount and never calls it an AQI |

**Point check.** At 10 places (coast, valley, desert, passes, a lake) and 5 of the 16 steps, the app gave the same numbers as Herbie reads from the original files after rounding: 300 of 300. Low, high, wind, its direction, gust and rain.

**Reality check.** The 12 UTC run of December 14 to 20, 2026, against 20 airport weather stations (Iowa Environmental Mesonet), 10 in the mountains and 10 lower down. "Usual" is the middle error; "lean" is the average, + for too warm or too strong.

| | Low, usual | Low, lean | High, usual | High, lean | Strongest wind, usual | Wind, lean |
|---|---|---|---|---|---|---|
| Mountains | 9.0°F | +6.6 | 2.7°F | −2.6 | 2.7 mph | −0.7 |
| Lowlands | 3.1°F | +1.4 | 1.8°F | −0.3 | 1.9 mph | −1.1 |

The mountain lows are wrong in valleys, where cold air settles on clear, calm nights. Stations on ridges (Sandberg, Blue Canyon) were within 3°F.

**Which source gives tonight and tomorrow.** The same week, stations and hours for three sources: HRRR, NOAA's National Blend of Models (NBM, core, hourly 2 m temperature, nearest of its 2.5 km cells), and the Weather Service's own grids as last issued before each run, at 11:46 UTC (NOAA's archive, `noaa-ndfd-pds`; they were not found at Iowa State, which limited the requests). There are 70 mountain nights and 68 lowland ones. A plus means too warm.

| | HRRR | NBM | Weather Service |
|---|---|---|---|
| Mountain lows, usual error | 9.0°F | 7.9°F | **6.0°F** |
| Mountain lows, lean | +6.6 | +6.0 | **+1.7** |
| Lowland lows, usual error | 3.1°F | 3.1°F | **2.0°F** |
| Lowland lows, lean | +1.4 | +2.8 | **+0.1** |
| Mountain highs, usual error (lean) | 2.7°F (−2.6) | 2.6°F (−2.1) | **2.0°F** (−0.2) |
| Lowland highs, usual error (lean) | 1.8°F (−0.3) | 1.7°F (−0.8) | **1.1°F** (−0.4) |
| Freezing nights it missed, of 52 | 21 | 22 | **3** |
| Freezing nights it called wrongly, of 86 | 0 | 2 | 8 |

| Average miss of the low | HRRR | NBM | Weather Service |
|---|---|---|---|
| Big Bear | +13.6°F | +9.6°F | +5.0°F |
| Mammoth | +10.7°F | +12.0°F | +7.0°F |
| Bishop | +10.0°F | +10.9°F | +5.0°F |
| Truckee | +9.3°F | +7.8°F | +5.0°F |
| South Lake Tahoe | +9.3°F | +6.8°F | +3.3°F |
| Nights 10°F or more too warm, of these 35 | 77% | 63% | 26% |

- NBM was to replace HRRR's temperatures if its mountain lows were at least 3°F closer. They are 1.1°F closer. Its separate overnight minimum (`TMIN`, 4 PM to 4 AM) is 2.0°F closer: 7.0°F, +3.0. So NBM is not used.
- The Weather Service's low is for 7 PM to 8 AM, and ours for 6 PM to 6 AM. Scored over its own hours, its mountain lows are still 6.0°F out.
- So the Weather Service gives tonight and tomorrow whole while its answer is at most 12 hours old. Otherwise HRRR does. "Next 48 hours" is always HRRR, with its age and notes above it. HRRR's gusts and smoke still give warnings beside the Weather Service, which has neither in its day and night summary.
- The panel says "Mountain valleys are often 10°F or more colder at night than this" of HRRR and "can be" of the Weather Service, from 4,000 ft. Away from the five valleys, at 4,000 ft or more, it happened on 1 night of 21 with HRRR and on none with the Weather Service. The app does not know which places are such valleys.
- Nothing is corrected. It was one calm December week, so a stormy or summer week can differ.

**If NBM is tried again:** it stores every other row from east to west (`alternativeRowScanning`), as the Weather Service's grids do. eccodes gives the numbers in that order but the coordinates in the usual one, so half the cells get another place's weather, and the result still looks plausible. HRRR doesn't do this; the pipeline refuses a run whose grid does. NBM's files hold no ground height. NOAA's analysis on the same grid has one (`noaa-urma-pds`, `HGT:surface`).

## Readable names (2026-12-22)

`pipeline/names.ts` makes the agencies' names readable, for display only: `process.ts` calls it after every rule has been matched by the stored name, and `compare.ts` compares both sides as shown. 285 features changed name and nothing else about them did.

## Recheck

Rules with an end date, soonest first, as read from each order on 2026-12-21. On 2026-12-22 the Forest Service's pages refused every automated request, so nothing could be read again. The dates are the `expires` fields in `rules/`. Past its date a rule stays on the map, as strict as before, and the app says the order has ended. `npm run data:process` prints a warning, and the monthly refresh opens an issue 45 days ahead (`scripts/watch-rules.ts`). Bold: ended, or ending within 45 days of 2026-12-21.

| Ends | Rule |
|---|---|
| **2023-03-17** | **Modoc National Forest** |
| **2026-12-31** | **Groveland Ranger District** |
| 2027-03-06 | Lower Kern River |
| 2027-04-07 | San Carpoforo Beach |
| 2027-04-30 | Plumas National Forest |
| 2027-06-05 | Kern River Ranger District |
| 2027-06-30 | Sequoia National Forest |
| 2027-07-03 | Inyo National Forest |
| 2027-07-29 | Mount Shasta Plantation |
| 2027-08-15 | Six Rivers National Forest |
| 2027-09-05 | Nacimiento-Fergusson Road |
| 2027-09-30 | McCloud River Loop |
| 2027-09-30 | Shasta-Trinity National Forest |
| 2027-10-08 | Mendocino National Forest |
| 2027-11-30 | Kings River Scenic Byway |
| 2027-12-01 | Lake Tahoe Basin Management Unit |
| 2027-12-18 | Sierra National Forest |
| 2028-03-24 | Los Padres National Forest |
| 2028-04-05 | Tahoe National Forest |
| 2028-05-02 | Highway 20 |
| 2028-06-26 | Almanor Ranger District |
| 2028-06-26 | Lassen National Forest |
| 2028-06-30 | Sierraville Ranger District |
| 2028-06-30 | Truckee Ranger District |
| 2028-06-30 | Truckee South |
| 2028-07-16 | Cleveland National Forest |
| 2028-08-20 | Klamath National Forest |
| 2028-08-31 | San Bernardino National Forest |
| 2028-10-16 | Eldorado National Forest |
| 2028-12-15 | Angeles National Forest |
| 2029-03-23 | Carson Ranger District |
| 2029-04-08 | Humboldt-Toiyabe National Forest |
| 2029-07-30 | Stanislaus National Forest |
| 2031-03-05 | Twin Lakes, Bridgeport |

Modoc's order ended in 2023 by its own text; its page is still up and lists no newer one, so ask the forest. Two news sites reported in May 2025 a newer order, 09-24-01 (April 29, 2025 to April 29, 2027), with the same limits as the rule on the map; the order itself has not been read, so the date stays. Cherry Lake (Groveland district, order STF-16-2025-01) ends 2026-12-31, and a search on 2026-12-22 found no replacement. The Hume Lake and Western Divide rules come from brochures (2022 and 2025), not orders, and have no end date.

No end date, so look at each refresh: the West Mojave route closure.
