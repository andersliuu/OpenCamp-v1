# BLM Camp Map (California)

A personal map of where dispersed camping is generally allowed on BLM land in California. Search for a place or click the map to see whether that spot is on BLM land, what rules apply, and which field office to call.

## Quickstart (Mac)

You need [Homebrew](https://brew.sh), Node 22.18 or newer, and the GitHub CLI (the repository is private):

```sh
brew install node gh
gh auth login
```

Then:

```sh
gh repo clone andersliuu/blm-camp-map
cd blm-camp-map
npm install
npm run dev
```

Open http://localhost:5173. The BLM data is included. With no internet, the land, clicking, place names, coordinates and your own spots still work; the background map, roads and online search do not.

## Refresh the BLM data

```sh
npm run data:all
```

Takes about a minute and a half. If BLM's servers fail or the result looks wrong, it stops with a message and leaves the current map alone. Reload the page afterwards.

Also check by hand at each refresh:

- **West Mojave route closure** (https://www.blm.gov/california/wmrnp). It is a court order and can change any day. Update the note in `pipeline/process.ts` and the text in `src/ui/rulesPanel.ts`.
- **Local rules:** see `rules/README.md`.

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

| Colour | Status | Meaning |
|---|---|---|
| Green | Open | Generally open. A dotted outline means special rules may apply; click to see them. |
| Green with blue hatching | Walk-in | Camping generally allowed, but no motor vehicles (wilderness and study areas). |
| Amber | Check first | Permits, fees, designated sites, off-road areas, or the West Mojave route closure. |
| Red, cross-hatched | No | Campgrounds and areas closed to camping. |
| No colour | | Not BLM land. |

Your spots are round pins: green, blue (walk-in), amber and red as above, and grey for not on BLM land. Brown triangles are campgrounds. Dashed brown lines are BLM routes listed as open to the public; other road lines are from USGS and may be closed.

## Known limits

- **Not a legal guarantee.** Boundaries are approximate, and the BLM field office has the final word.
- **Temporary closures, fire restrictions and road conditions are not shown.** Green can still be closed.
- Many areas say "Rules not confirmed, call the field office": no BLM page with their camping rules was found.
- Most campgrounds are single points, so the land around them is not red. The panel names any campground within about 200 m.
- Long-Term Visitor Area, Clear Creek, Eastern San Diego County and West Mojave closure boundaries are partly approximate.
- A saved spot found by name can be up to 2 km off. Check it before relying on its colour.
- California only.

## Tests

```sh
npm test
```

`PLAN.md` is the spec. `docs/data-notes.md` records what each data source returned and the acceptance checks.
