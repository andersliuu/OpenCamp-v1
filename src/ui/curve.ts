import { halfDays, type Curve } from '../curve.ts';
import { dayName, hourName, pacificHour, WARN, ZONE } from '../weather.ts';

const HOUR = 3_600_000;
const PLOT = 108, HEIGHT = 128, TOP = 24, FOOT = 84; // px: the plot, all with the time under it, and the highest and lowest the line goes
const NEAR = 8, LEAST_SPAN = 20; // °F: how close to freezing its line shows; and a span below which a flat day would look like a mountain

function draw(tag: string, attributes: Record<string, string | number>, ...children: (Element | string)[]): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

/** A smooth line through the points that never goes past them (Fritsch and Carlson), so that no low looks lower than it is. */
function smooth(points: [x: number, y: number][]): string {
  const n = points.length, slope = Array.from({ length: n - 1 }, (_, i) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  const lean = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  const at = (v: number) => v.toFixed(1);
  return points.map(([x, y], i) => {
    if (!i) return `M${at(x)} ${at(y)}`;
    const [px, py] = points[i - 1], third = (x - px) / 3;
    return `C${at(px + third)} ${at(py + lean[i - 1] * third)} ${at(x - third)} ${at(y - lean[i] * third)} ${at(x)} ${at(y)}`;
  }).join('');
}

/** "Next 48 hours", or how many of them the forecast still covers. */
export const hoursLeft = ({ end }: Curve, now: number) => { const hours = Math.round((end - now) / HOUR); return `Next ${hours >= 46 ? 48 : hours} hours`; };

/** What the picture shows, in a sentence. */
export function inWords(curve: Curve, now: number): string {
  const { extremes, points } = curve;
  const said = extremes.map(({ at, said, night }) => `${night ? 'low' : 'high'} ${said}°F at ${hourName(at)} ${dayName(at, now).replace(/^To/, 'to')}`);
  const cold = Math.min(...points.map((p) => p.degrees), ...extremes.map((e) => e.said)) < WARN.freezing;
  if (!said.length) said.push(...[points[0], points.at(-1)!].map((p) => `${Math.round(p.degrees)}°F at ${hourName(p.at)} ${dayName(p.at, now).replace(/^To/, 'to')}`));
  return `Temperatures for the ${hoursLeft(curve, now).toLowerCase()}: ${said.join(', ')}.${cold ? ' Part of the line is below freezing.' : ''}`;
}

let count = 0; // for the ids of the clip paths

/** The next 48 hours as a line. width is that of the place it goes, as the letters must keep their size. */
export function drawCurve(curve: Curve, width: number, now: number): SVGElement {
  const { start, end, points, extremes, bars } = curve;
  const all = points.map((p) => p.degrees), low = Math.min(...all), high = Math.max(...all), spare = Math.max(0, LEAST_SPAN - (high - low)) / 2;
  const x = (at: number) => ((at - start) / (end - start)) * width;
  const y = (degrees: number) => FOOT - ((degrees - (low - spare)) / (high - low + 2 * spare)) * (FOOT - TOP);
  const line = smooth(points.map((p) => [x(p.at), y(p.degrees)]));
  const freezing = y(WARN.freezing), showsFreezing = low <= WARN.freezing + NEAR && high >= WARN.freezing - NEAR;
  const colder = `colder-${++count}`;
  const near = (at: number, room: number) => (x(at) < room ? 'start' : x(at) > width - room ? 'end' : 'middle');
  /** "32°" goes to the end of its line, and above or below it, where the curve leaves the most room. */
  const [corner] = [[0, -5], [0, 13], [width, -5], [width, 13]].map(([side, down]) => {
    const beside = points.filter((p) => Math.abs(x(p.at) - side) < 44).map((p) => Math.abs(y(p.degrees) - (freezing + down - 4)));
    return { side, down, room: Math.min(...beside) };
  }).sort((a, b) => b.room - a.room);

  const ticks: SVGElement[] = [];
  let mornings = 0, taken = -Infinity; // taken: where the last label ends
  for (let at = Math.ceil(start / HOUR) * HOUR; at <= end; at += HOUR) {
    const hour = pacificHour(at);
    if (hour !== 6 && hour !== 18) continue;
    const day = hour === 6 && ++mornings === 2 ? `${new Date(at).toLocaleDateString('en-US', { timeZone: ZONE, weekday: 'short' })} ` : '';
    const text = `${day}${hourName(at)}`, room = text.length * 7.3;
    const from = Math.min(x(at), width - room);
    if (from < taken + 8 || x(at) - from > 28) continue; // no room, or too far from its hour
    taken = from + room;
    ticks.push(draw('text', { x: from.toFixed(1), y: HEIGHT - 4 }, text));
  }

  const picture = draw('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, role: 'img', 'aria-label': inWords(curve, now), class: 'curve' },
    draw('defs', {}, draw('clipPath', { id: colder }, draw('rect', { x: 0, y: freezing, width, height: HEIGHT }))),
    draw('g', { class: 'nights' }, ...halfDays(Math.floor(start / HOUR) * HOUR, end).filter((h) => h.night).map((h) => { const from = Math.max(0, x(h.start)); return draw('rect', { x: from.toFixed(1), y: 0, width: Math.max(0, x(h.end) - from).toFixed(1), height: PLOT }); })),
    draw('g', { class: 'bars' }, ...bars.map((b) => { const tall = Math.max(2, b.part * 24); return draw('rect', { x: x(b.start).toFixed(1), y: (PLOT - tall).toFixed(1), width: Math.max(1, x(b.end) - x(b.start) - 1).toFixed(1), height: tall.toFixed(1) }); })),
    ...(showsFreezing ? [draw('path', { class: 'freezing', d: `M0 ${freezing.toFixed(1)}H${width}` })] : []),
    draw('path', { class: 'line', d: line }),
    draw('path', { class: 'line cold', d: line, 'clip-path': `url(#${colder})` }),
    ...extremes.map((e) => draw('circle', { class: e.degrees < WARN.freezing ? 'cold' : '', cx: x(e.at).toFixed(1), cy: y(e.degrees).toFixed(1), r: 3 })),
    draw('g', { class: 'numbers' }, ...extremes.map((e) => draw('text', { x: x(e.at).toFixed(1), y: (y(e.degrees) + (e.night ? 17 : -8)).toFixed(1), 'text-anchor': near(e.at, 14) }, `${e.said}°`))),
    draw('g', { class: 'ticks' }, ...ticks, ...(showsFreezing ? [draw('text', { class: 'cold', x: corner.side ? width - 4 : 4, y: (freezing + corner.down).toFixed(1), 'text-anchor': corner.side ? 'end' : 'start' }, '32°')] : [])));
  return picture;
}
