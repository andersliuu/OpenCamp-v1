# BLM Camp Map (California) Implementation Plan

> **For Claude Code:** Build this task by task, in order. Steps use checkbox (`- [ ]`) syntax for tracking. If the superpowers plugin is installed, use `superpowers:executing-plans`. Anything marked **VERIFY** is a fact the plan author could not confirm from the planning session; check it against the live service before relying on it, and record what you found in `docs/data-notes.md`.

**Goal:** A personal map viewer, run locally on a Mac, that shows where dispersed camping is generally allowed on BLM land in California, and lets the user search for any place and see where it sits relative to that land.

**Architecture:** A static web app with no backend. A one-time data pipeline downloads BLM polygons from official ArcGIS services, clips and simplifies them, and writes one compact polygon index (8 MB GeoJSON). The browser app (MapLibre GL JS) draws that file directly over an online base map, and does all search and "am I on BLM land?" maths client-side, so the BLM layers and search keep working with no network.

**Tech stack:** Node 22.18+, TypeScript, Vite, MapLibre GL JS, `@turf/turf`, `minisearch`, Vitest. Command-line tool: `mapshaper` (npm). Use the latest stable versions at build time and pin them in `package.json`.

**Project folder:** `~/Documents/blm-camp-map` (already created, with this plan in it as `PLAN.md`; `git init` locally, no remote needed).

---

## Changes agreed with the user (these override anything below that still says otherwise)

- **2026-12-10, no vector tiles.** Dropped `blm.pmtiles`, tippecanoe and `pmtiles`. MapLibre draws `public/data/index.json` directly: measured 0.36 s to draw the whole state, versus 0.32 to 0.51 s with tiles. `index.json` is `{ blm, restrictions, offices, recsites, open, zones }`, 14.8 MB. `open` is BLM land minus every walk-in, amber and red area, used for drawing green and finding the nearest open land. `zones` is the walk-in, amber and red land as one shape each, for drawing.
- **2026-12-10, no `flatbush` and no worker.** `LandIndex` scans bounding boxes on the main thread. Measured on the real data: a click takes about 2 ms (worst 9 ms). `minisearch` stays, for typo tolerance offline.
- **2026-12-10, West Mojave closure applied.** Boundary: US Fish & Wildlife desert tortoise critical habitat, clipped to the West Mojave planning area (details in `docs/data-notes.md`).
- **2026-12-10, Task 4 additions.** Check every national monument plus the 10 largest ACECs and 10 largest SRMAs. Mark the Long-Term Visitor Areas, including Imperial Dam as a special case, so they do not show plain green, with season, fee and link.
- **2026-12-10, campgrounds that exist only as points** keep their symbol, and the info panel mentions the campground when the click is within about 200 m of one (Tasks 5, 7 and 8).
- **2026-12-10, roads on top.** USGS road lines and the BLM routes open to the public (`BLM_Natl_GTLF_Public_Display`, closed routes filtered out) are drawn above the land colours, online only.
- **2026-12-10, review fixes.** The pipeline stops if a red or amber area goes missing, if an override has an unknown status, or if a California field office is not in `pipeline/offices.ts`.

## Spec

### Who and where
- One user, on trips. Primary device: MacBook, in a browser, served from `localhost`.
- Bonus, not required for v1: usable offline on a phone (Phase 3, outlined at the end, not broken into tasks).

### Requirement 1: show where dispersed camping is allowed
There is **no official dataset of "dispersed camping allowed"**. BLM's rule is that most BLM land is open unless posted closed or specially restricted. So the map derives a status from several official layers:

| Status | Meaning | Derived from | Colour |
|---|---|---|---|
| `open` | Generally open. A dotted outline means special rules may apply (ACEC, SRMA, national monument/NLCS): still `open`, listed on click | SMA "BLM only" polygons minus everything below | solid green; thin dotted outline round ACECs, SRMAs and NLCS units |
| `walk-in` | Camping generally allowed, but no motor vehicles | BLM Wilderness and Wilderness Study Areas | green with blue hatch |
| `check` | Allowed in places but with special rules, permits or designated sites | Off-road (OHV) areas in the BLM CA Recreation Sites polygons, the West Mojave court-ordered route closure (below), and any area listed in `rules/overrides.json` | amber |
| `no` | Not dispersed camping: developed campgrounds and recreation sites, fee Long-Term Visitor Areas, areas listed as closed in `rules/overrides.json` | Campground polygons in BLM CA Recreation Sites, overrides | red |
| (none) | Not BLM land | everything else | unshaded |

