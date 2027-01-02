# Changelog

## 1.11.2 (2027-01-02)

- The names of most dirt roads were missing from the map tiles. They are all there now.

## 1.11.1 (2027-01-02)

- The names of dirt roads lie straight on their straightest stretch. Winding and short roads had none before.

## 1.11.0 (2027-01-02)

- Roads have their names along them: highways and other main roads with their number, forest roads, and BLM routes, which mostly have only the code on their signs.

## 1.10.7 (2027-01-01)

- Zoomed out, the map is calmer: the dotted edge around areas with local rules shows from zoom 11, and the edges and the dashes of unchecked land are fainter. In the desert's checkerboard they went around every square and buried the land.

## 1.10.6 (2027-01-01)

**Places that answer more carefully**
- Along the edges of seven places where BLM allows no camping, strips of land answered "Open to camping", because the outline BLM publishes stops short of some of the land its rule covers. They answer **No camping** now: Cotoni-Coast Dairies, the Lost Coast Headlands, Samoa Dunes, Ma-le'l Dunes, Red Hills, Mill Creek in the King Range and Pine Hill.

**The map**
- Roads stand out from the land colours: near white on the dark map and on photographs, darker on the light one, thicker up close, and above the colours at every zoom.
- Closed land is red and nothing else: no amber or dots show under the red.
- **Reload** always switches to the newest version. It did nothing when another version had come out after the button appeared.

## 1.10.5 (2026-12-28)

- Campgrounds, trailheads and their names are drawn over the roads. Roads used to cross out the green triangles.

## 1.10.4 (2026-12-26)

**Places that answer more carefully**
- **Truckee South** in Tahoe National Forest, south of Interstate 80 and east of Highway 89, is drawn and answers **No camping**. The note says where camping is still allowed: campgrounds, designated sites, and within 300 feet of the Pacific Crest and Tahoe Rim trails.
- **Eastern San Diego County** answers **Closures not mapped** instead of "Open to camping". In McCain Valley camping is only allowed in designated campsites, and BLM publishes no boundary for it.
- BLM's **Merced River** area, west of Yosemite, answers **Closures not mapped**, and the note has BLM's rule for the south side of the river.
- The **King Range** outside its wilderness answers **Rules not checked** instead of "Open to camping". No BLM page or plan we found says that camping is allowed there.

**The panel**
- Every answer says what day its land data is from, at the bottom of the panel.
- When the order behind the line under the answer has ended, that line says so, with the date, and that it may have been renewed. Today that is only Modoc National Forest's stay limit.
- After a search, the keyboard goes on from the answer, and a screen reader reads it.

## 1.10.3 (2026-12-25)

- The **Only open land** button is gone.

## 1.10.2 (2026-12-25)

- With **Cell signal** on, the panel says how strong each carrier is right under the answer. It was one line further down. Outside California it says that the map has no cell signal there, instead of nothing.

## 1.10.1 (2026-12-25)

- **Camping rules** is part of the row along the top and slides with the rest. On a phone it moved there from the right edge.

## 1.10.0 (2026-12-25)

**Campgrounds are places to camp**
- Clicking a campground answers **Established campground**, in green, with its name. It used to say "No camping", because the ban on dispersed camping there was taken for the whole answer.
- Campgrounds are green on the map too. Trailheads, picnic areas and the distance some forests keep around a campground stay red.
- The panel links to a search for the campground on Recreation.gov. The data does not say which ones take reservations.
- **Open land** is now **Only open land**, and hides the rest instead of fading it. Campgrounds stay.

## 1.9.0 (2026-12-25)

**Cell signal**
- **Cell signal**, along the top, is a heat map of the 4G signal Verizon, AT&T or T-Mobile report, from strong to weak. It takes the place of everything else on the map until it is switched off, and the map then comes back as it was.
- The panel says how strong all three are at the place you clicked, whether the heat map is on or not. The Nearby tab has the numbers, and whether a car has signal too.
- It is what the carriers tell the FCC, from computer models, as of June 30, 2026. Real signal is often worse, above all in canyons.

## 1.8.0 (2026-12-25)

