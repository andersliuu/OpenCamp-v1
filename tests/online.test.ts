// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { elevation, forecast, nextNightAndDay } from '../src/online.ts';
import { createLiveInfo, forecastAge, weather } from '../src/ui/liveInfo.ts';

const NOON = Date.parse('2026-12-13T12:00:00-08:00'), HOUR = 3_600_000;
const signal = new AbortController().signal;
const period = (startTime: string, endTime: string, isDaytime: boolean, temperature: number) => ({ startTime, endTime, isDaytime, temperature, windSpeed: '5 to 10 mph', windDirection: 'W', probabilityOfPrecipitation: { value: isDaytime ? 20 : null }, shortForecast: isDaytime ? 'Slight Chance Rain Showers' : 'Mostly Clear' });
const PERIODS = [
  period('2026-12-13T06:00:00-08:00', '2026-12-13T18:00:00-08:00', true, 50), period('2026-12-13T18:00:00-08:00', '2026-12-14T06:00:00-08:00', false, 29),
  period('2026-12-14T06:00:00-08:00', '2026-12-14T18:00:00-08:00', true, 41), period('2026-12-14T18:00:00-08:00', '2026-12-15T06:00:00-08:00', false, 22),
  period('2026-12-15T06:00:00-08:00', '2026-12-15T18:00:00-08:00', true, 38),
];
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const online = vi.fn(async (url: string) =>
  url.includes('epqs') ? reply({ value: '6963.56' }) : url.includes('/points/') ? reply({ properties: { forecast: 'https://api.weather.gov/grid' } }) : reply({ properties: { updateTime: '2026-12-13T19:12:00+00:00', periods: PERIODS } }));

