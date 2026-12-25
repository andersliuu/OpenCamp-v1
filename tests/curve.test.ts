// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { curveFor, halfDays } from '../src/curve.ts';
import type { HalfDay, PointForecast, Spell } from '../src/hrrr.ts';
import { forecast, withHours, type Forecast } from '../src/online.ts';
import { drawCurve } from '../src/ui/curve.ts';
import { createLiveInfo } from '../src/ui/liveInfo.ts';
import { createGlance, tagFor, type LiveState } from '../src/ui/glance.ts';
import { columns } from '../src/weather.ts';

const HOUR = 3_600_000, NOON = Date.parse('2026-12-13T12:00:00-08:00');
const iso = (at: number) => new Date(at).toISOString();
/** 12-hour periods from 6 AM on the day of `noon`, with these highs and lows, and hours that run between them. */
function nws(noon: number, highs: number[], lows: number[], chance = 0): Forecast {
  const morning = noon - 6 * HOUR;
  const periods = highs.flatMap((high, i) => [
    { start: iso(morning + i * 24 * HOUR), end: iso(morning + (i * 24 + 12) * HOUR), day: true, temperature: high, wind: '5 mph W', rain: 0, sky: 'Sunny' },
    { start: iso(morning + (i * 24 + 12) * HOUR), end: iso(morning + (i * 24 + 24) * HOUR), day: false, temperature: lows[i], wind: '5 mph W', rain: 0, sky: 'Clear' }]);
  // Coldest at 5 AM, warmest at 3 PM.
  const degrees = Array.from({ length: 49 }, (_, i) => { const hour = (12 + i) % 24, day = Math.floor((12 + i) / 24), cold = lows[Math.max(0, hour < 15 ? day - 1 : day)], warm = highs[day]; const part = (1 - Math.cos((((hour + 24 - 5) % 24) / (hour >= 5 && hour <= 15 ? 10 : 14) + (hour >= 5 && hour <= 15 ? 0 : 1 - 10 / 14)) * Math.PI)) / 2; return Math.round(cold + (warm - cold) * part); });
  return { updated: iso(noon), fetched: noon, periods, hours: { start: noon, degrees, chance: degrees.map(() => chance) } };
}
const spell = (start: number, low: number, high: number, more: Partial<Spell> = {}): Spell => ({ start, end: start + 3 * HOUR, low, high, wind: 5, from: 270, gust: 9, rain: 0, snow: 0, cloud: 0, sky: 0, smoke: 0, ...more });
function hrrr(more: Partial<Spell> = {}): PointForecast {
  const temps = [[50, 55], [44, 52], [36, 44], [33, 36], [30, 33], [28, 31], [30, 40], [42, 50], [52, 58], [47, 57], [40, 47], [36, 40], [34, 36], [31, 34], [33, 44], [46, 54]];
  const steps = temps.map(([low, high], i) => spell(NOON + i * 3 * HOUR, low, high, more));
  const half = (kind: 'night' | 'day', from: number, to: number, low: number, high: number): HalfDay => ({ ...spell(NOON + from * HOUR, low, high), end: NOON + to * HOUR, kind, since: NOON + from * HOUR });
  return { model: 'HRRR', run: NOON, ground: 4000, steps, halves: [half('night', 6, 18, 28, 47), half('day', 18, 30, 30, 58), half('night', 30, 42, 31, 47)] };
}
const curve = (n: Forecast | null, h: PointForecast | null, now = NOON) => curveFor(columns(h, n, now), n, h, now);

test('the line is the Weather Service\'s hours when the figures are, with the same lows and highs', () => {
  const found = curve(nws(NOON, [50, 45, 47], [24, 26, 30]), hrrr())!;
  expect(found.source).toBe('nws');
  expect(found.end - found.start).toBe(48 * HOUR);
  expect(found.extremes.map((e) => [e.night, e.said])).toEqual([[false, 50], [true, 24], [false, 45], [true, 26]]);
  expect(columns(hrrr(), nws(NOON, [50, 45, 47], [24, 26, 30]), NOON).map((c) => c.source === 'nws' && c.period.temperature)).toEqual([24, 45]);
});