**Land nobody can vouch for looks like it**
- Land that answers "Rules not checked" or "Closures not mapped" has a look of its own on the map: a faint green with short level dashes. It used to be as green as open land. The map key has it as **Not checked**, and the Open land button makes it step back.
- **Nearest open land** leaves it out, and from such a place now leads to land that is surely open.
- Climbing crags are measured to that land too. About 970 of the 3,960 marked as within 2 miles of open land are farther from it than that.
- A saved spot there has a question mark, not a tick.

## 1.7.1 (2026-12-25)

**No more "Open to camping" where nobody knows**
- Land inside an area whose camping rules are not confirmed now answers **Rules not checked**, and says to ask the field office. The usual 14-day rule is no longer shown there: it read as permission.
- National Forest districts with closures that cannot be drawn answer **Closures not mapped**.
- That is about 8.6 million of the 24 million acres that said "Open to camping". The colours on the map are the same: a dotted edge or amber dashes mark these places.

**From the audit of 24 December**
- Camping is banned, or needs a permit or a set site, in twelve more areas, from Big Morongo Canyon to Tumco. The rules come from BLM's pages and the Federal Register.
- State parks, city land and other places this map does not cover are no longer called "not public land".
- On a phone, the panel is solid and hides the buttons under it from the keyboard. On short screens, the first view shows the land colours.
- The monthly refresh works again: it deleted the copy it compares the new data with.

## 1.7.0 (2026-12-24)

**Climbing crags, and Camp and climb**
- Every California crag from OpenBeta is on the map as a small rock: about 7,200 walls, formations and boulders. Zoomed out, the ones with more than 15 routes; from zoom 10, all of them.
- The mark says how near open land is, in a straight line. White with a tent: within 2 miles, so you can camp at the crag. An outline: within 15 miles. Small and grey: farther.
- **Camp and climb**, along the top, shows them from any distance and leaves out the ones far from open land.
- Click a crag for its name and area, its routes by kind, its grades, and a link to its page on OpenBeta. The answer under it is still whether you may camp there, with the nearest open land.
- Crags that share one point (211 places, 768 crags) are one larger rock with their number on it. Click it for the list of them, the largest first, each with its routes, grades and OpenBeta page.
- A crag on the map is not permission to climb: closures and access rules are not shown.
- "Climbing crags" can be switched off under Layers, which also has the date of the copy. It is refreshed every month after the land, and works offline.

## 1.6.2 (2026-12-24)

**Smoother panning and zooming, above all on phones**
- Zoomed out, the dark map's highways are drawn from joined-up lines with a twelfth of the points. They were almost half of the work of painting that view.
- The map is painted at two pixels to the point at most; iPhones used three. That takes a third to a half less time.
- No blur behind the buttons and panels any more. It could hardly be seen, and had to be made again for every frame.

**Other public land**
- It no longer turns the map pale: BLM's server painted private land white. Now it shows only what the map does not colour itself, in one blue: state, local and other federal land, such as wildlife refuges. Tribal land is left out, as it is not public. The menu shows the colour.

## 1.6.1 (2026-12-24)

- On a phone, dragging the sheet to the bottom closes it. It used to spring back to the short answer. Let go higher up, it still folds down to the answer.

## 1.6.0 (2026-12-23)

**A new look, laid out like Google Maps**
- One floating panel on the left, under the search box: the answer large, the land's colour and pattern as a band under it, then Directions, Save, Copy location and Share. On a phone it is still the sheet from below.
- Four tabs. Overview has everything the panel showed before without a click; Rules, Weather and Nearby each show one part in full.
- Layers, with a small picture of the map, and the map key at the bottom left; my location, zoom, north, scale and credits at the bottom right; Camping rules and a dark/light switch at the top right.
- Search has the OpenCamp mark in it (a click still shows all of California) and opens with `/`, or Cmd+K on a Mac and Ctrl+K elsewhere.
- Geist and Geist Mono instead of Overpass and Public Sans. Amber now only means that the weather would change where you camp.

**A dark map**
- The dark theme has a dark map. Highways and main roads are drawn in clear red from the farthest zoom to the closest, at least 3 to 1 against every kind of land. BLM routes, forest roads and dotted roads are light. The light theme keeps its map, and imagery looks the same in both.
- The chosen point is a survey cross-hair in the land's colour, with a flag for the status and elevation.

