// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FREEZING, HEAVY, Hrrr, LIGHTNING, RAIN, SNOW, type PointForecast } from '../src/hrrr.ts';
import type { Forecast, Period } from '../src/online.ts';
import { coming, createLiveInfo, weather } from '../src/ui/liveInfo.ts';
import { columns, heightNote, valleyNote, hrrrAge, smokeWords, span, warnings, wet } from '../src/weather.ts';
import { GRID, pack, type Values } from './forecastFile.ts';

const RUN = '2026-12-22T12:00Z', HOUR = 3_600_000; // 4 AM in California
const at = (local: string) => Date.parse(`2026-12-${local}:00-08:00`);
const PLACE: [number, number] = [GRID.lng, GRID.lat];
const made = async (half: (kind: 'night' | 'day', k: number) => Partial<Values> = () => ({}), step: (k: number) => Partial<Values> = () => ({}), run = RUN): Promise<PointForecast> => (await Hrrr.read(pack(run, { half, step }))).at(PLACE)!;
const period = (start: string, day: boolean, temperature: number, rain: number | null = null, sky = 'Clear'): Period => ({ start: `2026-12-${start}:00-08:00`, end: new Date(at(start) + 12 * HOUR).toISOString(), day, temperature, wind: '5 to 10 mph W', rain, sky });
const NWS: Forecast = { updated: '2026-12-22T20:00:00Z', fetched: at('22T12:00'), periods: [period('22T06:00', true, 51), period('22T18:00', false, 21, 10), period('23T06:00', true, 52, 60), period('23T18:00', false, 23), period('24T06:00', true, 54), period('24T18:00', false, 25), period('25T06:00', true, 56)] };
const text = (nodes: HTMLElement[]) => nodes.map((n) => n.textContent).join('|');
const sources = (h: PointForecast | null, nws: Forecast | null, now: number) => columns(h, nws, now).map((c) => `${c.when}: ${c.source}`);

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('HRRR answers for the hours it covers, then the Weather Service, then the typical month; each column whole from one source', async () => {
  const h = await made();
  expect(sources(h, NWS, at('22T06:30'))).toEqual(['Tonight: hrrr', 'Tomorrow: hrrr']);
  expect(sources(h, null, at('23T02:00'))).toEqual(['Tonight: hrrr', 'Today: hrrr']); // after midnight
  expect(sources(h, NWS, at('23T06:30'))).toEqual(['Tonight: nws', 'Tomorrow: nws']); // its last night has passed, and the next is not whole
  expect(sources(h, null, at('23T06:30'))).toEqual(['Tonight: typical', 'Tomorrow: typical']);
  // The 10 AM run ends at 10 AM two days later: a second night, without the day after it.
  const later = await made(undefined, undefined, '2026-12-22T18:00Z');
  expect(sources(later, NWS, at('23T07:00'))).toEqual(['Tonight: hrrr', 'Tomorrow: nws']);
  expect(sources(later, null, at('23T07:00'))).toEqual(['Tonight: hrrr', 'Tomorrow: typical']);
  expect(sources(null, NWS, at('22T12:00'))).toEqual(['Tonight: nws', 'Tomorrow: nws']);
});

test('a night that had begun counts only from the hours the run covers', async () => {
  const h = await made(undefined, undefined, '2026-12-22T06:00Z'); // 10 PM on the 21st
  expect(h.halves[0]).toMatchObject({ kind: 'night', since: at('21T22:00') });
  expect(sources(h, null, at('22T00:30'))).toEqual(['Tonight: hrrr', 'Today: hrrr']);
  expect(sources(h, null, at('21T21:00'))[0]).toBe('Tonight: typical'); // 9 PM: the hours up to 10 are missing
});