**Changed 2026-12-10 (user decision):** only campground polygons are `no`. The recreation-sites layer also holds SRMA, ERMA and off-road polygons covering millions of acres, so treating every polygon as `no` was wrong. The goal is finding places to pull off a road and camp: **any layer that would paint large areas red or amber where dispersed camping is actually allowed must be raised with the user before it is applied.**

**Changed 2026-12-10 (user decision):** ACECs, SRMAs and NLCS units would have turned 57% of BLM land amber although BLM allows roadside camping in many of them, so they stay `open` with a dotted outline and a note that special rules may apply. Task 4 turns individual ones amber or red when a BLM page says so. Legend text for green: "generally open; dotted outline means special rules may apply, click to see".

**West Mojave route closure (user decision 2026-12-10):** mark `check` (amber), kind `closure`, with the note: "BLM routes here are closed to recreational driving by court order (since March 24, 2026). County roads and highways remain open. Check the BLM page before driving in." plus the link to BLM's page, the date checked, and, if so, a statement that the boundary is approximate. Prefer BLM's own closure map or data over a general habitat boundary. **Show the user the BLM page URL and the boundary source before applying it.** Also goes in the rules panel with the same link and date. `docs/data-notes.md` must say it comes from a court order and needs re-checking at every data refresh.

When layers overlap, the most restrictive wins: `no` > `check` > `walk-in` > `open`.

The app must say plainly, in the legend and in every status readout, that this is a planning aid: boundaries are approximate, local closures and fire restrictions are not shown, and the field office has the final word. Every readout names the BLM field office and links to its page.

**Changed 2026-12-12 (user decision):** plain green (open), green with violet dots (walk-in), yellow with diagonal lines (check), red crosshatch (no). An all-yellow version, as on BLM's own maps, was tried and dropped the same day. This replaces the Colour column above. Military land is a separate grey, hatched layer, closed to the public. The disclaimer is shown once, in the info panel.

### Requirement 2: search and relate to BLM land
- One search box that accepts: a place name (town, peak, lake, road, campground), or coordinates (`36.6066, -118.1090` or `36°36'23.8"N 118°06'32.4"W`).
- Selecting a result drops a pin, flies to it, and opens a panel that says either:
  - "On BLM land. Status: *open*. Field office: *X*. Restrictions here: *none / list*." or
  - "Not on BLM land. Nearest BLM land: *3.2 mi NE*", with a line drawn from the pin to that nearest point and a "Show both" button that fits the view to both. It also reports the nearest `open` land if the nearest BLM land is not `open`.
- Clicking anywhere on the map gives the same readout for that point.
- Place-name search works offline from a bundled California gazetteer (USGS GNIS). When online, it also queries Nominatim so street addresses and businesses resolve.

### General rules panel (static text, with sources)
- Up to 14 days within any 28 consecutive days on California public lands unless posted otherwise (BLM California recreation page).
- After 14 days, move at least 25 miles; camp at least 200 feet from water; use existing sites (BLM Camping Guidelines).
- Known exceptions to seed `rules/overrides.json` (all from BLM California pages; **VERIFY** current wording and add the source URL to each entry):
  - Bishop Field Office: dispersed camping limited to 14 days per year.
  - Clear Creek Recreation Area and King Range Wilderness: permit required.
  - Long-Term Visitor Areas (Palm Springs-South Coast and El Centro offices): fee permits in season (Sept 15 to Apr 15); standard 14-day rule off season.
- Do **not** invent further exceptions. Task 4 adds more only from BLM pages, each with a URL.

### Non-goals for v1
User accounts, route planning, fire-restriction feeds, road/route designations, other states, cell coverage.

---

## Data sources

BLM is moving national services from `https://gis.blm.gov/arcgis/rest/services/` to `https://gis.blm.gov/natl/rest/services/`. The old URLs stay up only until **February 1, 2027**. Use the new ones. State (`caarcgis`) URLs are not changing.

