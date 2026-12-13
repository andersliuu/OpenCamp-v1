# Overnight report, December 13, 2026

Everything on the plan is finished, released and live. Nothing is blocked.

- **Live map:** https://andersliuu.github.io/OpenCamp-v1/
- **Release:** https://github.com/andersliuu/OpenCamp-v1/releases/tag/v1.2.0

## Look at these first

1. **Your phone.** I could only test Chrome on this Mac, at phone size. If you opened the site on your phone before tonight, close it completely and open it again, twice if it looks old. Open Layers, wait for "Saved for offline use", then try airplane mode. On an iPhone, also add it to the home screen.
2. **The Angeles stay limits.** That order ends on December 15. Check its page, then update `rules/overrides.json` and the Recheck list in `docs/data-notes.md`.
3. **Amber dashed outlines**, around Truckee for example. They mark closures I could not draw. The first line of the panel now says so too.
4. **A few places you know**, to see whether the colours and rules match what you remember.

## What got done

| Step | Result |
|---|---|
| 1. Follow-ups | Forest colour A. Land drawn from tiles. Amber outlines and labels. Recheck list, and a warning when a rule expires. Offline use and home screen support. |
| 2. Water and services | 5,525 taps, 115 water points, 144 dump stations, 8,082 gas stations, 147 propane sellers, 2,818 trash containers, 6,044 springs, each with a switch. |
| 3. Elevation and weather | Both in the panel. All 101 located spots have their elevation stored. The last forecast stays available offline, with its age. |
| 4. Hover card | Nearest water, dump station and gas, plus elevation for your spots. It never goes online. |
| 5. Checks | See below. |
| 6. Release | 1.2.0, merged into `main`, published and checked live. |

Cell coverage was never started, so there was nothing to remove. The repo was not renamed.

## The spot in the far northwest

It is not a wrong geocode. Google's own export gives its address, in Crescent City, and you saved that same place to three lists. I left it alone.

Every other spot far from the rest of its list is also right: each is within 1.3 miles of where Google has it, or has coordinates from Google or a pin you dropped. Nothing was moved to `unresolved.csv`.

The importer now compares both place-name sources and takes the one closer to Google's position. Three more spots were found, 16 moved closer and none farther. 75 are still unresolved. A copy of the old file is in `my-places/`.

## Load times

Median of three first visits. "Before" is the National Forest version without tiles.

| Connection | | Land on screen | Clicks answered |
|---|---|---|---|
| 50 Mbps | before | 2.4 s | 2.3 s |
| | after | 1.0 s | 1.3 s |
| 10 Mbps, slow phone | before | 7.5 s | 7.5 s |
| | after | 1.4 s | 4.5 s |

## Checks

- **Tests:** 266 pass, and the type checker is clean.
- **Click-through:** all the places you listed, the hover card, Layers, saved spots (on this computer), the hearts and a 375 px phone view. Repeated with only the app's own server reachable, and in airplane mode. Everything passed, on this computer and on the live site.
- **Privacy:** no spot name, list or note appears in the changes outside the public data files. Those files hold public place names, so some of your places are naturally among them. No personal file is tracked, was ever tracked, or is on the live site.

## What the independent review found

The reviewer confirmed that the land data and click answers agree. It found 15 problems: 6 important, 9 minor.

**Important, all fixed:**

1. An update could leave the app a blank page for good. Every saved file is now checked against its exact contents. I replayed the case in a browser and it works.
2. New land data could make an open page draw wrong boundaries. Updates now wait until the app is closed.
3. A local build contained your saved spots. They are now removed from every build. They had not been published.
4. Districts with closures missing from the map were still headlined "open" with no warning. The panel and hover card now say it at the top.
5. A typing mistake in a forest rule could have made a closure read as open. It now stops the data refresh.
6. Nothing showed whether offline saving had finished. The Layers menu now says.

**Minor, 8 fixed:** unchecked forests said "no local rules"; land that is both military and forest read as open; two forests were missing their amber outline; buildings were counted twice; undrinkable water was offered as water; snow was called rain; blocked browser storage stopped the app; a failed load left "Loading…" on screen.

**Minor, not changed:** about 4,300 acres of Inyo National Forest lie inside the outline of a BLM wilderness study area (Casa Diablo) and show as open. The study covers BLM land, so I left them open, but I could not confirm it with either agency.

I also found two myself. On the live site, only the first 16 KB of the map tiles had been saved for offline use, so the land was missing. And the ranger station's lot in Lone Pine was offered as the nearest open land.

## Decisions I made on my own

- **Forest lots under 5 acres are "check first"**, about 1,100 of them. Most are offices, work yards or scraps between roads.
- **Springs are never offered as the nearest water**, because they may be dry and are untreated.
- **Only California** is in the water and services data. Near the border, something closer may be in Nevada or Arizona.
- **Geofabrik and osmium** for OpenStreetMap, as you preferred. I installed `osmium-tool` with Homebrew. The 1.3 GB file is in `data/raw/`, which git ignores; you can delete it.
- **Updates take over after the app is closed and reopened**, not straight away.
- **Small forests at the Oregon border** now say their rules are not confirmed.
- **`npm run publish:site`** is new, so the site can be published without me.
- **The repo's About link** now points to the live map.

## Still open, when you have time

- Which closures matter most to you to draw by hand? Truckee and Sierraville are the largest.
- 75 saved places still need coordinates in `my-places/unresolved.csv`.
- The Forest Service has almost no road data for Modoc and Six Rivers.
- Not checked: a real iPhone or Android phone, Safari, and a screen reader.