test('the chance of rain is the Weather Service\'s, beside HRRR\'s amount and named; without it, only the amount', async () => {
  const h = await made((kind) => (kind === 'day' ? { rain: 0.25, sky: RAIN } : { rain: 0.004, low: 40 }));
  const both = weather(NWS, at('22T12:00'), [], PLACE, h);
  expect(text(both)).toMatch(/^Tonight 40°F low 5, gusts 9 mph S 10%Tomorrow 50°F high 5, gusts 9 mph S 0\.25 in rain, 60% chance\|NOAA HRRR forecast from 4 AM today\. Chance of rain: NWS\. $/);
  const alone = weather(null, at('22T12:00'), [], PLACE, h);
  expect(text(alone)).toMatch(/0\.25 in rain\|NOAA HRRR forecast from 4 AM today $/);
  expect(text(alone)).not.toContain('%');
  expect(text(alone)).not.toMatch(/0\.00|0 in/);
});

test('when the columns come from two sources, each says which', async () => {
  const later = await made(undefined, undefined, '2026-12-22T18:00Z');
  const stations: [number, number, number, string, number[], number[]][] = [[-122, 21, 4102, 'Somewhere', Array(12).fill(20), Array(12).fill(53)]];
  expect(text(weather(NWS, at('23T07:00'), stations, PLACE, later))).toMatch(/\|Tonight: NOAA HRRR forecast from 10 AM yesterday, 21 hours old Tomorrow: NWS forecast from 1 day ago $/);
  const typical = text(weather(null, at('23T07:00'), stations, PLACE, later));
  expect(typical).toMatch(/Tomorrow *53°F highTypical for December, not a forecast\|Tonight: NOAA HRRR.*Tomorrow: Averages for 1991–2020 at Somewhere/);
});

test('the age is always there, stands out after 12 hours, and a forecast whose hours have passed is not shown', async () => {
  const h = await made();
  expect(hrrrAge(h, at('22T15:59'))).toEqual({ text: 'NOAA HRRR forecast from 4 AM today', old: false });
  expect(hrrrAge(h, at('22T17:00'))).toEqual({ text: 'NOAA HRRR forecast from 4 AM today, 13 hours old', old: true });
  expect(hrrrAge(h, at('23T17:00')).text).toBe('NOAA HRRR forecast from 4 AM yesterday, 37 hours old');
  expect(hrrrAge(h, at('25T17:00')).text).toBe('NOAA HRRR forecast from 4 AM Dec 22, 85 hours old');
  expect(weather(null, at('22T17:00'), [], PLACE, h)[1].querySelector('.ended')).not.toBeNull();
  expect(weather(null, at('22T12:00'), [], PLACE, h)[1].querySelector('.ended')).toBeNull();
  const passed = at('25T05:00');
  expect(text(weather(null, passed, [], PLACE, h))).toMatch(/^Forecast unavailable/);
  expect(coming(h, passed)).toBeNull();
});

test('only what would change where you camp gets the line above', async () => {
  const say = async (half: (kind: 'night' | 'day') => Partial<Values>, step?: (k: number) => Partial<Values>, now = at('22T19:00')) => { const h = await made(half, step); return warnings(columns(h, null, now), h, now); };
  expect(await say(() => ({ low: 32, gust: 34, snow: 0, rain: 0.2, sky: RAIN, smoke: 55 }))).toEqual([]);
  expect(await say((k) => (k === 'night' ? { low: 24, gust: 52, wind: 20 } : { low: 20, gust: 40, wind: 20 }))).toEqual(['Gusts up to 52 mph tonight and tomorrow', 'Below freezing tonight (24°F)']);
  expect(await say((k) => (k === 'day' ? { snow: 3, rain: 0.3, sky: SNOW, smoke: 130 } : {}))).toEqual(['Snow tomorrow', 'Very thick smoke tomorrow']);
  expect(await say((k) => (k === 'night' ? { rain: 0.9, sky: RAIN | LIGHTNING | HEAVY } : { rain: 0.1, sky: FREEZING }))).toEqual(['Thunderstorms tonight', 'Icy rain tomorrow', 'Heavy rain tonight']);
  expect(await say(() => ({ sky: LIGHTNING }))).toEqual([]); // lightning without rain is not called a storm
  expect(await say(() => ({}), (k) => (k === 3 ? { gust: 61, wind: 30 } : {}), at('22T12:00'))).toEqual(['Gusts up to 61 mph today']); // 1 to 4 PM, before tonight begins
  expect(await say(() => ({}), (k) => (k === 0 ? { gust: 61, wind: 30 } : {}), at('22T12:00'))).toEqual([]); // this morning has passed
});

