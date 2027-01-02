import { bearing, distance } from '@turf/turf';
import { PARK_RULES } from '../parks.ts';
import type { FeatureCollection, MultiPolygon, Point, Polygon } from 'geojson';
import type { Agency, LngLat, Nearest, PointReport, Restriction, Status } from '../types.ts';
import { blocksCamp, CAMP_RADIUS, isCampRule } from './camp.ts';
import { doubtAt } from './doubt.ts';
import { contains, crosses, isSliver, toPieces, type Piece } from './pieces.ts';

type Areas<P> = FeatureCollection<Polygon | MultiPolygon, P>;
export interface IndexFile {
  land: Areas<{ agency: Agency }>;
  open: Areas<{ agency: Agency }>; // without the land that is in doubt: see doubt.ts
  restrictions: Areas<Restriction & { agency: Agency }>;
  offices: Areas<{ name: string; url: string }>;
  districts: Areas<{ forest: string; district: string; rules?: Restriction[]; unmapped?: true }>;
  recsites: FeatureCollection<Point, { name: string; type: string; agency: Agency }>;
  military: Areas<{ name: string | null }>;
  parks: Areas<{ name: string | null }>;
}

const SEVERITY: Status[] = ['open', 'walk-in', 'check', 'no'];
export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export class LandIndex {
  #land; #blmToVisit; #open; #restrictions; #offices; #districts; #campgrounds; #military; #parks;

  constructor(data: IndexFile) {
    this.#land = toPieces(data.land.features);
    this.#blmToVisit = this.#land.filter((l) => l.properties.agency === 'BLM' && !isSliver(l.polygon));
    this.#open = toPieces(data.open.features);
    this.#restrictions = toPieces(data.restrictions.features);
    this.#offices = toPieces(data.offices.features);
    this.#districts = toPieces(data.districts.features);
    this.#military = toPieces(data.military.features);
    this.#parks = toPieces(data.parks.features);
    this.#campgrounds = data.recsites.features.filter((f) => /^Camp(ground|site)/.test(f.properties.type));
  }

  /** Whose land p is on and what applies there, without the searches for the nearest land. */
  #at(p: LngLat) {
    // Where the records overlap, as at the edge of Fort Hunter Liggett, take the one that keeps people out.
    const military = this.#military.find((m) => contains(m, p))?.properties ?? null;
    const agency = military ? null : this.#land.find((l) => contains(l, p))?.properties.agency ?? null;
    const district = agency === 'USFS' ? this.#districts.find((d) => contains(d, p))?.properties : undefined;
    const found = new Map<string, Restriction>();
    if (agency) {
      for (const piece of this.#restrictions) {
        if (piece.properties.agency !== agency || !contains(piece, p)) continue;
        const { kind, name, status, note, sourceUrl, expires, unmapped, nca } = piece.properties;
        found.set(kind + name, { kind, name, status, ...(note && { note }), ...(sourceUrl && { sourceUrl }), ...(expires && { expires }), ...(unmapped && { unmapped }), ...(nca && { nca }) });
      }
    }
    const restrictions = [...found.values(), ...(district?.rules ?? [])];
    const status = agency ? SEVERITY[Math.max(0, ...restrictions.map((r) => SEVERITY.indexOf(r.status)))] : null;
    const isOpen = status === 'open' && !doubtAt({ status, restrictions, forest: district ?? null }); // and nothing puts it in doubt
    return { military, agency, district, restrictions, status, isOpen };
  }

  /** Just the answer at p. Null where it is not BLM or National Forest land. For comparing two versions of the data. */
  status(p: LngLat): Status | null {
    return this.#at(p).status;
  }

  /** How far the nearest open land is, in a straight line: 0 on it, null if there is none. For the many points of a whole layer, so without the rest of a report. */
  milesToOpen(p: LngLat): number | null {
    return this.#at(p).isOpen ? 0 : nearest(this.#open, p)?.miles ?? null;
  }

  /** The established campground p is in: on BLM's outline of one, or close enough to the point of one. Not a lone campsite, and not in wilderness, where the answer is the wilderness's. */
  #campAt(p: LngLat, { military, agency, restrictions, status }: Pick<PointReport, 'military' | 'agency' | 'restrictions' | 'status'>): string | null {
    if (military || status === 'walk-in') return null;
    const outlined = agency === 'BLM' ? restrictions.find(isCampRule) : undefined;
    if (outlined) return outlined.name;
    if (agency && restrictions.some((r) => blocksCamp(r, agency))) return null;
    const [near] = this.#campgrounds.filter((c) => c.properties.type === 'Campground').map((c) => ({ name: c.properties.name, away: distance(p, c, { units: 'meters' }) }))
      .filter(({ away }) => away <= (agency ? CAMP_RADIUS : CAMP_RADIUS / 2)).sort((a, b) => a.away - b.away);
    return near?.name ?? null;
  }

  report(p: LngLat): PointReport {
    const at = this.#at(p), { military, agency, district, restrictions, status, isOpen } = at;
    const park = agency ? null : this.#parks.find((k) => contains(k, p))?.properties ?? null;
    return {
      camp: this.#campAt(p, at),
      agency,
      status,
      military,
      park,
      fieldOffice: this.#offices.find((o) => contains(o, p))?.properties ?? null,
      forest: district ? { forest: district.forest, district: district.district, unmapped: !!district.unmapped } : null,
      restrictions: !agency && !military && park && PARK_RULES[park.name ?? ''] ? [{ kind: 'override', name: park.name!, ...PARK_RULES[park.name!] }] : restrictions,
      campground: this.#campgrounds.find((c) => distance(p, c, { units: 'meters' }) <= 200)?.properties.name ?? null,
      nearestBlm: agency ? null : this.#nearest(this.#blmToVisit, p),
      nearestOpen: isOpen ? null : this.#nearest(this.#open, p),
    };
  }

  #nearest(pieces: Piece<{ agency: Agency }>[], p: LngLat): Nearest | null {
    const found = nearest(pieces, p);
    if (!found) return null;
    // BLM and military land often share an edge, so stop about 30 m short of it: touching is not crossing.
    const gap = Math.hypot(found.point[0] - p[0], found.point[1] - p[1]);
    const t = Math.max(0, 1 - 0.0003 / (gap || 1));
    const end: LngLat = [p[0] + (found.point[0] - p[0]) * t, p[1] + (found.point[1] - p[1]) * t];
    const { piece, ...place } = found;
    return { ...place, agency: piece.properties.agency, crossesMilitary: this.#military.some((m) => crosses(m, p, end)) };
  }
}

