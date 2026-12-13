export type Status = 'open' | 'walk-in' | 'check' | 'no';
export type LngLat = [number, number];
export interface Restriction { kind: 'wilderness'|'wsa'|'acec'|'srma'|'nlcs'|'recsite'|'closure'|'override'; name: string; status: Status; note?: string; sourceUrl?: string }
export interface PointReport {
  campground: string | null;        // recreation site campground within 200 m of the point
  onBlm: boolean;
  status: Status | null;            // null when not on BLM land
  military: { name: string | null } | null; // closed to the public; null when not on military land
  park: { name: string | null } | null; // National Park Service land, or null
  fieldOffice: { name: string; url: string } | null;
  restrictions: Restriction[];
  nearestBlm: Nearest | null;       // null when onBlm
  nearestOpen: Nearest | null;      // null when status === 'open'
}
export interface Nearest { point: LngLat; miles: number; bearing: string; crossesMilitary: boolean }
export type PinKind = Status | 'campground' | 'not-blm';
export type PlacedSpot = Spot & { pin: PinKind };
export interface SearchResult { label: string; detail: string; lngLat: LngLat; source: 'coords'|'gazetteer'|'nominatim' }
/** Which rule made a saved spot a campground: BLM's own campground points, the geocoder's match, or the title. */
export type CampgroundRule = 'blm-point' | 'geocoder' | 'title';
/** A place saved in Google Maps. `found` is how its location was found; manual means typed into unresolved.csv. */
export interface Spot { name: string; lists: string[]; note: string; lngLat: LngLat; url: string; found: 'pin'|'gazetteer'|'nominatim'|'manual'; category?: 'campground'; rule?: CampgroundRule }