test('the Weather Service\'s own words can warn too, but not when they only speak of a chance', () => {
  const say = (sky: string, temperature = 40) => warnings(columns(null, { ...NWS, periods: [period('22T18:00', false, temperature, 50, sky), period('23T06:00', true, 50)] }, at('22T12:00')), null, at('22T12:00'));
  expect(say('Snow')).toEqual(['Snow tonight']);
  expect(say('Mostly Cloudy then Slight Chance Snow Showers')).toEqual([]);
  expect(say('Showers And Thunderstorms', 30)).toEqual(['Thunderstorms tonight', 'Below freezing tonight (30°F)']);
});

test('the next 48 hours: a row for each 3 hours still to come, by day, with words for every picture', async () => {
  const h = await made(undefined, (k) => (k === 5 ? { rain: 0.3, sky: RAIN, smoke: 40 } : { low: 30 + k, high: 30 + k, gust: 5 }));
  const list = coming(h, at('22T12:00'))!;
  expect(list.open).toBe(false);
  expect(list.querySelector('summary')!.textContent).toBe('Next 48 hours to 4 AM Thursday');
  expect([...list.querySelectorAll('.day')].map((d) => d.textContent)).toEqual(['Today', 'Tomorrow', 'Thursday']);
  const rows = [...list.querySelectorAll('tbody tr')].filter((r) => !r.querySelector('.day'));
  expect(rows).toHaveLength(14); // 4–7 AM and 7–10 AM have passed
  expect(rows[0].textContent).toBe('10 AM–1 PM32°From the S, 5');
  expect(rows[3].textContent).toBe('7–10 PM40–50°From the S, 5, gust 90.30 in rainsmoky, 40 µg/m³');
  expect(rows.every((r) => r.querySelector('th[scope=row]') && r.querySelector('[role=img][aria-label]'))).toBe(true);
});

test('words for amounts, smoke, hours and height', () => {
  expect([wet({ rain: 0.009, snow: 0, sky: RAIN }), wet({ rain: 0.05, snow: 0, sky: RAIN }), wet({ rain: 1.234, snow: 0, sky: RAIN }), wet({ rain: 0.4, snow: 2.34, sky: SNOW | RAIN }), wet({ rain: 0.4, snow: 12.3, sky: SNOW })])
    .toEqual(['', '0.05 in rain', '1.2 in rain', '2.3 in snow and rain', '12 in snow']);
  expect([5, 12, 40, 60, 300].map(smokeWords)).toEqual(['', 'light smoke, 12 µg/m³', 'smoky, 40 µg/m³', 'thick smoke, 60 µg/m³', 'very thick smoke, 300 µg/m³']);
  expect(span(at('22T22:00'), at('23T01:00'))).toBe('10 PM–1 AM');
  expect([heightNote(9000, 7600), heightNote(4000, 5600), heightNote(5000, 4000), heightNote(null, 100)])
    .toEqual(['The forecast is for ground 1,400 ft lower. Expect it colder here.', 'The forecast is for ground 1,600 ft higher. Expect it warmer here.', '', '']);
});

test('offline at a place never opened before, the panel has a full forecast; a late answer from the Weather Service leaves an open list open', async () => {
  vi.useFakeTimers({ now: at('22T12:00'), toFake: ['Date'] });
  localStorage.clear();
  let answer: (r: Response) => void = () => {};
  vi.stubGlobal('fetch', vi.fn((url: string) => (url.includes('/points/') ? new Promise<Response>((resolve) => { answer = resolve; }) : url.includes('/grid') ? Promise.resolve(Response.json({ properties: { updateTime: '2026-12-22T20:00:00Z', periods: NWS.periods.map((p) => ({ startTime: p.start, endTime: p.end, isDaytime: p.day, temperature: p.temperature, windSpeed: '5 mph', windDirection: 'W', probabilityOfPrecipitation: { value: p.rain }, shortForecast: 'Clear' })) } })) : Promise.reject(new TypeError('Failed to fetch')))));
  const file = await Hrrr.read(pack(RUN, { half: () => ({ low: 40 }) }));
  const live = createLiveInfo(PLACE, new AbortController().signal, { name: 'A', lists: [], note: '', lngLat: PLACE, url: '', found: 'pin', elevation: 8000 }, [], { ready: Promise.resolve(), current: () => file, onNew: () => {} });
  expect(live.textContent).toMatch(/^Weather and elevationTonight 40°F low.*Tomorrow 50°F high.*Elevation 8,000 ftThe forecast is for ground 4,700 ft lower\. Expect it colder here\.NOAA HRRR forecast from 4 AM today Next 48 hours/);
  live.querySelector('details')!.open = true;
  const row = live.querySelector('tbody tr');
  answer(Response.json({ properties: { forecast: 'https://api.weather.gov/grid' } }));
  await vi.waitFor(() => expect(live.textContent).toContain('10%'));
  expect(live.querySelector('details')!.open).toBe(true);
  expect(live.querySelector('tbody tr')).toBe(row);
});

