import type { Feature, FeatureCollection } from 'geojson';
import type { IndexFile } from './landIndex.ts';

// index.json stores each ring as whole numbers, 0.00001 degrees (about a metre) to the unit: the first point, then the step to each next one.
// That halves the download compared with plain GeoJSON.
const UNIT = 1e5;

const packRing = (ring: number[][]): number[] => {
  let [x, y] = [0, 0];
  return ring.flatMap(([lng, lat]) => {
    const step = [Math.round(lng * UNIT) - x, Math.round(lat * UNIT) - y];
    x += step[0]; y += step[1];
    return step;
  });
};

const unpackRing = (steps: number[]): number[][] => {
  const ring: number[][] = [];
  let [x, y] = [0, 0];
  for (let i = 0; i < steps.length; i += 2) ring.push([(x += steps[i]) / UNIT, (y += steps[i + 1]) / UNIT]);
  return ring;
};

function convert(file: object, ring: (r: any) => unknown): any {
  const geometry = (g: any) => (g.type === 'Polygon' ? { ...g, coordinates: g.coordinates.map(ring) }
    : g.type === 'MultiPolygon' ? { ...g, coordinates: g.coordinates.map((p: unknown[]) => p.map(ring)) } : g);
  return Object.fromEntries(Object.entries(file as Record<string, FeatureCollection>).map(([key, part]) =>
    [key, { ...part, features: part.features.map((f: Feature) => ({ ...f, geometry: geometry(f.geometry) })) }]));
}

export const pack = (index: object): object => convert(index, packRing);
export const unpack = (packed: object): IndexFile => convert(packed, unpackRing);
