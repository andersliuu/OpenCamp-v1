import type { LngLat } from '../types.ts';

// Reported 4G and 5G signal, made by pipeline/cell.ts from the FCC's National Broadband Map. A grid of the web map's own zoom 9 pixels, about 250 m
// wide, one plane after another for each carrier, two pixels to the byte. Each pixel is a code: see codeOf().

const GRID_ZOOM = 9, TILE = 256;
export const WORLD = TILE * 2 ** GRID_ZOOM; // pixels around the world

/** dbm: the least signal the carrier's model gives outdoors, in steps of 10 from -120 to -50. car: also in a moving car. */
export interface Signal { dbm: number; car: boolean }
/** 0: nothing reported. 1 to 7: outdoors only, -120 to -60. 8 to 15: in a car too, -120 to -50. */
export const codeOf = ({ dbm, car }: Signal): number => {
  const step = Math.min(8, Math.max(1, Math.round((dbm + 130) / 10)));
  return car ? step + 7 : Math.min(step, 7);
};
const signalOf = (code: number): Signal | null => (code ? { dbm: (code > 7 ? code - 7 : code) * 10 - 130, car: code > 7 } : null);

/** In words, by the usual reading of LTE signal strength. */
export const strength = ({ dbm }: Signal): 'strong' | 'good' | 'fair' | 'weak' => (dbm >= -80 ? 'strong' : dbm >= -90 ? 'good' : dbm >= -100 ? 'fair' : 'weak');

/** x and y: the grid's top left pixel. asOf: the date the carriers' reports are for. */
export interface CellHeader { format: 2; x: number; y: number; w: number; h: number; carriers: string[]; asOf: string }
export const planeSize = ({ w, h }: { w: number; h: number }) => Math.ceil((w * h) / 2);

export const pixelAt = ([lng, lat]: LngLat): [number, number] => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * WORLD, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD];
};
export const placeAt = (x: number, y: number): LngLat => [(x / WORLD) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI];

type Stop = [at: number, red: number, green: number, blue: number, alpha: number];
export type RampName = 'dark' | 'light';
/** From weak to strong. On dark ground and photographs strong is bright; on the light map it is deep. No red: that is the highways. */
const RAMPS: Record<RampName, Stop[]> = {
  dark: [[0, 74, 58, 160, 150], [0.28, 53, 102, 214, 175], [0.52, 34, 178, 214, 195], [0.76, 104, 224, 158, 210], [1, 250, 246, 150, 225]],
  light: [[0, 168, 176, 236, 150], [0.28, 96, 140, 226, 170], [0.52, 30, 140, 178, 185], [0.76, 14, 116, 92, 200], [1, 8, 62, 40, 215]],
};
const [WEAKEST, STRONGEST] = [-118, -72]; // the ends of the scale: beyond them the colour stays the same
const colourAt = (ramp: RampName, t: number): number[] => {
  const stops = RAMPS[ramp], i = Math.max(1, stops.findIndex(([at]) => at >= t)), [a, b] = [stops[i - 1], stops[i]];
  return [1, 2, 3, 4].map((k) => a[k] + ((b[k] - a[k]) * (t - a[0])) / (b[0] - a[0]));
};
const TABLES = Object.fromEntries((['dark', 'light'] as const).map((ramp) => [ramp, Uint8Array.from({ length: 256 * 4 }, (_, i) => Math.round(colourAt(ramp, (i >> 2) / 255)[i & 3]))])) as Record<RampName, Uint8Array>;

/** The scale as a CSS gradient, strong on the left. */
export const scale = (ramp: RampName): string => `linear-gradient(to right, ${[...RAMPS[ramp]].reverse().map(([at, r, g, b, a]) => `rgb(${r} ${g} ${b} / ${(a / 255).toFixed(2)}) ${Math.round((1 - at) * 100)}%`).join(', ')})`;

export class CellCoverage {
  readonly header: CellHeader;
  private readonly planes: Uint8Array;

  constructor(header: CellHeader, planes: Uint8Array) {
    if (header.format !== 2 || !header.carriers?.length || planes.length !== planeSize(header) * header.carriers.length) throw new Error('cell coverage: not a file this version can read');
    this.header = header;
    this.planes = planes;
  }

  /** The unpacked file: a line of JSON, then the planes. */
  static read(bytes: Uint8Array): CellCoverage {
    const line = bytes.indexOf(10);
    return new CellCoverage(JSON.parse(new TextDecoder().decode(bytes.subarray(0, line))), bytes.subarray(line + 1));
  }

  /** The code at a pixel of the world, 0 outside the grid. */
  private code(plane: number, i: number, j: number): number {
    const { x, y, w, h } = this.header;
    if (i < x || i >= x + w || j < y || j >= y + h) return 0;
    const at = (j - y) * w + i - x, byte = this.planes[plane * planeSize(this.header) + (at >> 1)];
    return at & 1 ? byte >> 4 : byte & 15;
  }