**New**
- The next 48 hours as a line, from the Weather Service's hours or, without them, HRRR's 3-hour steps, amber where it is below freezing.
- Save keeps a point in this browser only, as a heart and in the list of spots. Share opens the device's share window, or copies the link.
- Buttons along the top for open land, water, gas, campgrounds and my spots. They agree with the Layers menu.

Everything saved for offline use is still about 63 MB.

## 1.5.0 (2026-12-22)

**A 48-hour forecast that works offline**
- NOAA's HRRR model for the whole state is kept on the device, so there is a forecast with no signal, also at places you never opened: temperatures, gusts, rain and snow amounts, and smoke.
- With a connection, tonight and tomorrow still come from the National Weather Service. In a week of checks its lows were the closest, above all in the mountains.
- One line above it says what would change where you camp: gusts from 35 mph, a night below freezing, snow, thunderstorms, icy or heavy rain, thick smoke.
- "Next 48 hours" opens a row for every 3 hours, from HRRR.
- It always says how old the forecast is, stands out after 12 hours, and never shows hours that have passed.
- It says so when the model's ground is over 1,000 ft higher or lower than your spot, and that mountain valleys can be 10°F or more colder at night: "often" when the low is HRRR's.

**A quicker panel**
- Elevation shows in about half a second or less instead of 7 seconds or more. It comes from terrain tiles, rounded to 10 ft; USGS is asked only when they fail.
- A forecast saved in the last 12 hours shows at once with its age, and a newer one replaces it.
- "Loading the forecast…" lasts 4 seconds at most. If there is no other forecast yet, the month's typical temperatures show, marked as such, until it arrives.
- What is below the weather stays in place while it loads. An unexpected warning can still push it down a line.

**The map**
- Readable names: "Alabama Hills - Climbing Area" without "Centroid", "Campground" for "CG", no trail codes, double spaces or cut-off words. No rule changed.
- The panel's close button no longer has text showing through it.

**Publishing**
- The monthly refresh now asks GitHub to build the site after its push. GitHub doesn't start that build by itself for a push made by a workflow, so the refresh would have timed out.

Everything saved for offline use is now about 63 MB (was 61 MB).

## 1.4.0 (2026-12-22)

**The answer first**
- The panel now opens with the answer: a sample of the land under the pin, "Open to camping", "Check first", "No camping" and so on, whose land it is, and the strictest rule that applies there instead of a general sentence. Where you cannot camp, it says how far the nearest open land is.
- A **Directions** button opens Google Maps directions to the point. Rules come before weather. Rules that say the same thing are joined and keep both names.
- A rule whose order has ended stays, as strict as before, and says "This order ended on … and may have been renewed."
- The name, search and tools are one surface. Search results open over the map, say "Town" instead of "Populated Place", and show the land each result sits on.
- The Camping rules window opens with the statewide rules; the lists by forest and by BLM office are folded, and every link names what it opens.
- Dark by default. Light, or the same as your device, is under Layers > Appearance. The map stays light in both.
- The map key no longer repeats itself when open, and fits seven swatches in one row on a phone.
- The base map is drawn at half its colour strength so the land colours stand out, land outside California is faded, and the first view fits California into the space the interface leaves free. Springs appear from zoom 13.
- "Loading land colours…" shows until they are drawn, and "Click the map to see if you can camp there" until the first click.
- Esc closes the top thing that is open, Tab reaches the tools before the map's buttons, and screen readers hear the answer instead of the whole panel.

**When a source stops**
- The app keeps a copy of everything it draws on. With no connection, or when a server is down, it shows a saved copy of the USGS topo map, main roads and town names from OpenStreetMap, and BLM routes, and a bar says what you are looking at and from when.
- BLM routes are now saved tiles: faster, and they work offline.
- With no forecast, the panel shows the typical low and high for the month at the nearest NOAA station, marked "not a forecast". Elevations already looked up are kept.
- The Layers menu lists the date of each saved copy, and says so plainly when the land data is over 60 days old.
- A monthly job refreshes every source on its own, keeps the last good copy of any that fails, and publishes nothing if land would become more permissive. Each published refresh is kept as a snapshot; the newest six can be put back with one command. See "Snapshots" in the README.

**Rules**
- Angeles: the stay limits were renewed to December 15, 2028, with the same limits. Fourteen more rules now have their order's end date. Modoc's order ended in 2023 by its own text, and the app says so.

Everything saved for offline use is now about 61 MB (was 35 MB).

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
