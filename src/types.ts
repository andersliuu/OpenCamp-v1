export type Status = 'open' | 'walk-in' | 'check' | 'no';
export type LngLat = [number, number];
export type Agency = 'BLM' | 'USFS';
export interface Restriction { kind: 'wilderness'|'wsa'|'acec'|'srma'|'nlcs'|'recsite'|'closure'|'override'; name: string; status: Status; note?: string; sourceUrl?: string; expires?: string; unmapped?: true; nca?: true } // nca: closed land of a conservation area with its own camping rules, drawn in a red of its own; expires: the last day of the order behind it, YYYY-MM-DD; unmapped: part of the area is closed, and the map does not show which
export interface PointReport {
  campground: string | null;        // recreation site campground within 200 m of the point
  camp?: string | null;             // the established campground the point is in: the answer there, whatever keeps dispersed camping away from it
  agency: Agency | null;            // whose land the point is on; null for neither BLM nor National Forest
  status: Status | null;            // null when agency is
  military: { name: string | null } | null; // closed to the public; null when not on military land
  park: { name: string | null } | null; // a national park's or wildlife refuge's land, or null; its rule, where src/parks.ts has one, is in restrictions
  fieldOffice: { name: string; url: string } | null;
  forest: { forest: string; district: string; unmapped: boolean } | null; // only on National Forest land; forest is a key of FORESTS; unmapped: has closures the map does not show
  restrictions: Restriction[];
  nearestBlm: Nearest | null;       // null on BLM or National Forest land
  nearestOpen: Nearest | null;      // null on open land that nothing puts in doubt: see geo/doubt.ts
}
export interface Nearest { point: LngLat; miles: number; bearing: string; crossesMilitary: boolean; agency: Agency }
/** The closest place of one kind: what is its name, or for water what to expect of it, if known. */
export interface Nearby { label: 'water' | 'dump station' | 'gas' | 'spring'; what: string; miles: number; bearing: string }
export type PinKind = Status | 'unsure' | 'campground' | 'other';
export type PlacedSpot = Spot & { pin: PinKind };
export interface SearchResult { label: string; detail: string; lngLat: LngLat; source: 'coords'|'gazetteer'|'nominatim' }
/** Which rule made a saved spot a campground: BLM's or the Forest Service's own campground points, the geocoder's match, or the title. */
export type CampgroundRule = 'blm-point' | 'geocoder' | 'title';
/** A place saved in Google Maps. elevation is in feet. `found` is how its location was found; manual means typed into unresolved.csv. */
export interface Spot { name: string; lists: string[]; note: string; lngLat: LngLat; url: string; found: 'pin'|'gazetteer'|'nominatim'|'manual'; category?: 'campground'; rule?: CampgroundRule; elevation?: number; own?: true } // own: saved here with the Save button