| Key | Service | Notes |
|---|---|---|
| `blm` | `https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_BLM_Only/MapServer/2` | Polygon layer "Bureau of Land Management (BLM)". Supports Query, GeoJSON output, max 2000 records per request. Display field `ADMIN_UNIT_NAME`. |
| `sma_all` | `https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer` | Cached raster tiles of all agencies. Used only as an optional online overlay ("other public land"), never downloaded. |
| `admin` | `https://gis.blm.gov/natl/rest/services/admin_boundaries/BLM_Natl_AdminUnit/MapServer` | Field office boundaries. **VERIFY** which layer id is field offices. |
| `wild` | `https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_NLCS_WLD_WSA/MapServer` | Wilderness and WSA polygons. **VERIFY** layer ids. |
| `acec` | `https://gis.blm.gov/caarcgis/rest/services/Planning/BLM_CA_ACEC/FeatureServer/0` | Name field `ACEC_NAME`. |
| `recs` | `https://gis.blm.gov/caarcgis/rest/services/Recreation/BLM_CA_RECS/FeatureServer` | Recreation site points and polygons (layer 1 = polygons, name field `FET_NAME`). **VERIFY** the points layer id and which attribute marks campgrounds and LTVAs. |
| `rma` | `https://gis.blm.gov/caarcgis/rest/services/Recreation/BLM_CA_RMA/FeatureServer/0` | Recreation Management Areas, name field `RMA_Name`. **VERIFY** the field that separates Special (SRMA) from Extensive (ERMA); only SRMAs count as `check`. |
| `nlcs` | **VERIFY**: find the BLM national monuments / national conservation areas layer under `https://gis.blm.gov/natl/rest/services/` and add it. | Counts as `check`. |
| `gnis` | USGS GNIS "Domestic Names" state file for California, from the USGS National Map downloads. **VERIFY** current download URL and column names. | Offline gazetteer. |
| Base maps (online) | USGS Topo: `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}`; USGS Imagery: same path with `USGSImageryOnly`. | Public domain, no key. Both respond (2026-12-10). `USGSImageryTopo` no longer exists; user chose `USGSImageryOnly`. |
| Geocoder (online) | `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&viewbox=-124.48,42.01,-114.13,32.53&bounded=1&q=` | Query only on Enter, never per keystroke; max one request per second; show the OSM attribution. |

Coverage (user decision): all BLM land physically inside the California border, whichever office runs it. Download by bounding box, then clip to the state polygon from Census TIGERweb (source key `state`). Land run by an out-of-state office still names that office and links to its page.

California bounding box used for all downloads: west `-124.48`, south `32.53`, east `-114.13`, north `42.01`.

---

## File structure

```
blm-camp-map/
  package.json, vite.config.ts, tsconfig.json, README.md
  docs/data-notes.md            what each service returned: layer ids, fields, counts, download date
  rules/overrides.json          hand-curated exceptions, each with a source URL
  pipeline/
    sources.ts                  the table above as typed config
    esri.ts                     paged ArcGIS query -> GeoJSON
    download.ts                 CLI: fetch every source to data/raw/
    process.ts                  CLI: clip, classify, simplify, write index + tiles
    gnis.ts                     CLI: GNIS file -> public/data/gazetteer.json
  data/raw/                     downloaded GeoJSON (gitignored)
  public/data/
    index.json                  simplified polygons and recreation sites, for drawing and point queries
    gazetteer.json              place names
    manifest.json               { builtAt, sources: [{key, url, featureCount}] }
  src/
    main.ts                     wires everything
    map.ts                      MapLibre setup, layers, base map switch
    style.ts                    colours and layer styles for each status
    geo/coords.ts               parse coordinate strings
    geo/landIndex.ts            point status + nearest BLM land
    search/gazetteer.ts         offline place search
    search/nominatim.ts         online place search
    search/search.ts            merges the three search paths
    ui/searchBox.ts, ui/infoPanel.ts, ui/legend.ts, ui/rulesPanel.ts
  tests/                        one test file per geo/, search/ and pipeline/esri module
```

Shared types (`src/types.ts`), used by every task:

```ts
type Status = 'open' | 'walk-in' | 'check' | 'no';
type LngLat = [number, number];
interface Restriction { kind: 'wilderness'|'wsa'|'acec'|'srma'|'nlcs'|'recsite'|'closure'|'override'; name: string; status: Status; note?: string; sourceUrl?: string }
interface PointReport {
  campground: string | null;        // recreation site campground within 200 m of the point
  onBlm: boolean;
  status: Status | null;            // null when not on BLM land
  fieldOffice: { name: string; url: string } | null;
  restrictions: Restriction[];
  nearestBlm:  { point: LngLat; miles: number; bearing: string } | null;  // null when onBlm
  nearestOpen: { point: LngLat; miles: number; bearing: string } | null;  // null when status === 'open'
}
interface SearchResult { label: string; detail: string; lngLat: LngLat; source: 'coords'|'gazetteer'|'nominatim' }
```

