# Camp and climb Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Draw every California climbing crag from OpenBeta on the map, and let a "Camp and climb" button make the ones near open land stand out.

**Architecture:** A pipeline step downloads California's crags from OpenBeta's GraphQL API, measures each one's distance to open land with the existing land index, and writes `public/data/crags.json`. The app loads that file like `services.json`, draws it as a GeoJSON source, and shows a crag section in the panel when one is clicked.

**Tech Stack:** TypeScript on Node 22 (pipeline, run as `node file.ts`), MapLibre GL, Vitest, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-camp-and-climb-design.md`

## Global Constraints

- Legal camping means open BLM or National Forest land only (`status === 'open'`).
- Marks: solid within 2 miles of open land (or on it), outlined within 15, small and grey beyond.
- Zoomed out, only crags with more than 15 routes; from zoom 10, all (12 when this plan was written; changed once the real count was in).
- More than 30,000 crags: keep only those with more than 15 routes, and say so in the Layers menu.
- Fewer than 1,000 crags is a broken download: publish nothing.
- Use only names, coordinates, route counts and grades. No photos, descriptions or route lists.
- If `crags.json` is missing or fails to load, the app runs without the layer.
- No new npm dependencies. No "dim0"-style internal names in anything a person sees. Commit messages carry no tool trailers.
- User-facing text is plain and short, in the voice of the rest of the app.

## Review Focus

1. OpenBeta answers page 3 with an error halfway: the download must not publish a third of California. (Task 2)
2. A crag with coordinates `0,0`, missing, or outside California: dropped, not drawn in the Pacific. (Task 1)
3. A crag whose only grades are ones the parser does not know (aid, ice, "5.?"): no grade line, no crash. (Task 1)
4. Restoring a data snapshot made before this layer existed: must not fail, as publishing and the monthly refresh both start from one. (Task 2)
5. The Camp and climb button pressed while "Climbing crags" is switched off in Layers: the layer comes back, and the two never disagree. (Task 3)

---

### Task 1: Crag records

**Files:**
- Create: `src/geo/crags.ts`, `pipeline/crags.ts`
- Test: `tests/crags.test.ts`

**Interfaces — produces:**

```ts
// src/geo/crags.ts
/** lng, lat, name, the area it is in, routes, miles to the nearest open land (0 on it; null when unknown), sport, trad, boulder problems, grades, OpenBeta id. */
export type Crag = [number, number, string, string, number, number | null, number, number, number, string, string];
export interface CragsFile { all: boolean; crags: Crag[] } // all: false when only crags with more than 15 routes were kept
export type Camp = 'camp' | 'near' | 'far';
export const BIG = 15;                       // more routes than this shows zoomed out
export function campOf(miles: number | null): Camp; // <= 2 camp, <= 15 near, else (and null) far
export function cragAt(crags: Crag[], p: LngLat): number; // index of the crag at exactly p (5 decimals), or -1
export const cragUrl: (id: string) => string; // https://openbeta.io/area/<id>

// pipeline/crags.ts
export interface Area { uuid: string; area_name: string; totalClimbs: number; pathTokens: string[]; metadata: { lat: number | null; lng: number | null; leaf: boolean };
  aggregate: { byGrade: { label: string; count: number }[] | null; byDiscipline: Partial<Record<'sport' | 'trad' | 'bouldering' | 'tr', { total: number } | null>> | null } | null }