beforeEach(() => { localStorage.clear(); online.mockClear(); vi.stubGlobal('fetch', online); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('elevation is rounded feet; no data or an error is null', async () => {
  expect(await elevation([-118.5, 36.1], signal)).toBe(6964);
  for (const bad of [reply({ value: -1000000 }), reply({}), new Response('Invalid or missing input parameters.'), reply({}, 500)]) {
    online.mockResolvedValueOnce(bad);
    expect(await elevation([-118.6, 36.2], signal)).toBeNull();
  }
});

test('an elevation already received is kept: the same spot is not asked for again, and it is there when USGS is not', async () => {
  expect(await elevation([-118.5, 36.1], signal)).toBe(6964);
  const offline = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
  vi.stubGlobal('fetch', offline);
  expect(await elevation([-118.50001, 36.10001], signal)).toBe(6964); // the same 10 m
  expect(offline).not.toHaveBeenCalled();
  expect(await elevation([-118.6, 36.2], signal)).toBeNull();
  const live = createLiveInfo([-118.6, 36.2], signal);
  await vi.waitFor(() => expect(live.textContent).toContain('Elevation unavailable'));
});

test('with no forecast, or once all its days have passed, the month\'s typical low and high from the nearest station, labelled as no forecast', async () => {
  const stations: [number, number, number, string, number[], number[]][] = [
    [-118.36, 37.37, 4102, 'Bishop Airport', [22, 26, 31, 36, 44, 51, 56, 54, 47, 37, 27, 21], [54, 58, 66, 73, 82, 92, 98, 96, 88, 76, 63, 53]],
    [-117.0, 34.0, 100, 'Far Away', Array(12).fill(50), Array(12).fill(80)],
  ];
  const text = weather(null, NOON, stations, [-118.4, 37.4]).map((n) => n.textContent).join('|');
  expect(text).toMatch(/^Typical for December, not a forecastNights *21°F low *Days *53°F high\|Forecast unavailable( offline)?\. Averages for 1991–2020 at Bishop Airport, 3 mi away, at 4,102 ft\. Higher ground is colder\.$/);
  vi.useFakeTimers({ now: NOON });
  const old = (await forecast([-118.5, 36.1], signal, NOON))!;
  expect(weather(old, NOON + 80 * HOUR, stations, [-118.4, 37.4])[0].textContent).toContain('Typical for December, not a forecast');
  expect(weather(old, NOON, stations, [-118.4, 37.4])[0].textContent).not.toContain('Typical');
  expect(weather(null, NOON)[0].textContent).toMatch(/^Forecast unavailable/); // no stations loaded either
});

test('gets the forecast in two steps, then keeps it for an hour and for offline use', async () => {
  const first = (await forecast([-118.5475, 36.1208], signal, NOON))!;
  expect(online.mock.calls.map(([url]) => url)).toEqual(['https://api.weather.gov/points/36.1208,-118.5475', 'https://api.weather.gov/grid']);
  expect(first.periods[1]).toMatchObject({ temperature: 29, wind: '5 to 10 mph W', rain: null });
  await forecast([-118.5475, 36.1208], signal, NOON + HOUR / 2);
  expect(online).toHaveBeenCalledTimes(2);
  online.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect(await forecast([-118.5475, 36.1208], signal, NOON + 20 * HOUR)).toEqual(first);
});

test('the two questions share one limit of 15 seconds', async () => {
  vi.useFakeTimers({ now: NOON });
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { const c = new AbortController(); setTimeout(() => c.abort(new DOMException('late', 'TimeoutError')), ms); return c.signal; });
  // Each takes 10 seconds, so the second is cut off half way.
  vi.stubGlobal('fetch', (url: string, { signal: stop }: RequestInit) => new Promise((resolve, reject) => { stop!.addEventListener('abort', () => reject(stop!.reason)); setTimeout(() => online(url).then(resolve), 10_000); }));
  let done: unknown = 'waiting';
  forecast([-118.5, 36.1], signal, NOON).then((f) => { done = f; });
  await vi.advanceTimersByTimeAsync(14_900);
  expect(done).toBe('waiting');
  await vi.advanceTimersByTimeAsync(200);
  expect(done).toBeNull();
  vi.restoreAllMocks();
});

test('without a saved forecast, trouble gives null, and the panel says so quietly', async () => {
  online.mockResolvedValueOnce(reply({}, 503));
  expect(await forecast([-118.5, 36.1], signal, NOON)).toBeNull();
  expect(weather(null)[0].textContent).toBe('Forecast unavailable');
  vi.stubGlobal('navigator', { onLine: false });
  expect(weather(null)[0].textContent).toBe('Forecast unavailable offline');
});

test('a damaged store is ignored, and old places make room for new ones', async () => {
  localStorage.setItem('forecasts', '{oops');
  expect(await forecast([-118.5, 36.1], signal, NOON)).not.toBeNull();
  for (let i = 0; i < 105; i++) await forecast([-118, 30 + i / 10], signal, NOON + i);
  const kept = Object.keys(JSON.parse(localStorage.getItem('forecasts')!));
  expect(kept).toHaveLength(100);
  expect(kept).not.toContain('36.10,-118.50');
});

test('picks the coming night and day by the clock, even from an old forecast', async () => {
  const f = (await forecast([-118.5, 36.1], signal, NOON))!;
  const temperatures = (hours: number) => nextNightAndDay(f, NOON + hours * HOUR)?.map((p) => p.temperature) ?? null;
  expect(temperatures(0)).toEqual([29, 41]);
  expect(temperatures(16)).toEqual([29, 41]); // 4 AM: still the same night
  expect(temperatures(24)).toEqual([22, 38]);
  expect(temperatures(72)).toBeNull();
});

test('reads as tonight and tomorrow, with rain and wind; an old one gives its age', async () => {
  vi.useFakeTimers({ now: NOON });
  const f = (await forecast([-118.5, 36.1], signal, NOON))!;
  const text = weather(f, NOON).map((n) => n.textContent).join('|');
  expect(text).toMatch(/^Below freezing tonight \(29°F\)\.Tonight *29°F low 5–10 mph W *Tomorrow *41°F high 5–10 mph W 20%\|NWS forecast, updated \d+:12 [AP]M $/);
  expect([...weather(f, NOON)[0].querySelectorAll('[role=img]')].map((i) => i.getAttribute('aria-label'))).toEqual(['Mostly Clear', 'Slight Chance Rain Showers', 'Chance of rain or snow:']);
  expect(weather({ ...f, periods: f.periods.map(({ sky, ...old }) => old) }, NOON)[0].textContent).toContain('41°F'); // saved by an older version
  expect(forecastAge(f, NOON + 5 * HOUR)).toBe('NWS forecast from 5 hours ago');
  expect(forecastAge(f, NOON + 24 * HOUR)).toBe('NWS forecast from 1 day ago');
  expect(forecastAge(f, NOON + 49 * HOUR)).toBe('NWS forecast from 2 days ago');
});

test('the panel part fills itself in; a saved spot uses its own elevation', async () => {
  const live = createLiveInfo([-118.5, 36.1], signal);
  expect(live.textContent).toContain('Loading the forecast');
  await vi.waitFor(() => expect(live.textContent).toMatch(/Weather.*Elevation 6,960 ft.*(updated|from)|Weather.*unavailable.*Elevation 6,960 ft/));
  online.mockClear();
  const own = createLiveInfo([-118.5, 36.1], signal, { name: 'A', lists: [], note: '', lngLat: [-118.5, 36.1], url: '', found: 'pin', elevation: 1234 });
  expect(own.textContent).toContain('Elevation 1,230 ft');
  expect(online.mock.calls.some(([url]) => url.includes('epqs'))).toBe(false);
});