---

## Global constraints

- No backend, no API keys, no accounts. Everything under `public/data/` is a static file.
- With the network off, the BLM layers, click readouts, coordinate search and gazetteer search must all still work. Only the base map and Nominatim may fail, and they must fail visibly but quietly (a small "offline" note, no broken UI).
- Text that came from a service or file is inserted with `textContent`, never as HTML.
- Distances in miles, one decimal place under 10 miles, whole numbers above. Bearings as 8-point compass (N, NE, E...).
- The legend always shows the data build date from `manifest.json`.
- Layout works from 380 px wide (phone) to desktop; the info panel is a bottom sheet under 700 px and a right-hand side panel above.

## Review focus

1. **Silent partial downloads.** An ArcGIS query that hits the record limit returns `exceededTransferLimit: true`. A pipeline that ignores it ships a map with holes that look like "no BLM land here". Test in Task 2; `process.ts` also fails if any source's count differs from the service's `returnCountOnly` count.
2. **Service moved or down.** Any non-200 response, or JSON with an `error` key (ArcGIS returns errors with HTTP 200), must stop the pipeline with the URL in the message, and must never overwrite existing good files in `public/data/`. Test in Task 2.
3. **Checkerboard and boundary points.** Much California BLM land is one-mile squares alternating with private land. Simplification must not merge or shift squares: cap simplification so no vertex moves more than 30 m, and test a point 100 m inside and 100 m outside a known square. Test in Task 5.
4. **Search input that is nearly coordinates.** `36.6, -118.1`, `36.6 -118.1`, `-118.1, 36.6` (lon first), DMS, and out-of-California coordinates. Swapped order is auto-corrected only when unambiguous; outside California gives a clear message, not a pin in the ocean. Test in Task 6.
5. **Overlapping restrictions.** A point inside both a wilderness and an ACEC, or a campground inside an SRMA, must report the most restrictive status and list every restriction. Test in Task 5.

---

## Phase 1: data pipeline

### Task 1: Project scaffold and source inspection

**Files:** create `package.json`, `vite.config.ts`, `tsconfig.json`, `.gitignore`, `README.md`, `src/types.ts`, `pipeline/sources.ts`, `docs/data-notes.md`.

- [ ] Check tools: `node -v` (20+), `tippecanoe --version`, `pmtiles version`, `npx mapshaper -v`. Install missing ones with `brew install tippecanoe pmtiles` and `npm i -D mapshaper`.
- [ ] Scaffold a Vite + TypeScript project with Vitest; add scripts `dev`, `build`, `preview`, `test`, `data:download`, `data:process`, `data:gnis`, `data:all`.
- [ ] For every service in the Data sources table, fetch `<url>?f=pjson` and resolve each **VERIFY** item: layer ids, field names, the attribute that filters to California (a state field, else the bounding box), and the feature count inside the California bounding box. Write the findings to `docs/data-notes.md`.
- [ ] Write `pipeline/sources.ts` exporting `SOURCES: Source[]` where `interface Source { key: string; url: string; where: string; outFields: string[]; nameField: string }`, using only fields confirmed in the previous step.
- [ ] Write `src/types.ts` exactly as in "Shared types".
- [ ] Commit.

### Task 2: Paged ArcGIS downloader

**Files:** create `pipeline/esri.ts`, `pipeline/download.ts`, `tests/esri.test.ts`.

**Produces:** `fetchAllFeatures(src: Source, bbox: [number,number,number,number], fetchFn?: typeof fetch): Promise<GeoJSON.FeatureCollection>` and `fetchCount(src, bbox, fetchFn?): Promise<number>`.

- [ ] Write failing tests with a mocked `fetchFn`:
  - three pages (2000, 2000, 137 features; first two flagged `exceededTransferLimit`) return 4137 features, and requests use `resultOffset` 0, 2000, 4000 with `f=geojson`, `outSR=4326`, `orderByFields` on the object id;
  - a body of `{ "error": { "code": 500 } }` with HTTP 200 rejects with a message containing the URL;
  - HTTP 503 is retried twice with backoff, then rejects;
  - when the fetched total differs from `fetchCount`, it rejects with both numbers in the message.