test('without its hours, or without the Weather Service, it is HRRR\'s 3-hour steps, down to each low and up to each high', () => {
  const none = { ...nws(NOON, [50, 45, 47], [24, 26, 30]), hours: undefined };
  for (const n of [none, null]) {
    const found = curve(n, hrrr())!;
    expect(found.source).toBe('hrrr');
    expect(found.extremes.map((e) => [e.night, e.said])).toEqual([[true, 28], [false, 58], [true, 31]]);
    for (const e of found.extremes) expect(found.points.find((p) => p.at === e.at)!.degrees).toBe(e.said);
  }
});

test('typical temperatures have no line, and neither has a forecast whose hours have passed', () => {
  expect(curve(null, null)).toBeNull();
  expect(curve(null, hrrr(), NOON + 60 * HOUR)).toBeNull();
  expect(curve(nws(NOON, [50, 45, 47], [24, 26, 30]), null, NOON + 40 * HOUR)).toBeNull(); // 8 hours left
});

test('a low or high at the very start or end is not marked: the line may only be passing', () => {
  const at4am = NOON + 17 * HOUR, found = curve(nws(NOON, [50, 45, 47], [24, 26, 30]), null, at4am)!;
  expect(found.extremes.every((e) => e.at > found.points[0].at && e.at < found.points.at(-1)!.at)).toBe(true);
});

test.each([['winter', '2026-12-13T12:00:00-08:00'], ['summer', '2026-07-13T12:00:00-07:00'], ['the night the clocks go back', '2026-10-31T12:00:00-07:00']])('nights run from 6 PM to 6 AM Pacific in %s', (_, noon) => {
  const start = Date.parse(noon), hour = (at: number) => new Date(at).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric' });
  const nights = halfDays(start, start + 48 * HOUR).filter((h) => h.night);
  expect(nights.map((n) => [hour(n.start), hour(n.end)])).toEqual([['6 PM', '6 AM'], ['6 PM', '6 AM']]);
});

test('amber: the line at 32°F shows within 8 degrees of it, and what is below is drawn in amber', () => {
  const picture = (lows: number[], highs = [50, 45, 47]) => drawCurve(curve(nws(NOON, highs, lows), null)!, 360, NOON);
  const cold = picture([24, 26, 30]);
  expect(cold.querySelector('.freezing')).toBeTruthy();
  expect([...cold.querySelectorAll('circle')].map((c) => c.getAttribute('class'))).toEqual(['', 'cold', '', 'cold']);
  // The amber copy of the line is cut off exactly at 32°F.
  const top = Number(cold.querySelector('clipPath rect')!.getAttribute('y')), level = Number(/M0 ([\d.]+)/.exec(cold.querySelector('.freezing')!.getAttribute('d')!)![1]);
  expect(top).toBeCloseTo(level, 1);
  expect(picture([40, 41, 41]).querySelector('.freezing')).toBeTruthy();
  expect(picture([42, 43, 43]).querySelector('.freezing')).toBeNull();
  expect(picture([42, 43, 43]).querySelectorAll('circle.cold')).toHaveLength(0);
});

test('it says in words what it shows, names 6 AM and 6 PM, and the second morning\'s day; nothing leaves a narrow picture', () => {
  const summer = Date.parse('2026-07-13T12:00:00-07:00');
  for (const [now, day] of [[NOON, 'Tue'], [summer, 'Wed']] as const) for (const width of [280, 360]) {
    const picture = drawCurve(curve(nws(now, [50, 45, 47], [24, 26, 30]), null, now)!, width, now);
    expect(picture.getAttribute('aria-label')).toBe('Temperatures for the next 48 hours: high 50°F at 3 PM today, low 24°F at 4 AM tomorrow, high 45°F at 3 PM tomorrow, low 26°F at 4 AM ' + (day === 'Tue' ? 'Tuesday' : 'Wednesday') + '. Part of the line is below freezing.');
    expect([...picture.querySelectorAll('.ticks text:not(.cold)')].map((t) => t.textContent)).toEqual(['6 PM', '6 AM', '6 PM', `${day} 6 AM`]);
    for (const text of picture.querySelectorAll('.ticks text:not(.cold)')) expect(Number(text.getAttribute('x')) + text.textContent!.length * 7.3).toBeLessThanOrEqual(width + 1);
  }
});

