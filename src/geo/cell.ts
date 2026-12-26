import type { LngLat } from '../types.ts';

// Reported 4G and 5G data coverage, made by pipeline/cell.ts from the FCC's National Broadband Map. A grid of the web map's own zoom 8 pixels,
// about 500 m wide, with two bits for each carrier: 0 nothing reported, 1 outdoors only, 2 outdoors and in a moving car.

export const WORLD = 256 * 2 ** 8; // pixels around the world
export type Reach = 0 | 1 | 2;
export const REACH = ['None reported', 'Outdoors only', 'Outdoors and in a car'] as const;

/** x and y: the grid's top left pixel. asOf: the date the carriers' reports are for. */
export interface CellHeader { format: 1; x: number; y: number; w: number; h: number; carriers: string[]; asOf: string }

export const pixelAt = ([lng, lat]: LngLat): [number, number] => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * WORLD, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD];
};
export const placeAt = (x: number, y: number): LngLat => [(x / WORLD) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI];

export class CellCoverage {
  readonly header: CellHeader;
  private readonly grid: Uint8Array;

  constructor(header: CellHeader, grid: Uint8Array) {
    if (header.format !== 1 || !header.carriers?.length || header.carriers.length > 4 || grid.length !== header.w * header.h) throw new Error('cell coverage: not a file this version can read');
    this.header = header;
    this.grid = grid;
  }

  /** The unpacked file: a line of JSON, then the grid. */
  static read(bytes: Uint8Array): CellCoverage {
    const line = bytes.indexOf(10);
    return new CellCoverage(JSON.parse(new TextDecoder().decode(bytes.subarray(0, line))), bytes.subarray(line + 1));
  }

  /** What each carrier reports at a place. Null outside the grid. */
  at(p: LngLat): { carrier: string; reach: Reach }[] | null {
    const { x, y, w, h, carriers } = this.header;
    const [i, j] = pixelAt(p).map(Math.floor);
    if (i < x || i >= x + w || j < y || j >= y + h) return null;
    const byte = this.grid[(j - y) * w + i - x];
    return carriers.map((carrier, c) => ({ carrier, reach: ((byte >> (2 * c)) & 3) as Reach }));
  }

  /** One carrier as the pixels of a picture. colours: red, green, blue and alpha for outdoors only and for a car too. */
  paint(carrier: string, colours: [number[], number[]]): Uint8ClampedArray<ArrayBuffer> {
    const shift = 2 * this.header.carriers.indexOf(carrier), out = new Uint8ClampedArray(this.grid.length * 4);
    for (let i = 0; i < this.grid.length; i++) {
      const reach = (this.grid[i] >> shift) & 3;
      if (reach) out.set(colours[reach - 1], i * 4);
    }
    return out;
  }

  /** The picture's corners, as MapLibre wants them: clockwise from the top left. */
  corners(): [LngLat, LngLat, LngLat, LngLat] {
    const { x, y, w, h } = this.header;
    return [placeAt(x, y), placeAt(x + w, y), placeAt(x + w, y + h), placeAt(x, y + h)];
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
