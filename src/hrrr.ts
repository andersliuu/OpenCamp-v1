import type { LngLat } from './types.ts';

// The 48-hour forecast for all of California, made by pipeline/forecast.py and kept on the device, so that any place has one without signal.
// The file: gzip around one line of JSON (Header), then bytes. First the ground height of every cell, then for each 3-hour step, and each
// night and day, every field for every cell. Each byte is the difference from the cell before it; two-byte numbers are all low bytes, then all high bytes.

const FORMAT = 1, HOUR = 3_600_000;
export const RAIN = 1, SNOW = 2, FREEZING = 4, ICE = 8, LIGHTNING = 16, HEAVY = 32; // the bits of `sky`

interface Field { name: string; scale: number; offset: number; bytes: number; plus?: string }
interface Header {
  format: number; model: string; run: string; cells: number; step: number; steps: number;
  grid: { ni: number; nj: number; lat: number; lng: number; dx: number; lat1: number; lat2: number; lng0: number; radius: number };
  rows: number[][]; // [row, first column, how many, first column, how many, ...], in the order the cells are stored
  periods: { kind: 'night' | 'day'; start: string; end: string; from: string }[];
  fields: Field[]; ground: Omit<Field, 'name'>;
}

/** The weather of one stretch of time. Degrees F, mph, inches, percent and µg/m³. from: where the strongest wind comes from, in degrees. sky: the bits above. */
export interface Spell { start: number; end: number; low: number; high: number; wind: number; from: number; gust: number; rain: number; snow: number; cloud: number; sky: number; smoke: number }
/** since: the first hour the numbers cover, for a night that had begun when the model started. */
export interface HalfDay extends Spell { kind: 'night' | 'day'; since: number }
export interface PointForecast { model: string; run: number; ground: number; steps: Spell[]; halves: HalfDay[] } // ground: the model's, in feet

const NAMES = ['low', 'high', 'wind', 'from', 'gust', 'rain', 'snow', 'cloud', 'sky', 'smoke'] as const;
const LIMIT = 40_000_000; // bytes once unpacked, some three times today's: a damaged file must not fill the memory

/** Unpacks gzip. Throws when the data is cut short or damaged, which gzip's own checksum tells. */
async function gunzip(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const reader = new Response(data).body!.pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > LIMIT) { void reader.cancel(); throw new Error('forecast: too large'); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** Where a place falls on the model's grid (Lambert conformal, on a sphere), as fractions of a column and a row. */
export function gridPosition({ lat, lng, dx, lat1, lat2, lng0, radius }: Header['grid'], [x, y]: LngLat): [i: number, j: number] {
  const rad = Math.PI / 180, half = (degrees: number) => Math.tan(Math.PI / 4 + (degrees * rad) / 2);
  const cone = lat1 === lat2 ? Math.sin(lat1 * rad) : Math.log(Math.cos(lat1 * rad) / Math.cos(lat2 * rad)) / Math.log(half(lat2) / half(lat1));
  const scale = (radius * Math.cos(lat1 * rad) * half(lat1) ** cone) / cone;
  const place = (a: number, b: number) => {
    const r = scale / half(b) ** cone, turn = cone * (a - lng0) * rad;
    return [r * Math.sin(turn), -r * Math.cos(turn)];
  };
  const [[x0, y0], [x1, y1]] = [place(lng, lat), place(x, y)];
  return [(x1 - x0) / dx, (y1 - y0) / dx];
}

export class Hrrr {
  readonly model: string;
  readonly run: number;
  readonly end: number;
  #header: Header;
  #rows = new Map<number, number[]>(); // row -> [first column, how many, where they are stored, ...]
  #columns: Uint8Array[]; // one for each byte of each field, in the order of the file

  private constructor(header: Header, body: Uint8Array) {
    this.#header = header;
    this.model = header.model;
    this.run = Date.parse(header.run);
    this.end = this.run + header.steps * header.step * HOUR;
    let stored = 0;
    for (const [row, ...runs] of header.rows) {
      const spans: number[] = [];
      for (let k = 0; k < runs.length; k += 2) { spans.push(runs[k], runs[k + 1], stored); stored += runs[k + 1]; }
      this.#rows.set(row, spans);
    }
    const blocks = header.ground.bytes + (header.steps + header.periods.length) * header.fields.reduce((sum, f) => sum + f.bytes, 0);
    if (stored !== header.cells || body.length !== blocks * header.cells) throw new Error('forecast: the numbers do not fit the header');
    this.#columns = Array.from({ length: blocks }, (_, k) => {
      const column = body.subarray(k * header.cells, (k + 1) * header.cells);
      for (let c = 1; c < column.length; c++) column[c] += column[c - 1]; // wraps at 256, as it was packed
      return column;
    });
  }

  /** Throws when the file is cut short, damaged, or in a format this version does not know. */
  static async read(data: Uint8Array<ArrayBuffer>): Promise<Hrrr> {
    const bytes = await gunzip(data);
    const line = bytes.indexOf(10);
    const header: Header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, line)));
    if (header.format !== FORMAT) throw new Error(`forecast: format ${header.format} is not one this version can read`);
    const known = NAMES.every((name) => header.fields.some((f) => f.name === name));
    if (!known || !(Date.parse(header.run) > 0) || !(header.cells > 0) || !(header.step > 0) || !(header.steps > 0)) throw new Error('forecast: the header is incomplete');
    return new Hrrr(header, bytes.subarray(line + 1));
  }

  /** The forecast of the grid cell a place is in. Null outside California and its edges. */
  at(place: LngLat): PointForecast | null {
    const [i, j] = gridPosition(this.#header.grid, place).map(Math.round);
    const spans = this.#rows.get(j) ?? [];
    let cell = -1;
    for (let k = 0; k < spans.length; k += 3) if (i >= spans[k] && i < spans[k] + spans[k + 1]) cell = spans[k + 2] + i - spans[k];
    if (cell < 0) return null;

    const { ground, fields, step, steps, periods } = this.#header;
    let column = 0;
    const next = ({ scale, offset, bytes }: Omit<Field, 'name'>) => {
      let whole = 0;
      for (let k = 0; k < bytes; k++) whole += this.#columns[column++][cell] * 256 ** k;
      return (whole - offset) * scale;
    };
    const height = next(ground);
    const spell = (start: number, end: number): Spell => {
      const found: Record<string, number> = {};
      for (const field of fields) found[field.name] = next(field) + (field.plus ? found[field.plus] : 0);
      return { ...(found as unknown as Spell), from: found.from * 22.5, start, end };
    };
    const all = Array.from({ length: steps }, (_, k) => spell(this.run + k * step * HOUR, this.run + (k + 1) * step * HOUR));
    const halves = periods.map((p): HalfDay => ({ ...spell(Date.parse(p.start), Date.parse(p.end)), kind: p.kind, since: Date.parse(p.from) }));
    return { model: this.model, run: this.run, ground: Math.round(height * 3.28084), steps: all, halves };
  }
}
