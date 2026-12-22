import { FREEZING, HEAVY, ICE, LIGHTNING, RAIN, SNOW, type HalfDay, type PointForecast, type Spell } from './hrrr.ts';
import { nextNightAndDay, type Forecast, type Period } from './online.ts';

// Which source answers for tonight and for tomorrow, and what is worth a warning. No page here: see ui/liveInfo.ts.

const HOUR = 3_600_000;
export const ZONE = 'America/Los_Angeles'; // nights and days are California's, wherever the device thinks it is

/** Where a warning starts. The sources are in docs/data-notes.md. */
export const WARN = { gust: 35, freezing: 32, snow: 0.1, smoke: 55.5 }; // mph, °F, inches, µg/m³
const HAZE = 10, SMOKY = 35.5, VERY_THICK = 125.5;
const FRESH_NWS = 12 * HOUR; // an older answer from the Weather Service gives way to HRRR
export const LEAST_RAIN = 0.01, LEAST_SNOW = 0.1; // inches; less than this says nothing

/** One column of the panel. All of it comes from one source. */
export type Column = { night: boolean; when: string } & ({ source: 'hrrr'; half: HalfDay } | { source: 'nws'; period: Period } | { source: 'typical' });

/** 0 to 23 */
export const pacificHour = (at: number) => Number(new Date(at).toLocaleString('en-US', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' }));
const pacificDate = (at: number) => new Date(at).toLocaleDateString('sv', { timeZone: ZONE });

/** Whether the Weather Service gives tonight and tomorrow. Its lows were closer than HRRR's, most of all in the mountains: see docs/data-notes.md. */
export const answers = (nws: Forecast | null | undefined, now: number) => !!nws && now - nws.fetched <= FRESH_NWS && !!nextNightAndDay(nws, now);

/** The Weather Service, else HRRR for the hours that matter, else an older answer from the Weather Service, else what the month is usually like. */
export function columns(hrrr: PointForecast | null, nws: Forecast | null, now: number): [Column, Column] {
  if (answers(nws, now)) hrrr = null;
  // The night in progress or the next one, and the day after it.
  const night = hrrr?.halves.find((h) => h.kind === 'night' && h.end > now && h.start - now <= 13 * HOUR && h.since <= Math.max(now, h.start));
  const nextDay = night ?? hrrr?.halves.find((h) => h.kind === 'day' && h.start > now && h.start - now <= 24 * HOUR); // a day whose night is not covered
  const morning = night ? night.end : nextDay?.start;
  const day = hrrr?.halves.find((h) => h.kind === 'day' && h.start === morning);
  const other = nws && nextNightAndDay(nws, now);
  // The day after the night. After midnight, that is today.
  const started = day?.start ?? (other ? Date.parse(other[1].start) : morning ?? (pacificHour(now) < 6 ? now : now + 24 * HOUR));
  const dayWord = pacificDate(started) === pacificDate(now) ? 'Today' : 'Tomorrow';
  const column = (half: HalfDay | undefined, period: Period | undefined, isNight: boolean): Column => {
    const when = isNight ? 'Tonight' : dayWord;
    if (half) return { night: isNight, when, source: 'hrrr', half };
    return period ? { night: isNight, when, source: 'nws', period } : { night: isNight, when, source: 'typical' };
  };
  return [column(night, other?.[0], true), column(day, other?.[1], false)];
}

/** Rain or snow in words, or nothing below the least that counts. */
export function wet({ rain, snow, sky }: Pick<Spell, 'rain' | 'snow' | 'sky'>): string {
  const inches = (n: number, digits: number) => `${n.toFixed(n >= 1 && digits === 2 ? 1 : digits)} in`;
  if (snow >= LEAST_SNOW) return `${inches(snow, snow >= 3 ? 0 : 1)} snow${rain >= LEAST_RAIN && sky & RAIN ? ' and rain' : ''}`;
  if (rain < LEAST_RAIN) return '';
  return `${inches(rain, 2)} ${sky & (FREEZING | ICE) ? 'icy rain' : 'rain'}`;
}

/** Smoke in words with its amount near the ground. Not an AQI, which is a 24-hour measure. */
export function smokeWords(smoke: number): string {
  if (smoke < HAZE) return '';
  return `${smoke < SMOKY ? 'light smoke' : smoke < WARN.smoke ? 'smoky' : smoke < VERY_THICK ? 'thick smoke' : 'very thick smoke'}, ${smoke} µg/m³`;
}

/** What the sky looks like, in the Weather Service's words, which skyIcon() knows how to draw. */
export function skyWords({ rain, snow, cloud, sky }: Spell, day: boolean): string {
  if (rain >= LEAST_RAIN && sky & LIGHTNING) return 'Thunderstorms';
  if (rain >= LEAST_RAIN && sky & (FREEZING | ICE)) return 'Freezing rain';
  if (snow >= LEAST_SNOW || (rain >= LEAST_RAIN && sky & SNOW && !(sky & RAIN))) return 'Snow';
  if (rain >= LEAST_RAIN) return 'Rain';
  return cloud >= 70 ? 'Cloudy' : cloud >= 30 ? 'Partly cloudy' : day ? 'Sunny' : 'Clear';
}

interface Stretch { when: string; low: number | null; gust: number; wind?: number; snow: number; rain: number; sky: number; smoke: number }

/** Things that change where you would camp, each with when. Empty on an ordinary night. HRRR adds today, and the gusts and smoke that the Weather Service's answer leaves out. */
export function warnings(cols: Column[], hrrr: PointForecast | null, now: number): string[] {
  const stretches: Stretch[] = [];
  const tonight = cols[0];
  // What is left of today before tonight starts.
  const starts = tonight.source === 'hrrr' ? tonight.half.start : tonight.source === 'nws' ? Date.parse(tonight.period.start) : now;
  if (starts > now) {
    for (const s of hrrr?.steps ?? []) if (s.end > now && s.start < starts) stretches.push({ when: 'today', ...s, wind: 0, low: null }); // in summer a step runs from 5 to 8 PM
  }
  for (const c of cols) {
    const when = c.when.toLowerCase();
    if (c.source === 'hrrr') stretches.push({ when, ...c.half, wind: 0, low: c.night ? c.half.low : null }); // a day can start below freezing; the night says so
    if (c.source === 'nws') {
      // Its words, unless they only speak of a chance.
      const sure = (c.period.sky ?? '').toLowerCase().split(' then ').map((part) => part.replace(/(chance|isolated).*/, '')).join(' ');
      const half = hrrr?.halves.find((h) => (h.kind === 'night') === c.night && h.start < Date.parse(c.period.end) && h.end > Date.parse(c.period.start) && h.since <= Math.max(now, h.start));
      const wind = Math.max(0, ...(c.period.wind.match(/\d+/g) ?? []).map(Number)); // it gives the wind, not the gusts
      stretches.push({ when, low: c.night ? c.period.temperature : null, gust: half?.gust ?? 0, wind, smoke: half?.smoke ?? 0, rain: 1,
        snow: /snow|blizzard/.test(sure) && !/flurr/.test(sure) ? NaN : 0, sky: (/thunder/.test(sure) ? LIGHTNING : 0) | (/heavy rain/.test(sure) ? HEAVY : 0) | (/freezing (rain|drizzle)|sleet/.test(sure) ? FREEZING : 0) });
    }
  }
  /** "tonight and tomorrow", for the stretches where it is true. */
  const list = (hit: (s: Stretch) => boolean, words: (found: Stretch[], when: string) => string) => {
    const found = stretches.filter(hit);
    return found.length ? [words(found, [...new Set(found.map((s) => s.when))].join(', ').replace(/, ([^,]*)$/, ' and $1'))] : [];
  };
  const most = (found: Stretch[], key: 'gust' | 'wind' | 'smoke') => Math.max(...found.map((s) => s[key] ?? 0));
  return [
    ...list((s) => s.rain >= LEAST_RAIN && !!(s.sky & LIGHTNING), (_, when) => `Thunderstorms ${when}`),
    ...list((s) => s.gust >= WARN.gust, (found, when) => `Gusts up to ${most(found, 'gust')} mph ${when}`),
    ...list((s) => (s.wind ?? 0) >= WARN.gust, (found, when) => `Wind up to ${most(found, 'wind')} mph ${when}`),
    ...list((s) => s.rain >= LEAST_RAIN && !!(s.sky & (FREEZING | ICE)), (_, when) => `Icy rain ${when}`),
    ...list((s) => s.snow >= WARN.snow || Number.isNaN(s.snow), (_, when) => `Snow ${when}`),
    ...list((s) => !!(s.sky & HEAVY), (_, when) => `Heavy rain ${when}`),
    ...list((s) => s.smoke >= WARN.smoke, (found, when) => `${most(found, 'smoke') >= VERY_THICK ? 'Very thick' : 'Thick'} smoke ${when}`),
    ...list((s) => s.low !== null && s.low < WARN.freezing, (found, when) => `Below freezing ${when} (${Math.min(...found.map((s) => s.low!))}°F)`),
  ];
}

/** Said when the model's ground is far from the spot's own height. It is only said: the number is not corrected. */
export function heightNote(spot: number | null, ground: number): string {
  const off = spot === null ? 0 : spot - ground;
  if (Math.abs(off) <= 1000) return '';
  return `The forecast is for ground ${(Math.round(Math.abs(off) / 100) * 100).toLocaleString('en-US')} ft ${off > 0 ? 'lower. Expect it colder here.' : 'higher. Expect it warmer here.'}`;
}

/** Cold air settles in mountain valleys at night, and neither forecast sees all of it: the week against weather stations is in docs/data-notes.md. */
export const valleyNote = (feet: number, source: 'hrrr' | 'nws') => (feet < 4000 ? '' : `Mountain valleys ${source === 'hrrr' ? 'are often' : 'can be'} 10°F or more colder at night than this.`);

/** The steps that have not passed, by day. */
export function comingSteps({ steps }: PointForecast, now: number): { day: string; steps: Spell[] }[] {
  const days: { day: string; steps: Spell[] }[] = [];
  for (const step of steps.filter((s) => s.end > now)) {
    const day = dayName(Math.max(step.start, now), now);
    if (days.at(-1)?.day !== day) days.push({ day, steps: [] });
    days.at(-1)!.steps.push(step);
  }
  return days;
}

/** "Today", "Yesterday", "Tomorrow", or "Thursday" within the week, or "Dec 18". */
export function dayName(at: number, now: number): string {
  const days = Math.round((Date.parse(pacificDate(at)) - Date.parse(pacificDate(now))) / 86_400_000);
  return ({ '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' } as Record<string, string>)[days]
    ?? new Date(at).toLocaleDateString('en-US', { timeZone: ZONE, ...(days > 0 && days < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' }) });
}

export const hourName = (at: number) => new Date(at).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric' }).replace(/\s/, ' ');

/** "4–7 PM", "10 PM–1 AM" */
export function span(start: number, end: number): string {
  const [[a, half], [b, other]] = [start, end].map((at) => hourName(at).split(' '));
  return half === other ? `${a}–${b} ${other}` : `${a} ${half}–${b} ${other}`;
}

/** "NOAA HRRR forecast from 4 AM today", and whether it is old enough to stand out. */
export function hrrrAge({ model, run }: { model: string; run: number }, now: number): { text: string; old: boolean } {
  const hours = Math.round((now - run) / HOUR), old = now - run > 12 * HOUR;
  const day = dayName(run, now);
  return { text: `NOAA ${model} forecast from ${hourName(run)} ${/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day}${old ? `, ${hours} hours old` : ''}`, old };
}
