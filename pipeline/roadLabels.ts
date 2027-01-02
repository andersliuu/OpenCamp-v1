import type { Feature, LineString, MultiLineString, Point } from 'geojson';

// Dirt roads wind too much for letters to follow them, and many are shorter than their names. So each name is written straight, on the
// straightest stretch of its road and at that stretch's angle. This finds the places.
const STEP = 50; // metres between the points a road is measured at
const HALF = 6; // steps to each side of a name: 600 m in all
const EVERY = 4000, APART = 1500; // metres: a long road repeats its name; two records of one road do not write it twice on one spot
const LETTER = 6, FILLS = 0.6; // pixels; how much of its name's length a road must have before the name shows
const FIRST = 11, LAST = 14; // zoom levels

type Props = { name?: string; num?: string };
type Spot = { x: number; y: number };
export type RoadLabel = Feature<Point, { name: string; num?: string; angle: number; from: number }>;

/** One point each STEP along the line, in metres from its start. */
function measure(line: Spot[]): Spot[] {
  const out = [line[0]];
  let ahead = STEP;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], long = Math.hypot(b.x - a.x, b.y - a.y);
    let at = ahead;
    for (; at <= long; at += STEP) out.push({ x: a.x + ((b.x - a.x) * at) / long, y: a.y + ((b.y - a.y) * at) / long });
    ahead = at - long;
  }
  out.push(line.at(-1)!);
  return out;
}

export function roadLabels(roads: Feature<LineString | MultiLineString, Props>[]): RoadLabel[] {
  const labels: RoadLabel[] = [], written = new Map<string, Spot[]>();
  for (const { geometry, properties: { name, num } } of roads) {
    if (!name) continue;
    for (const line of geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates) {
      const [lng0, lat0] = line[0], kx = 111_320 * Math.cos((lat0 * Math.PI) / 180), ky = 110_950;
      const points = measure(line.map(([lng, lat]) => ({ x: (lng - lng0) * kx, y: (lat - lat0) * ky })));
      const length = (points.length - 1) * STEP, parts = Math.max(1, Math.round(length / EVERY));
      for (let part = 0; part < parts; part++) {
        const [start, end] = [part, part + 1].map((n) => Math.round((n * (points.length - 1)) / parts));
        const half = Math.min(HALF, Math.floor((end - start) / 2)) || 0;
        let best: { bend: number; middle: number } | null = null;
        for (let middle = start + half; middle <= end - half; middle++) {
          const [a, b] = [points[middle - half], points[Math.min(middle + half, points.length - 1)]], long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const bend = Math.max(...points.slice(middle - half, middle + half + 1).map((p) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / long)) + Math.abs(middle - (start + end) / 2) * 0.5;
          if (!best || bend < best.bend) best = { bend, middle };
        }
        const middle = best?.middle ?? start, a = points[Math.max(0, middle - Math.max(half, 1))], b = points[Math.min(points.length - 1, middle + Math.max(half, 1))];
        const spot = { x: (points[middle].x + (a.x + b.x) / 2) / 2, y: (points[middle].y + (a.y + b.y) / 2) / 2 };
        const lng = lng0 + spot.x / kx, lat = lat0 + spot.y / ky, here = { x: lng * kx, y: lat * ky }, others = written.get(name) ?? [];
        if (others.some((o) => Math.hypot(o.x - here.x, o.y - here.y) < APART)) continue;
        written.set(name, [...others, here]);
        // Clockwise from level, as MapLibre turns text, and never upside down.
        let angle = Math.round((-Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) || 0; // not -0
        if (angle > 90) angle -= 180; else if (angle <= -90) angle += 180;
        const metres = 78_272 * Math.cos((lat * Math.PI) / 180); // to the pixel at zoom 0
        const from = Math.min(LAST, Math.max(FIRST, Math.ceil(Math.log2((metres * name.length * LETTER * FILLS) / Math.max(length, 1)))));
        labels.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [+lng.toFixed(5), +lat.toFixed(5)] }, properties: { name, ...(num && { num }), angle, from } });
      }
    }
  }
  return labels;
}