- [ ] Run tests; confirm they fail.
- [ ] Implement `esri.ts`. If a layer lacks pagination support, fall back to fetching object ids (`returnIdsOnly`) and requesting them in batches of 500.
- [ ] Implement `download.ts`: for each source, write to `data/raw/<key>.geojson.tmp`, then rename on success, and append `{key, url, featureCount, downloadedAt}` to `data/raw/manifest.json`. An existing good file is never replaced by a failed run.
- [ ] Run tests (pass), then `npm run data:download` for real. Record counts and file sizes in `docs/data-notes.md`.
- [ ] Commit.

### Task 3: Process, classify and tile

**Files:** create `pipeline/process.ts`, `tests/process.test.ts`.

**Consumes:** `data/raw/*.geojson`, `rules/overrides.json` (Task 4 fills it; treat a missing file as empty).

**Produces:** `public/data/index.json`, `public/data/manifest.json`.

- [ ] Write a failing test for the pure function `restrictionFor(key: string, props: Record<string, unknown>): Restriction | null`: wilderness -> `walk-in`; WSA -> `walk-in`; ACEC -> `open` with a "special rules may apply" note; RMA with SRMA type -> same, ERMA -> `null`; recreation site polygon by `FET_SUBTYPE`: `Campground` -> `no`, `OHV Designated Area` -> `check` with a note saying camping is usually allowed but the area may need a permit or fee (the field office link comes from `fieldOffice` in the readout), `SRMA`/`ERMA` -> `null` (the `rma` source covers them); NLCS unit -> `open` with the same note.
- [ ] Implement `restrictionFor`, then the pipeline steps using mapshaper:
  1. `blm`: keep name and admin unit fields; dissolve nothing (keep parcels separate).
  2. Each restriction source: map features through `restrictionFor`, then **clip to the `blm` polygons** so nothing is drawn or reported outside BLM land.
  3. Apply `rules/overrides.json`: entries match by `{source key, name}` or by field office, and can set `status`, `note`, `sourceUrl`.
  4. `offices`: field office polygons clipped to the California bounding box, with `name` and `url`.
  5. `recsites`: recreation site points with `name`, `type`.
- [ ] Write `index.json`: `{ blm, restrictions, offices }` as GeoJSON simplified with mapshaper at a tolerance that moves no vertex more than 30 m, coordinates rounded to 5 decimals. Target under 40 MB; if larger, report the size and stop for a decision rather than simplifying further.
- [ ] ~~Build tiles with tippecanoe~~ (dropped 2026-12-10).
- [ ] Write `manifest.json` with `builtAt` and per-source counts.
- [ ] File sizes go in `docs/data-notes.md`.
- [ ] Commit (tiles and index are gitignored if over 50 MB; README says how to rebuild).

### Task 4: Rules and overrides

**Files:** create `rules/overrides.json`, `rules/README.md`.

- [ ] Schema: `[{ match: { source?: string; name?: string; fieldOffice?: string }, status?: Status, note: string, sourceUrl: string, checkedOn: string }]`.
- [ ] Seed with the three exceptions listed in the Spec, each confirmed against its BLM page today, with URL and date.
- [ ] Visit the BLM page for each California field office (list from the `offices` layer). Add an entry only where the page states a dispersed-camping rule that differs from the 14/28-day default (stay limits, permit areas, designated-site-only areas, seasonal closures). Quote nothing longer than a short phrase; paraphrase and link.
- [ ] Also check the BLM page for **every national monument/NLCS unit and the 10 largest ACECs and 10 largest SRMAs by acreage** (user request). Turn an area amber or red wherever its page limits camping to designated sites, requires a permit, or closes it. Where a page gives a distance-from-route rule (e.g. 50 to 100 ft in Imperial County ACECs versus 300 ft elsewhere), put that distance in the area's note. Give the user the list of what was checked and what could not be confirmed.
- [ ] List in `rules/README.md` any office whose page was unclear, so the user can phone them.
- [ ] Re-run `npm run data:process`. Commit.

---

## Phase 2: the app

### Task 5: Land index (point status and nearest land)

**Files:** create `src/geo/landIndex.ts`, `tests/landIndex.test.ts`, `tests/fixtures/mini-index.json`.

