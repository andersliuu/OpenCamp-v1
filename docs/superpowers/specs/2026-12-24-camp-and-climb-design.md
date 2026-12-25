# Climbing crags, and Camp and climb

Short design, agreed in chat on 2026-12-24.

## Why

For planning climbing trips: see where the crags are, and at a glance which ones have free legal camping close by.

## What it does

- **Every California crag is on the map.** A crag is OpenBeta's own unit: a wall, formation or boulder with routes on it. Zoomed out, only crags with more than 15 routes show; from zoom 10, all of them (zoom 12 at first; brought in line with water and services once the real count, 7,208, was in).
- **Camp and climb** is a button along the top. Pressed, crags show at every zoom, those with open land near them stand out, and the rest are hidden.
- A crag's mark says how near open land is, in a straight line: solid within 2 miles (or on it), outlined within 15, small and grey beyond. Solid is white with a small tent in it: an ink mark with a white edge looked hollow on the dark map.
- Clicking a crag gives the usual answer for that spot, and above it the crag: its name and area, routes by type, grade range, a link to its OpenBeta page. The existing "Nearest open land" line and button do the rest.
- Crags on exactly the same point are one mark with their number on it; clicking it lists every crag there (added the same day, after the first build showed 211 such places).
- Small print: a crag on the map does not mean climbing is allowed there; closures are not shown.
- "Climbing crags" can be switched off under Layers. The saved copy has a date there like the others, and OpenBeta is in the credits.

## Rules

- Legal camping means open BLM or National Forest land (plain green). Campgrounds, walk-in and check-first land do not count.
- If there are more than 30,000 crags, only those with more than 15 routes are kept, and the Layers menu says so.
- Only names, coordinates, route counts and grades are used. No photos, no descriptions, no route lists. Route data is CC0; photos are not.
- A saved copy, refreshed with the monthly job after the land (distances depend on it). If OpenBeta does not answer, the last download is used again; without one, the published copy stays. Fewer than 1,000 crags is treated as a broken download.
- Works offline like water and services. If the file is missing, the app runs without the layer.

## Not doing

Driving distances, route-by-route lists, photos, climbing closures, anything outside California.

## Approaches

1. **A saved copy built by the pipeline (chosen).** Same shape as water and services: works offline, survives OpenBeta being down, and distances to open land are worked out once.
2. Ask OpenBeta live from the browser as the map moves. Always current, but nothing offline, and the nearest open land would have to be searched for thousands of points on the device.
3. Vector tiles like the land. Only worth it if the point file became too heavy; a few megabytes of points is not.

Grouping walls and boulders into one mark per crag was considered and dropped: the 15-route rule does the thinning with OpenBeta's own units.

## My calls (not discussed)

- The mark is a small rock shape, in ink like the service signs, so it reads on both maps.
- The 30,000 limit, the 1,000 floor and zoom 12 are judgment calls to revisit once real numbers are in.
- Download through the `areas` query, 500 at a time, sorted by name, with duplicates dropped by id.
- Snapshots: restoring one made before this layer keeps the commit's crag file instead of failing.

## Left to the builder

The exact drawing of the marks, the wording of the panel lines, and where in the map key the three marks go.
