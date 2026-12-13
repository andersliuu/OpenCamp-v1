# OpenCamp v1

A personal map of where dispersed camping is generally allowed on BLM and National Forest land in California. Search for a place, or click or rest the mouse on the map, to see whose land it is, what rules apply and who to call. On a phone, press and hold for the short version.

## Quickstart (Mac)

**Live map:** https://andersliuu.github.io/OpenCamp-v1/

To run it yourself you need Node 22.18 or newer (`brew install node`, with [Homebrew](https://brew.sh)):

```sh
git clone https://github.com/andersliuu/OpenCamp-v1.git
cd OpenCamp-v1
npm install
npm run dev
```

Open http://localhost:5173. The land data is included. With no internet, the land, clicking, place names, coordinates and your own spots still work; the background map, USGS roads, BLM routes and online search do not. The live map saves itself (about 47 MB) on the first visit, so it opens offline from then on.

## Refresh the land data

Needs tippecanoe, for the forest roads (`brew install tippecanoe`).

```sh
npm run data:all
```

Takes about five minutes. If a server fails or the result looks wrong, it stops with a message and leaves the current map alone. Reload the page afterwards.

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

   The first run takes a few minutes, because it looks names up on OpenStreetMap's Nominatim one per second. Later runs reuse those answers.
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

Your spots are pink hearts. The mark inside is a tick (open), dots (walk-in), an exclamation mark (check first), a cross (no camping) or a tent (developed campground, whoever runs it; click it for the land status underneath). A plain heart is on neither BLM nor National Forest land. Zoomed out, nearby pins join into a numbered circle.

## Known limits

- **Not a legal guarantee.** Boundaries are approximate, and the BLM field office has the final word.
- **Temporary closures, fire restrictions and road conditions are not shown.** Green can still be closed.
- **National Forest closures are only partly drawn.** Some are known only from a PDF map or a description. Those ranger districts have an amber dashed outline, and the panel says what is missing; `rules/README.md` lists them.
- The Forest Service's road data has almost no roads for Modoc and Six Rivers. Use those forests' own Motor Vehicle Use Maps.
- Forest Service campgrounds and trailheads are points, so each is drawn as a circle: 200 m, or as wide as the forest's own no-camping distance.
- Many areas say "Rules not confirmed, call the field office": no BLM page with their camping rules was found.
- Most campgrounds are single points, so the land around them is not red. The panel names any campground within about 200 m.
- Long-Term Visitor Area, Clear Creek, Eastern San Diego County and West Mojave closure boundaries are partly approximate.
- A saved spot found by name can be up to 2 km off. Check it before relying on its colour.
- Military land comes from BLM's ownership data, which still includes some closed bases and scattered parcels around Fort Irwin. Army Corps of Engineers lakes are left out because they are open to the public.
- California only.

## Tests

```sh
npm test
```

`PLAN.md` is the spec. `docs/data-notes.md` records what each data source returned and the acceptance checks.