test('rain bars: the chance from 15% up, or HRRR\'s amounts; none on a dry day', () => {
  expect(curve(nws(NOON, [50, 45, 47], [24, 26, 30], 10), null)!.bars).toEqual([]);
  expect(curve(nws(NOON, [50, 45, 47], [24, 26, 30], 40), null)!).toMatchObject({ most: { chance: 40 } });
  expect(curve(null, hrrr())!.bars).toEqual([]);
  const wet = curve(null, hrrr({ rain: 0.25 }))!;
  expect(wet.most).toEqual({ rain: 0.25, snow: 0 });
  expect(wet.bars.every((b) => b.part === 0.5 && b.start >= wet.start && b.end <= wet.end)).toBe(true);
});

// The hours are a third question to the Weather Service.
const PLACE: [number, number] = [-118.5, 36.1];
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const hourly = Array.from({ length: 60 }, (_, i) => ({ startTime: iso(NOON + (i - 2) * HOUR), endTime: iso(NOON + (i - 1) * HOUR), temperature: 40 + (i % 5), probabilityOfPrecipitation: { value: i % 2 ? 5 : null } }));
let hoursAnswer = () => reply({ properties: { periods: hourly } });
const online = vi.fn(async (url: string) => (url.includes('/points/') ? reply({ properties: { forecast: 'https://api.weather.gov/f', forecastHourly: 'https://api.weather.gov/h' } })
  : url.endsWith('/h') ? hoursAnswer() : url.endsWith('/f') ? reply({ properties: { updateTime: iso(NOON), periods: nws(NOON, [50, 45, 47], [24, 26, 30]).periods.map((p) => ({ startTime: p.start, endTime: p.end, isDaytime: p.day, temperature: p.temperature, windSpeed: '5 mph', windDirection: 'W', shortForecast: 'Clear' })) } }) : reply({}, 500)));
