# BLM Camp Map (California)

A personal map of where dispersed camping is generally allowed on BLM land in California. Search for a place or click the map to see whether that spot is on BLM land, what rules apply, and which field office to call.

A planning aid only: boundaries are approximate, and the BLM field office has the final word.

## Start

Needs Node 22.18 or newer.

    npm install        # first time only
    npm run dev

Then open http://localhost:5173. With no internet, the land, clicking, place names and coordinates all still work; only the background map, roads and online search do not.

## What the colours mean

| Colour | Status | Meaning |
|---|---|---|
| Green | Open | Generally open. A dotted outline means special rules may apply; click to see them. |
| Green with blue hatching | Walk-in | Camping generally allowed, but no motor vehicles (wilderness and study areas). |
| Amber | Check first | Permits, fees, designated sites, off-road areas, or the West Mojave route closure. |
| Red, cross-hatched | No | Campgrounds and areas closed to camping. |
| No colour | | Not BLM land. |

Brown triangles are campgrounds, shown when you zoom in.

Roads are drawn on top of the colours (online only). Dashed brown lines are BLM routes that BLM lists as open to the public; routes closed by the West Mojave court order or limited to staff and permit holders are left out. The other road lines are from USGS and may be closed.

## Refresh the data

    npm run data:all

Takes about a minute and a half. If BLM's servers fail or the result looks wrong, it stops with a message and leaves the current map alone. Reload the page afterwards. The legend shows the download date.

At each refresh, also check by hand:

- **West Mojave route closure** (https://www.blm.gov/california/wmrnp). It comes from a court order and can change any day. Update the note in `pipeline/process.ts` and the text in `src/ui/rulesPanel.ts`.
- **Local rules** in `rules/`. `rules/README.md` lists what was checked and what could not be confirmed.

**February 1, 2027:** BLM shuts off its old national map addresses. This project already uses the new ones (`gis.blm.gov/natl/...`), so nothing should change. If a download fails, look at `pipeline/sources.ts`.

## Known limits

- Fire restrictions, most local closures and road conditions are not shown. Green can still be closed.
- Many areas say "Rules not confirmed, call the field office": no BLM page with their camping rules was found.
- A road line does not mean you may drive it. Only the dashed brown BLM routes are checked against BLM's list, and that list may be out of date.
- Most campgrounds are single points, so the land around them is not red. The panel names any campground within about 200 m.
- Long-Term Visitor Area, Clear Creek, Eastern San Diego County and West Mojave closure boundaries are partly approximate.
- California only. Elsewhere the panel says "Outside California".

## Acceptance checks

Run in Chrome on 2026-12-10.

1. **Search "Lone Pine":** pin in town; "Not on BLM land"; nearest BLM land 0.7 mi W, with a dashed line to it; nearest open land 0.8 mi NW. Pass.
2. **Search "Trona Pinnacles":** "On BLM land", Open, Ridgecrest Field Office, with the Trona Pinnacles ACEC listed. Pass.
3. **Paste `34.0522, -118.2437`:** "Not on BLM land"; nearest BLM land 26 mi N; "Show both" fits the pin and the land. Pass.
4. **Internet off** (everything but localhost blocked): 1 and 3 gave the same answers, the land stayed drawn, clicking worked, and the legend said "Base map unavailable (offline?)". Pass.

## For developers

`npm test` runs the tests. `PLAN.md` is the spec, `docs/data-notes.md` records what each data source returned.
