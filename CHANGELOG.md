# Changelog

## 1.3.2 (2026-12-21)

- Fixed: the live map could stay on an old version, or open as a white page. GitHub's servers were sending some files empty, and an update had to get every file right in one go, starting from zero each time. An update now keeps the files that arrived right, copies the ones that did not change from the version before, and asks again for the rest.
- When a new version is ready, a bar says so, with a Reload button. Before, it waited without a word until the app was closed.
- If the app has not started after 10 seconds, the page says "OpenCamp didn't load fully", with a Reload button that asks the server for the files again.
- `npm run publish:site` now checks the live site after publishing: every file, five times over. `npm run publish:site -- --force` deploys afresh when nothing changed.

## 1.3.1 (2026-12-13)

- Fixed the rest of the "did not load" problem. For a few minutes after an update, GitHub can send damaged files, and the browser then keeps reusing them for 10 minutes, even on a good connection. Map tiles, rules and place names are now read again past the browser's copy.

## 1.3.0 (2026-12-13)

- New logo, browser tab icon and home screen icons. Click the logo to see all of California again.
- The info panel is laid out in blocks: the answer, your spot, weather, what is nearby, the rules and who to call. Tonight and tomorrow sit side by side, with an icon for the sky, an arrow that flies with the wind, and the chance of rain or snow.
- The nearest spring is listed too, marked "untreated, may be dry". More than two rules are folded away, the strictest staying in view.
- Fixed: "Some land colours or forest roads did not load" on a good connection. One failed read was remembered, and every tile in that area failed until the page was reloaded. Failed reads are now tried again, and the warning only shows when that does not help.

## 1.2.0 (2026-12-13)

The first release. Since the first version on GitHub:

**Land**
- National Forest land, with wilderness, developed sites, closures and the roads open to vehicles. Stay limits and parking rules for each forest, with their sources.
- National parks in pink, named when clicked. Military land in grey, closed to the public.
- Ranger districts with closures the map cannot draw have an amber dashed outline.
- The nearest open land can be BLM or National Forest, and says which.

**Water, services, elevation and weather**
- Drinking water, RV dump stations, gas, propane, trash and springs from OpenStreetMap, each with its own switch.
- The nearest water, dump station and gas, with distance and direction.
- Elevation from USGS, and tonight's and tomorrow's forecast from the National Weather Service.

**Using it**
- Hover over the map, or press and hold on a phone, for a short preview.
- Works offline after one visit, and can be added to the home screen.
- On a slow connection the land appears in under 2 seconds instead of 7.6.
- New look: green for open, yellow for check first, red for no camping, each with its own pattern.
- Saved Google Maps places as pink hearts, with a separate mark for campgrounds. They stay on your own computer.

**Data refresh**
- Warns when a forest order in `rules/` has expired.