export function gradeRange(labels: string[]): string;   // '5.6 to 5.11c', 'V0 to V7', both joined with ', ', or ''
export function toCrags(areas: Area[], milesToOpen: (p: LngLat) => number | null): Crag[];
export const MAX = 30_000;
export function fit(crags: Crag[], max?: number): CragsFile;
```

- [ ] **Step 1: failing tests** in `tests/crags.test.ts`:
  - `campOf`: 0 and 2 → camp; 2.1 and 15 → near; 15.1 and null → far.
  - `gradeRange(['5.10a', '5.6', '5.11c', '5.9+'])` → `'5.6 to 5.11c'`; `(['V3', 'V0', 'V7', 'V-easy'])` → `'V-easy to V7'`; mixed → `'5.8 to 5.10b, V1 to V4'`; a single grade → `'5.9'`; `(['A2', 'WI4', '5.?'])` → `''`.
  - `toCrags`: keeps a leaf with routes and rounds coordinates to 5 decimals; the area name is the last path token before its own; drops a non-leaf, one with `totalClimbs: 0`, one at `0,0`, one with `lat: null`, one outside the California box, and one whose path does not start `USA`, `California`; sorted by routes, most first; `tr` counts are not shown separately.
  - `fit`: at the limit `all: true` and nothing dropped; one over → only those with more than 15 routes and `all: false`.
  - `cragAt` finds by rounded coordinates, -1 otherwise.
- [ ] **Step 2:** `npx vitest run tests/crags.test.ts` fails (modules missing).
- [ ] **Step 3:** implement. Grade order: YDS by number then `a-d` (a bare `5.10` sorts as `5.10a`; `+`/`-` ignored for order, kept in the text); V by number, `V-easy` below `V0`.
- [ ] **Step 4:** tests pass. **Step 5:** commit.

### Task 2: Download, distances, refresh and snapshots

**Files:**
- Modify: `pipeline/crags.ts`, `src/geo/landIndex.ts`, `pipeline/dates.ts`, `scripts/refresh.ts`, `scripts/snapshot.ts`, `package.json` (`data:crags`)
- Test: `tests/crags.test.ts`, `tests/landIndex.test.ts`, `tests/refresh.test.ts` or a new snapshot test

**Interfaces — produces:**

```ts
// src/geo/landIndex.ts
milesToOpen(p: LngLat): number | null; // 0 on open land; else the straight-line miles to it; null if there is none
// pipeline/crags.ts
export const API = 'https://api.openbeta.io';
export type Post = (query: string, variables: { offset: number }) => Promise<{ data?: { areas: Area[] }; errors?: unknown }>;
export async function fetchAreas(post: Post, pageSize?: number): Promise<Area[]>; // pages until a short page; throws on errors; drops repeated uuids
// scripts/snapshot.ts
export const OPTIONAL: string[];                       // ['public/data/crags.json', 'data/raw/crags.json']
export function inArchive(files: string[], listing: string): string[]; // the files a snapshot actually holds
```

- [ ] **Step 1: failing tests:** `fetchAreas` with a fake `post` — three pages (2, 2, 1 at page size 2) come back as 5; a repeated uuid across pages is kept once; an `errors` answer on page 2 rejects. `milesToOpen` on the mini index: 0 inside open land, about the same miles as `report().nearestOpen` outside. `inArchive` keeps only listed names.
- [ ] **Step 2:** run, see them fail.
- [ ] **Step 3:** implement. Query: `areas(filter: {path_tokens: {tokens: ["USA", "California"]}, leaf_status: {isLeaf: true}}, sort: {area_name: 1}, limit: 500, offset: $offset)` selecting exactly the `Area` fields. `main()`: fetch, save `data/raw/crags.json`; if the fetch throws and that file exists, use it and keep the old date, else rethrow; build the `LandIndex` from `public/data/index.json`; `toCrags` → `fit`; throw below 1,000; write `public/data/crags.json` through a `.tmp` rename; `setDate('crags', …)` only for a fresh download; print counts and size.
- [ ] **Step 4:** `refresh.ts`: `crags.json` in `OUTPUTS` (copied only if it exists), a step "Climbing crags (OpenBeta)" after the land step. `snapshot.ts`: `OPTIONAL` files are saved when present and never required; `restore` extracts only `inArchive(...)`.
- [ ] **Step 5:** tests pass; commit.

### Task 3: On the map, with the button and the switch

**Files:**
- Modify: `src/style.ts`, `src/map.ts`, `src/ui/shown.ts`, `src/ui/chips.ts`, `src/ui/layersMenu.ts`, `src/ui/sources.ts`, `src/ui/icons.ts`, `src/ui/legend.ts`, `src/style.css`
- Test: `tests/chips.test.ts`, `tests/darkMap.test.ts` (if it lists layers), `tests/sources.test.ts`

**Interfaces — produces:**

```ts
// src/style.ts
export const CRAG_LAYERS: LayerSpecification[]; // ids 'crags-small' (routes <= 15, minzoom 10) then 'crags-big' (minzoom 7); images 'crag-camp' | 'crag-near' | 'crag-far'
export const cragMarkUrl: (camp: Camp) => string;
// src/map.ts
export function showCrags(file: CragsFile): void;        // properties: i, routes, camp, name
export function setCragsVisible(visible: boolean): void;
export function setCampAndClimb(on: boolean): void;       // every zoom, larger, and 'far' filtered out
export const cragHit: (x: number, y: number) => number | undefined;
// src/ui/shown.ts
type Chip adds 'climb'; export const cragsShown: () => boolean; export function showCragLayer(on: boolean): void;
```

- [ ] **Step 1: failing tests** in `tests/chips.test.ts`: the chip `#chip-climb` "Camp and climb" starts unpressed and hidden until `showClimbing()` (crags loaded); pressing it calls `setCampAndClimb(true)`; with "Climbing crags" unticked first, pressing it ticks the box and calls `setCragsVisible(true)`; unticking the box while pressed unpresses it. `savedDates` lists "Climbing crags" when `dates.crags` is set, and the over-15 note when told the copy is partial.
- [ ] **Step 2:** run, fail. **Step 3:** implement. Names show from zoom 13; bigger crags win where marks collide (`symbol-sort-key` on routes); credits gain `Climbing: OpenBeta`.
- [ ] **Step 4:** tests pass; commit.