**Produces:** `class LandIndex { constructor(data: IndexFile); report(p: LngLat): PointReport }`. `main.ts` fetches `index.json` once and gives it to both the map and `LandIndex`.

- [ ] Build `mini-index.json` by hand: a 1-mile BLM square, a second BLM square 5 miles east, a wilderness covering half the first square, an ACEC overlapping part of the wilderness, a recreation site inside the second square, and one field office polygon covering all.
- [ ] Write failing tests:
  - 100 m inside the first square, outside the wilderness: `onBlm true`, `status 'open'`, `nearestBlm null`, `nearestOpen null`;
  - 100 m outside its edge: `onBlm false`, `status null`, `nearestBlm.miles` about 0.06, bearing toward the square;
  - inside wilderness and ACEC: `status 'check'`, two restrictions listed;
  - inside the recreation site: `status 'no'`, and `nearestOpen` points to open land in the same square;
  - a point 500 miles away: `nearestBlm` still returned;
  - field office name and URL present whenever `onBlm`.
- [ ] Failing test: a campground point within 200 m is named in `campground`, one farther away is not.
- [ ] Implement: a bounding-box scan; point-in-polygon with turf; nearest land by expanding search radius and measuring distance to polygon edges; status by the precedence rule.
- [ ] Add 4 to 6 real-world fixtures in `tests/realdata.test.ts` (skipped when `public/data/index.json` is absent). Candidates: Trona Pinnacles area (expected on BLM), Alabama Hills (expected on BLM, status `check` or `no`), Yosemite Valley (not BLM), downtown Los Angeles (not BLM). **VERIFY** each by calling the `blm` service's `identify`/query at that point first; keep only the ones the service confirms.
- [ ] Run tests (pass). Commit.

### Task 6: Search

**Files:** create `src/geo/coords.ts`, `src/search/gazetteer.ts`, `src/search/nominatim.ts`, `src/search/search.ts`, `pipeline/gnis.ts`, tests for each.

**Produces:** `parseCoords(input: string): { lngLat: LngLat } | { error: string } | null` (null = not coordinates); `search(query: string, opts: { online: boolean }): Promise<SearchResult[]>`.

- [ ] Failing tests for `parseCoords`: `36.6066, -118.1090`; `36.6066 -118.1090`; `-118.1090, 36.6066` (auto-swapped); `36°36'23.8"N 118°06'32.4"W`; `N36 36.397 W118 06.540`; `40.7, -74.0` returns `{ error }` mentioning California; `Lone Pine` returns `null`; `395` returns `null`.
- [ ] Implement `parseCoords`.
- [ ] `pipeline/gnis.ts`: download the California GNIS file, keep name, feature class, county, lat, lon; drop classes with no trip value (**decide from the class list and note the choice in `docs/data-notes.md`**); write `gazetteer.json` as compact arrays. Target under 8 MB.
- [ ] Failing tests for the gazetteer using a 20-row fixture: exact match ranks first; prefix match (`lone p`) finds Lone Pine; one-letter typo still matches; populated places outrank same-named minor features; result `detail` reads like `Populated Place, Inyo County`.
- [ ] Implement with `minisearch` (prefix + fuzzy), loaded lazily on first search.
- [ ] Failing tests for `nominatim.ts` with mocked fetch: builds the URL from the Data sources table; maps results to `SearchResult`; a network error returns `[]`; two calls within one second are spaced out.
- [ ] Implement `search()`: coordinates first (if parsed, that is the only result or the only error); otherwise gazetteer results immediately, plus Nominatim results when `online`, de-duplicated when within 200 m with similar names.
- [ ] Run tests (pass). Commit.

### Task 7: Map and layers

**Files:** create `src/map.ts`, `src/style.ts`, `src/ui/legend.ts`, `index.html`, `src/main.ts`.

**Produces:** `createMap(el: HTMLElement): maplibregl.Map`; `setPin(lngLat)`, `setNearestLine(from, to | null)`, `fitTo(points: LngLat[])`.

