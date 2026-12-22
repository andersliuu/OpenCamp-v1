import { gzipSync } from 'node:zlib';

// Packs a made-up forecast the way pipeline/forecast.py does, for a few cells around a grid whose first cell is at 21.138 N.
export const GRID = { ni: 1799, nj: 1059, lat: 21.138123, lng: -122.719528, dx: 3000, lat1: 38.5, lat2: 38.5, lng0: -97.5, radius: 6371229 };
const FIELDS = [
  { name: 'low', scale: 1, offset: 60, bytes: 1 }, { name: 'high', scale: 1, offset: 0, bytes: 1, plus: 'low' }, { name: 'wind', scale: 1, offset: 0, bytes: 1 }, { name: 'from', scale: 1, offset: 0, bytes: 1 },
  { name: 'gust', scale: 1, offset: 60, bytes: 1, plus: 'wind' }, { name: 'rain', scale: 0.01, offset: 0, bytes: 2 }, { name: 'snow', scale: 0.1, offset: 0, bytes: 2 }, { name: 'cloud', scale: 10, offset: 0, bytes: 1 },
  { name: 'sky', scale: 1, offset: 0, bytes: 1 }, { name: 'smoke', scale: 1, offset: 0, bytes: 2 },
];
export type Values = Record<'low' | 'high' | 'wind' | 'from' | 'gust' | 'rain' | 'snow' | 'cloud' | 'sky' | 'smoke', number>;
export const CALM: Values = { low: 40, high: 50, wind: 5, from: 8, gust: 9, rain: 0, snow: 0, cloud: 0, sky: 0, smoke: 0 };
const HOUR = 3_600_000;

/** half: what a night or a day is like; step: the same for each of the 16 steps. cell: which of the cells asks. rows: where the cells are. */
export function pack(run: string, { half = () => ({}), step = () => ({}), periods, rows = [[0, 0, 3]], ground = () => 1000, header = {} }: {
  half?: (kind: 'night' | 'day', k: number, cell: number) => Partial<Values>; step?: (k: number, cell: number) => Partial<Values>;
  periods?: { kind: 'night' | 'day'; start: string; end: string; from: string }[]; rows?: number[][]; ground?: (cell: number) => number; header?: object } = {}): Uint8Array<ArrayBuffer> {
  const cells = rows.reduce((sum, [, ...runs]) => sum + runs.filter((_, k) => k % 2).reduce((a, b) => a + b, 0), 0);
  const parts: number[] = [];
  const column = (values: number[], bytes: number) => {
    for (let k = 0; k < bytes; k++) {
      let before = 0;
      for (const v of values) { const b = Math.floor(v / 256 ** k) % 256; parts.push((b - before + 256) % 256); before = b; }
    }
  };
  const all = [...Array(cells).keys()];
  column(all.map((c) => ground(c) + 200), 2);
  const block = (of: (cell: number) => Partial<Values>) => {
    const values = all.map((c) => ({ ...CALM, ...of(c) }));
    for (const f of FIELDS) column(values.map((v) => Math.round((v[f.name as keyof Values] - (f.plus ? v[f.plus as keyof Values] : 0)) / f.scale) + f.offset), f.bytes);
  };
  for (let k = 0; k < 16; k++) block((c) => step(k, c));
  const nights = periods ?? winter(run);
  nights.forEach((p, k) => block((c) => half(p.kind, k, c)));
  const line = JSON.stringify({ format: 1, model: 'HRRR', run, cells, grid: GRID, rows, step: 3, steps: 16, periods: nights, fields: FIELDS, ground: { scale: 1, offset: 200, bytes: 2 }, ...header });
  return new Uint8Array(gzipSync(Buffer.concat([Buffer.from(`${line}\n`), Buffer.from(parts)])));
}

/** The nights and days a winter run covers whole: 6 pm in California is 02 UTC. */
export function winter(run: string): { kind: 'night' | 'day'; start: string; end: string; from: string }[] {
  const at = Date.parse(run), iso = (t: number) => `${new Date(t).toISOString().slice(0, 16)}Z`, out = [];
  for (let start = Math.floor(at / (24 * HOUR)) * 24 * HOUR + 2 * HOUR - 24 * HOUR, night = true; start < at + 48 * HOUR; start += 12 * HOUR, night = !night) {
    const end = start + 12 * HOUR;
    if (end <= at + 48 * HOUR && (start >= at || (night && end >= at + 6 * HOUR))) out.push({ kind: night ? 'night' as const : 'day' as const, start: iso(start), end: iso(end), from: iso(Math.max(start, at)) });
  }
  return out;
}