### Task 4: The panel, the hover card and the click

**Files:**
- Modify: `src/ui/infoPanel.ts`, `src/ui/hoverCard.ts`, `src/main.ts`, `src/map.ts` (`onMapClick` passes the crag index)
- Test: `tests/infoPanel.test.ts`, `tests/hoverCard.test.ts`

**Interfaces — consumes** `Crag`, `cragAt`, `cragUrl`, `campOf`. **Produces** `renderInfo(report, lngLat, on, spot?, nearby?, live?, crag?)`, `cardContent(report, spot?, nearby?, crag?)`, `export function cragLines(crag: Crag): { title: string; where: string; routes: string; grades: string }`.

- [ ] **Step 1: failing tests:** `cragLines` for 42 routes (30 sport, 12 trad) → `'42 routes: 30 sport, 12 trad'`; one boulder problem → `'1 boulder problem'`; a mix of sport and boulders names both. The panel for a crag has a section with its name, area, routes line, grades, a link to `https://openbeta.io/area/<id>` and the closures small print; without a crag, none of it. The hover card leads with the crag's name.
- [ ] **Step 2:** fail. **Step 3:** implement; a click on a crag puts the pin on the crag itself; opening a shared link at a crag's coordinates shows the crag again (`cragAt`).
- [ ] **Step 4:** tests pass; commit.

### Task 5: Real data, documents, checks

- [ ] Run `node pipeline/crags.ts` where OpenBeta answers (GitHub Actions on the branch); commit `public/data/crags.json`; record counts, size and timing in `docs/data-notes.md`, and revisit 30,000 / zoom 12 if the numbers say so.
- [ ] Add a known-crag check to `tests/realdata.test.ts` once the file exists.
- [ ] README (what the marks mean, known limits, snapshots table), CHANGELOG 1.7.0, `package.json` version.
- [ ] `npm test`, `npm run build`, and look at the layer in a browser on the dark and light maps.