- [ ] Add each part of `index.json` as a GeoJSON source.
- [ ] Layers, bottom to top: base map raster; optional `sma_all` raster overlay at 50% opacity (off by default, labelled "Other public land (online)"); `blm` fill green; `restrictions` fill by `status` (amber, red, blue hatch for `walk-in`); BLM outline from zoom 9; field office boundary lines and labels; `recsites` symbols from zoom 9; pin and nearest-line layers.
- [ ] Colours must be distinguishable for red-green colour blindness: vary pattern as well as hue (hatch for `walk-in`, dots or cross-hatch for `no`).
- [ ] Base map switcher: USGS Topo (default), USGS Imagery, None. On tile errors show "Base map unavailable (offline?)" once.
- [ ] Initial view fits California. Controls: zoom, scale bar in miles, geolocate.
- [ ] Dotted outline on `restrictions` whose status is `open`.
- [ ] Legend: the four statuses with one-line meanings (green reads "generally open; dotted outline means special rules may apply, click to see"), the disclaimer from the Spec, and "BLM data downloaded <builtAt>".
- [ ] Manual check with `npm run dev`: pan to the Mojave and to the Eastern Sierra; the checkerboard pattern is crisp at zoom 12 to 14; turning the network off keeps the BLM layers drawn.
- [ ] Commit.

### Task 8: Search box, info panel, rules panel

**Files:** create `src/ui/searchBox.ts`, `src/ui/infoPanel.ts`, `src/ui/rulesPanel.ts`; modify `src/main.ts`.

**Consumes:** `search`, `LandIndex`, `setPin`, `setNearestLine`, `fitTo`, `PointReport`.

- [ ] Search box: results list updates from the gazetteer as you type (debounced 150 ms); Enter also runs the online search; arrow keys and Enter choose; coordinate errors show inline; "/" focuses the box.
- [ ] Choosing a result or clicking the map: set pin, request `report`, render the info panel exactly as described in Requirement 2, including the nearest-line and the "Show both" button. Show the coordinates with a Copy button and an "Open in Google Maps" link.
- [ ] The info panel shows status as a coloured chip plus words, every restriction with its note and source link, any campground within 200 m, the field office name linked to its page, and the one-line reminder to confirm locally.
- [ ] Rules panel: the general rules from the Spec with source links, plus the West Mojave route closure with its link and date checked, opened from a "Camping rules" button.
- [ ] The current pin is kept in the URL hash (`#36.60660,-118.10900`) so a refresh or bookmark restores it.
- [ ] Write `tests/infoPanel.test.ts` (jsdom): given the four `PointReport` shapes from Task 5, the panel text contains the expected status words, miles and bearing, and service-provided names are inserted as text.
- [ ] Manual acceptance run, and note the results in `README.md`:
  1. Search "Lone Pine": pin in town, "Not on BLM land", line to nearest BLM land, sensible distance.
  2. Search "Trona Pinnacles": on BLM land, a status and a field office shown.
  3. Paste `34.0522, -118.2437`: not BLM, nearest land many miles away, "Show both" fits the view.
  4. Network off: repeat 1 and 3 using the gazetteer and coordinates; the BLM layers and readouts still work.
- [ ] Commit.

### Task 9: README and refresh routine

- [ ] `README.md`: how to start (`npm run dev`, open the localhost URL), how to refresh data (`npm run data:all`, roughly how long it takes), what each status means, known limits, and the February 2027 BLM URL change.
- [ ] `npm run build && npm run preview` works and all tests pass. Commit.

---

## Phase 3 (bonus, plan separately after v1 works): phone and full offline

Not broken into tasks, because the right approach depends on a short experiment. Outline:

1. **Offline base map.** Use the `pmtiles extract` command to cut California out of a Protomaps world build to max zoom 12, saved as `public/data/basemap.pmtiles`, and add it as a fourth base map option. Expect a few hundred MB (**VERIFY**). This alone makes the laptop fully offline.
2. **Getting it onto the phone.** A phone can only cache a web app for offline use when it is served over HTTPS. Two routes to test:
   - Serve from the Mac over Tailscale (`tailscale serve` gives a real HTTPS address), open it on the phone at home, and "Add to Home Screen". A service worker caches the app and data files, and must answer PMTiles range requests from the cached files.
   - Upload the built `dist/` folder to a free static host. Check per-file size limits first; large PMTiles files often exceed them.
3. **Risk to test first:** phone browsers can evict large cached data, and iOS is stricter than Android. Run a one-hour spike: cache a 300 MB file, go to airplane mode, reopen after a day.
4. **Low-effort fallback:** add `npm run export:kml`, which writes the classified BLM polygons as KML/GeoJSON for import into an offline phone map app that already handles GPS and base maps.
