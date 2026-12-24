import type { PointForecast } from './hrrr.ts';
import type { Forecast } from './online.ts';
import { LEAST_RAIN, LEAST_SNOW, pacificHour, type Column } from './weather.ts';

// The temperatures of the next 48 hours as a line. No page here: ui/curve.ts draws it.

const HOUR = 3_600_000, SPAN = 48 * HOUR;
const LIKELY = 15; // percent; below this the Weather Service itself says nothing of rain

export interface Extreme { at: number; degrees: number; said: number; night: boolean } // degrees: where the line is; said: the number to show
export interface Curve {
  source: 'nws' | 'hrrr';
  start: number; end: number;
  points: { at: number; degrees: number }[];
  extremes: Extreme[];
  /** Rain or snow for each stretch, from 0 to 1 of the tallest bar. Empty when there is none to speak of. */
  bars: { start: number; end: number; part: number }[];
  /** The most of it: percent for the Weather Service, inches of rain and of snow for HRRR. */
  most: { chance: number } | { rain: number; snow: number } | null;
}

const isNight = (at: number) => { const hour = pacificHour(at); return hour >= 18 || hour < 6; };

/** Each run of night or day hours between start and end. */
export function halfDays(start: number, end: number): { start: number; end: number; night: boolean }[] {
  const out: { start: number; end: number; night: boolean }[] = [];
  for (let at = start; at < end; at += HOUR) {
    const night = isNight(at), last = out.at(-1);
    if (last?.night === night) last.end = Math.min(at + HOUR, end);
    else out.push({ start: at, end: Math.min(at + HOUR, end), night });
  }
  return out;
}

/** The Weather Service's hours, with its own lows and highs as the numbers, so that they are the same as in the figures. */
function fromHours({ hours, periods }: Forecast, now: number): Curve | null {
  if (!hours) return null;
  const all = hours.degrees.map((degrees, i) => ({ at: hours.start + i * HOUR, degrees, chance: hours.chance[i] ?? 0 })).filter(({ at }) => at + HOUR > now && at <= now + SPAN);
  if (all.length < 12) return null; // too little left of an old answer to be worth a line
  const start = all[0].at, end = Math.min(start + SPAN, all.at(-1)!.at), points = all.filter(({ at }) => at <= end);
  const extremes = periods.flatMap((p): Extreme[] => {
    // The coldest hour is often just after sunrise, when the night's 12 hours are over.
    const from = Date.parse(p.start), to = Date.parse(p.end) + (p.day ? 0 : 2 * HOUR);
    return turn(points, points.filter(({ at }) => at >= from && at <= to), !p.day, p.temperature);
  });
  const most = Math.max(...points.map((p) => p.chance));
  // Whole degrees make stairs of a slow change. Half a degree either way takes them out; the lows and highs stay where they are.
  const line = points.map(({ at, degrees }, i) => ({ at, degrees: i === 0 || i === points.length - 1 || extremes.some((e) => e.at === at) ? degrees : (points[i - 1].degrees + 2 * degrees + points[i + 1].degrees) / 4 }));
  return { source: 'nws', start, end, points: line, extremes,
    bars: most < LIKELY ? [] : points.slice(0, -1).filter((p) => p.chance > 0).map(({ at, chance }) => ({ start: at, end: at + HOUR, part: chance / 100 })), most: most < LIKELY ? null : { chance: most } };
}

/** The lowest or highest of some points, unless the line only starts or ends there: then it was, or will be, more. */
function turn(points: Curve['points'], among: Curve['points'], night: boolean, said?: number): Extreme[] {
  if (!among.length) return [];
  const best = among.reduce((a, b) => ((night ? b.degrees < a.degrees : b.degrees > a.degrees) ? b : a));
  return best.at === points[0].at || best.at === points.at(-1)!.at ? [] : [{ ...best, said: said ?? Math.round(best.degrees), night }];
}

/** HRRR's 3-hour steps, each at its middle and half way between its low and its high; the step with a night's low or a day's high goes all the way. */
function fromSteps({ steps, halves }: PointForecast, now: number): Curve | null {
  const left = steps.filter((s) => s.end > now && s.start < now + SPAN);
  if (left.length < 4) return null;
  const points = left.map((s) => ({ at: (s.start + s.end) / 2, degrees: (s.low + s.high) / 2, low: s.low, high: s.high }));
  const extremes = halves.flatMap((half): Extreme[] => {
    const night = half.kind === 'night', among = points.filter(({ at }) => at > half.start && at < half.end);
    if (!among.length || (night ? half.low : half.high) !== (night ? Math.min(...among.map((p) => p.low)) : Math.max(...among.map((p) => p.high)))) return []; // it was before now
    const best = among.reduce((a, b) => ((night ? b.low < a.low : b.high > a.high) ? b : a));
    best.degrees = night ? best.low : best.high;
    return turn(points, [best], night);
  });
  const rain = Math.max(...left.map((s) => s.rain)), snow = Math.max(...left.map((s) => s.snow)), falls = rain >= LEAST_RAIN || snow >= LEAST_SNOW;
  return { source: 'hrrr', start: points[0].at, end: points.at(-1)!.at, points: points.map(({ at, degrees }) => ({ at, degrees })), extremes,
    bars: falls ? left.filter((s) => s.rain >= LEAST_RAIN || s.snow >= LEAST_SNOW).map((s) => ({ start: Math.max(s.start, points[0].at), end: Math.min(s.end, points.at(-1)!.at), part: Math.max(0.1, Math.min(1, Math.max(s.rain / 0.5, s.snow / 4))) })) : [],
    most: falls ? { rain, snow } : null };
}

/** The line from the source of the figures: the Weather Service's hours, else HRRR. Null when the figures are only what the month is usually like, or nothing is left. */
export function curveFor([tonight, tomorrow]: Column[], nws: Forecast | null, hrrr: PointForecast | null, now: number): Curve | null {
  if (tonight.source === 'typical' && tomorrow.source === 'typical') return null;
  const own = tonight.source === 'nws' || (tonight.source === 'typical' && tomorrow.source === 'nws');
  return (own && nws ? fromHours(nws, now) : null) ?? (hrrr && fromSteps(hrrr, now));
}
