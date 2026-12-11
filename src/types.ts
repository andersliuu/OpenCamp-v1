export type Status = 'open' | 'walk-in' | 'check' | 'no';
export type LngLat = [number, number];
export interface Restriction { kind: 'wilderness'|'wsa'|'acec'|'srma'|'nlcs'|'recsite'|'closure'|'override'; name: string; status: Status; note?: string; sourceUrl?: string }
export interface PointReport {
  campground: string | null;        // recreation site campground within 200 m of the point
  onBlm: boolean;
  status: Status | null;            // null when not on BLM land
  fieldOffice: { name: string; url: string } | null;
  restrictions: Restriction[];
  nearestBlm:  { point: LngLat; miles: number; bearing: string } | null;  // null when onBlm
  nearestOpen: { point: LngLat; miles: number; bearing: string } | null;  // null when status === 'open'
}
export interface SearchResult { label: string; detail: string; lngLat: LngLat; source: 'coords'|'gazetteer'|'nominatim' }