beforeEach(() => { localStorage.clear(); online.mockClear(); vi.stubGlobal('fetch', online); hoursAnswer = () => reply({ properties: { periods: hourly } }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('48 hours are kept with the saved forecast and not asked for again; a gap in them, or an error, gives none', async () => {
  const signal = new AbortController().signal, first = (await forecast(PLACE, signal, NOON))!;
  const full = (await withHours(PLACE, first, signal, NOON))!;
  expect(full.hours).toMatchObject({ start: NOON, degrees: { length: 49 } });
  online.mockClear();
  const again = (await forecast(PLACE, signal, NOON + HOUR / 2))!;
  expect(await withHours(PLACE, again, signal, NOON + HOUR / 2)).toEqual(full);
  expect(online).not.toHaveBeenCalled();
  for (const bad of [() => reply({}, 500), () => reply({ properties: { periods: hourly.filter((_, i) => i !== 20) } })]) { hoursAnswer = bad; expect(await withHours(PLACE, first, signal, NOON)).toBeNull(); }
  expect(await withHours(PLACE, { ...first, hourly: undefined }, signal, NOON)).toBeNull();
});

test.each([[true, 'nws'], [false, 'hrrr']])('in the overview: hours that come (%s) are drawn, and until then nothing that would change', async (comes) => {
  vi.useFakeTimers({ now: NOON, toFake: ['Date'] });
  let answer!: () => void;
  const wait = new Promise<void>((r) => { answer = r; });
  const good = hoursAnswer;
  online.mockImplementation(async (url: string) => { if (url.endsWith('/h')) { await wait; return comes ? good() : reply({}, 500); } return url.includes('/points/') ? reply({ properties: { forecast: 'https://api.weather.gov/f', forecastHourly: 'https://api.weather.gov/h' } }) : url.endsWith('/f') ? reply({ properties: { updateTime: iso(NOON), periods: nws(NOON, [50, 45, 47], [24, 26, 30]).periods.map((p) => ({ startTime: p.start, endTime: p.end, isDaytime: p.day, temperature: p.temperature, windSpeed: '5 mph', windDirection: 'W', shortForecast: 'Clear' })) } }) : reply({}, 500); });
  const glance = createGlance(PLACE, []), file = { at: () => hrrr() } as never;
  const states: LiveState[] = [];
  createLiveInfo(PLACE, new AbortController().signal, undefined, [], { ready: Promise.resolve(), current: () => file, onNew: () => {} }, (state) => { states.push(state); glance.update(state); });
  await vi.waitFor(() => expect(glance.node.querySelector('.figures')!.textContent).toContain('24°'));
  expect(glance.node.querySelector('svg.curve')).toBeNull();
  expect(glance.node.querySelector('.chart')!.textContent).toContain('Loading the hours');
  answer();
  await vi.waitFor(() => expect(glance.node.querySelector('svg.curve')).toBeTruthy());
  expect(glance.node.textContent!.includes('so this line is from the NOAA HRRR forecast from 12 PM today')).toBe(!comes);
  expect(states.at(-1)!.hoursComing).toBe(false);
});

test('the figures: tonight, tomorrow, wind and elevation, warnings as a tag and a sentence, and a line for each half day', () => {
  const glance = createGlance(PLACE, []);
  glance.update({ nws: nws(NOON, [50, 45, 47], [24, 26, 30]), hrrr: null, feet: 4783, measured: true, loading: false, hoursComing: false, now: NOON, notes: 'A note.', age: ['NWS forecast'].map((t) => document.createTextNode(t)) });
  expect([...glance.node.querySelectorAll('.figures > div')].map((d) => d.textContent!.replace(/ +/g, ' ').trim())).toEqual(['Tonight 24° low', 'Tomorrow 45° high', 'Wind 5 mph W', 'Elevation 4,780 ft']);
  expect(glance.node.querySelector('.alert')!.textContent).toBe('Frost Below freezing tonight, 24°F');
  expect(glance.node.textContent).toContain('Tomorrow: sunny, wind 5 mph W, 0% chance of rain or snow.');
  expect(glance.node.textContent).toContain('NWS forecast');
});

test('only typical temperatures: marked as such, with no wind and no line', () => {
  const stations: [number, number, number, string, number[], number[]][] = [[-118.4, 36.2, 4100, 'Test', Array(12).fill(21), Array(12).fill(53)]];
  const glance = createGlance(PLACE, stations);
  glance.update({ nws: null, hrrr: null, feet: null, measured: true, loading: false, hoursComing: false, now: NOON, notes: '', age: [] });
  expect(glance.node.textContent).toContain('Typical for December, not a forecast');
  expect([...glance.node.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['Nights', 'Days', 'Elevation']);
  expect(glance.node.querySelector<HTMLElement>('.chart')!.hidden).toBe(true);
});

test('every kind of warning has its own tag', () => {
  expect(['Below freezing tonight (24°F)', 'Thunderstorms today', 'Gusts up to 40 mph tonight', 'Wind up to 40 mph tonight', 'Icy rain tonight', 'Snow tomorrow', 'Heavy rain today', 'Very thick smoke tonight'].map(tagFor)).toEqual(['Frost', 'Storm', 'Wind', 'Wind', 'Ice', 'Snow', 'Rain', 'Smoke']);
});

test('an old HRRR file: the title and the words say how many hours are left, its age stands out, and too little is said to be too little', () => {
  const none = { ...nws(NOON, [50, 45, 47], [24, 26, 30]), hours: undefined }, glance = createGlance(PLACE, []);
  const at = (hours: number, n: Forecast | null) => glance.update({ nws: n && { ...n, fetched: NOON + hours * HOUR }, hrrr: hrrr(), feet: null, measured: true, loading: false, hoursComing: false, now: NOON + hours * HOUR, notes: '', age: [] });
  const chart = glance.node.querySelector('.chart')!;
  at(27, none);
  expect(chart.querySelector('.label')!.textContent).toBe('Next 20 hours');
  expect(chart.querySelector('svg')!.getAttribute('aria-label')).toMatch(/^Temperatures for the next 20 hours: .*\d+°F at/);
  expect(chart.querySelector('.ended')!.textContent).toContain('NOAA HRRR forecast from 12 PM yesterday, 27 hours old');
  at(42, none);
  expect(chart.textContent).toContain('Too little is left of the saved forecast to draw.');
  expect(chart.querySelector('svg')).toBeNull();
});