beforeEach(() => localStorage.clear());

test('mountain valleys: said from 4,000 ft, where the model was too warm at night', () => {
  expect(valleyNote(3999)).toBe('');
  expect(valleyNote(6200)).toBe('Mountain valleys can be 10°F or more colder at night than this.');
});

test('in summer, the hour before 6 PM counts for the warnings too', async () => {
  // Steps run from 5 to 8 PM then, and the night starts at 6.
  const summer = await made(() => ({}), (k) => (k === 4 ? { gust: 55, wind: 20, rain: 0.4, sky: RAIN | LIGHTNING } : {}), '2026-08-10T12:00Z');
  const now = Date.parse('2026-08-10T15:00:00-07:00');
  expect(warnings(columns(summer, null, now), summer, now)).toEqual(['Thunderstorms today', 'Gusts up to 55 mph today']);
});

test('from the Weather Service, a chance of something is no warning, and strong wind is', () => {
  const said = (sky: string, wind = '5 to 10 mph W') => { const nws = { ...NWS, periods: NWS.periods.map((p) => ({ ...p, temperature: 50, sky, wind })) }; return warnings(columns(null, nws, at('22T20:00')), null, at('22T20:00')); };
  for (const maybe of ['Slight Chance Showers And Thunderstorms', 'Chance Rain And Snow', 'Isolated Thunderstorms', 'Cloudy then Chance Snow']) expect(said(maybe)).toEqual([]);
  expect(said('Chance Rain then Snow')).toEqual(['Snow tonight and tomorrow']);
  expect(said('Showers And Thunderstorms')).toEqual(['Thunderstorms tonight and tomorrow']);
  expect(said('Clear', '40 to 50 mph W')).toEqual(['Wind up to 50 mph tonight and tomorrow']);
});

test('an old chance of rain is not put beside a new forecast', async () => {
  const hrrr = await made(), now = at('22T20:00');
  const chances = (fetched: number) => columns(hrrr, { ...NWS, fetched }, now).map((c) => c.source === 'hrrr' && c.chance);
  expect(chances(now - 2 * HOUR)).toEqual([10, 60]);
  expect(chances(now - 13 * HOUR)).toEqual([null, null]);
});

test('a panel left open overnight moves on to the next night by itself', async () => {
  vi.useFakeTimers({ now: at('22T20:00') });
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
  try {
    const file = await Hrrr.read(pack('2026-12-22T18:00Z', { half: (kind, n) => (kind === 'night' ? { low: n > 1 ? 12 : 30 } : {}) }));
    const stop = new AbortController();
    const live = createLiveInfo(PLACE, stop.signal, undefined, [], { ready: Promise.resolve(), current: () => file, onNew: () => {} });
    await vi.advanceTimersByTimeAsync(5000);
    expect(live.textContent).toContain('Below freezing tonight (30°F)');
    vi.setSystemTime(at('23T08:00'));
    document.dispatchEvent(new Event('visibilitychange')); // the phone wakes
    expect(live.textContent).toContain('Below freezing tonight (12°F)');
    expect(live.textContent).toContain('22 hours old');
    stop.abort();
    await vi.advanceTimersByTimeAsync(20_000); // the 15 seconds that a request may take are over
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
