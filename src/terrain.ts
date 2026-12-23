import type { HeightSource } from './online.ts';

// Ground height from the Terrain Tiles on AWS Open Data: about 0.2 s, where USGS takes 9 to 25. A tile is a picture whose colours are heights.
const ZOOM = 15; // the closest to USGS on steep ground, by a little: see docs/data-notes.md
const SIZE = 256, LIMIT = 5000; // ms
const LOWEST = -300; // feet. Death Valley is at -282; below that it is the sea floor, or no data (-107,520)
const SHEER = 200; // metres of difference between neighbouring pixels, about 4 m apart

/** The tile a point is on, and its pixel there. */
export function pixelAt([lng, lat]: [number, number], zoom = ZOOM): { tile: string; x: number; y: number } {
  const all = 2 ** zoom * SIZE, s = Math.sin((lat * Math.PI) / 180);
  const x = Math.floor(((lng + 180) / 360) * all), y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * all);
  return { tile: `${zoom}/${Math.floor(x / SIZE)}/${Math.floor(y / SIZE)}`, x: x % SIZE, y: y % SIZE };
}

/** Feet above sea level. Null where the tile has no data or can't be trusted; an error when it doesn't arrive whole. */
export const terrain: HeightSource = async (p, signal) => {
  const { tile, x, y } = pixelAt(p);
  const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${tile}.png`, { signal: AbortSignal.any([signal, AbortSignal.timeout(LIMIT)]) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for terrain tile ${tile}`);
  // The numbers must come out as they went in, so nothing may touch the colours.
  const picture = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  // The pixel and those around it, kept inside the tile.
  const left = Math.min(Math.max(x - 1, 0), SIZE - 3), top = Math.min(Math.max(y - 1, 0), SIZE - 3);
  const canvas = new OffscreenCanvas(3, 3).getContext('2d', { willReadFrequently: true })!;
  canvas.drawImage(picture, -left, -top);
  picture.close();
  const { data } = canvas.getImageData(0, 0, 3, 3);
  const metres = Array.from({ length: 9 }, (_, i) => data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768);
  // Some browsers change colours a little when a page reads them, against tracking. One step of red is 256 m, so it shows as a cliff.
  if (Math.max(...metres) - Math.min(...metres) > SHEER) return null;
  const feet = metres[(y - top) * 3 + x - left] / 0.3048;
  return feet > LOWEST ? feet : null;
};