  /** What each carrier reports at a place. Null outside the grid. */
  at(p: LngLat): { carrier: string; signal: Signal | null }[] | null {
    const { x, y, w, h, carriers } = this.header;
    const [i, j] = pixelAt(p).map(Math.floor);
    if (i < x || i >= x + w || j < y || j >= y + h) return null;
    return carriers.map((carrier, c) => ({ carrier, signal: signalOf(this.code(c, i, j)) }));
  }

  /**
   * One map tile of the heat map, as red, green, blue and alpha. Zoomed out, each pixel is the average of what it covers. Zoomed in, the steps between
   * the grid's pixels, and the 10 dB steps of the reports, are smoothed over; the edge of the coverage stays where it is.
   */
  tile(carrier: string, ramp: RampName, z: number, tx: number, ty: number): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(TILE * TILE * 4), plane = this.header.carriers.indexOf(carrier), table = TABLES[ramp];
    const size = 2 ** (GRID_ZOOM - z); // of a tile's pixel, in pixels of the grid
    const x0 = tx * TILE * size, y0 = ty * TILE * size;
    const { x, y, w, h } = this.header;
    if (plane < 0 || x0 >= x + w || y0 >= y + h || x0 + TILE * size <= x || y0 + TILE * size <= y) return out;
    const paint = (at: number, dbm: number, share: number) => {
      const t = Math.min(255, Math.max(0, Math.round(((dbm - WEAKEST) / (STRONGEST - WEAKEST)) * 255))) * 4;
      out[at] = table[t]; out[at + 1] = table[t + 1]; out[at + 2] = table[t + 2]; out[at + 3] = table[t + 3] * share;
    };
    const middle = (code: number) => (code > 7 ? code - 7 : code) * 10 - 125; // of the 10 dB that a step stands for

    if (size >= 1) {
      const n = Math.min(size, 4), step = size / n;
      for (let v = 0, at = 0; v < TILE; v++) for (let u = 0; u < TILE; u++, at += 4) {
        let sum = 0, hits = 0;
        for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
          const code = this.code(plane, Math.floor(x0 + u * size + (a + 0.5) * step), Math.floor(y0 + v * size + (b + 0.5) * step));
          if (code) { sum += middle(code); hits++; }
        }
        if (hits) paint(at, sum / hits, hits / (n * n));
      }
      return out;
    }

    // The part of the grid under this tile, with a margin for the smoothing.
    const margin = 3, side = Math.ceil(TILE * size) + 2 * margin, left = Math.floor(x0) - margin, top = Math.floor(y0) - margin;
    let share = new Float32Array(side * side), total = new Float32Array(side * side); // whether there is signal, and its strength where there is
    for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) {
      const code = this.code(plane, left + i, top + j);
      if (code) { share[k] = 1; total[k] = middle(code); }
    }
    if (!share.some(Boolean)) return out;
    const blur = (from: Float32Array<ArrayBuffer>) => {
      const to = new Float32Array(side * side);
      for (let j = 1; j < side - 1; j++) for (let i = 1; i < side - 1; i++) {
        const k = j * side + i;
        to[k] = (4 * from[k] + 2 * (from[k - 1] + from[k + 1] + from[k - side] + from[k + side]) + from[k - side - 1] + from[k - side + 1] + from[k + side - 1] + from[k + side + 1]) / 16;
      }
      return to;
    };
    share = blur(share); total = blur(total);
    for (let v = 0, at = 0; v < TILE; v++) for (let u = 0; u < TILE; u++, at += 4) {
      const gx = x0 + (u + 0.5) * size - 0.5 - left, gy = y0 + (v + 0.5) * size - 0.5 - top;
      const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * side + i;
      const mix = (f: Float32Array) => (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + side] * (1 - fx) + f[k + side + 1] * fx) * fy;
      const s = mix(share);
      if (s > 0.38) paint(at, mix(total) / s, Math.min(1, (s - 0.38) / 0.14)); // a short edge: a long fade would pass for weak signal
    }
    return out;
  }
}

/** Null when the file is not there: the app is then as it was before it had cell coverage. */
export async function loadCell(url = 'data/cell.bin'): Promise<CellCoverage | null> {
  try {
    const res = await fetch(url, { priority: 'low' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const packed = new Uint8Array(await res.arrayBuffer());
    if (packed[0] !== 0x1f || packed[1] !== 0x8b) return null; // Vite answers with the page itself where there is no such file
    return CellCoverage.read(new Uint8Array(await new Response(new Response(packed).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  } catch (error) {
    console.error('Cell coverage:', error);
    return null;
  }
}