/** The closest point on any edge. Assumes p is outside all the pieces. */
function nearest<P>(pieces: Piece<P>[], p: LngLat): (Omit<Nearest, 'crossesMilitary' | 'agency'> & { piece: Piece<P> }) | null {
  // shortcut: flat-earth distances pick the closest edge, so far-off ones (100+ miles) may be slightly wrong; use turf if that matters
  const k = Math.cos((p[1] * Math.PI) / 180);
  const gap = ({ w, s, e, n }: Piece<unknown>) => Math.hypot(Math.max(w - p[0], 0, p[0] - e) * k, Math.max(s - p[1], 0, p[1] - n));
  let best = Infinity, point: LngLat | null = null, closest: Piece<P> | null = null;
  for (const { piece, d } of pieces.map((piece) => ({ piece, d: gap(piece) })).sort((a, b) => a.d - b.d)) {
    if (d >= best) break;
    for (const ring of piece.polygon.coordinates) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = [(ring[i - 1][0] - p[0]) * k, ring[i - 1][1] - p[1]];
        const [dx, dy] = [(ring[i][0] - p[0]) * k - ax, ring[i][1] - p[1] - ay];
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const [x, y] = [ax + t * dx, ay + t * dy];
        if (Math.hypot(x, y) < best) { best = Math.hypot(x, y); point = [p[0] + x / k, p[1] + y]; closest = piece; }
      }
    }
  }
  return point && closest && { piece: closest, point, miles: distance(p, point, { units: 'miles' }), bearing: COMPASS[Math.round((bearing(p, point) + 360) / 45) % 8] };
}
