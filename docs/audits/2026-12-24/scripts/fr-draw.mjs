// Polygons for the areas that Federal Register rules describe by survey section, from BLM's live PLSS sections (raw/fr-sections.json). Writes /tmp/drawn.json.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const turf = createRequire('/home/claude/opencamp-v1/package.json')('@turf/turf');
const s = JSON.parse(readFileSync('/home/claude/work/opencamp/raw/fr-sections.json','utf8'));
const corners = (r) => { const pick=(f)=>r.reduce((b,p)=>f(p)>f(b)?p:b); return { sw: pick(p=>-p[0]-p[1]), se: pick(p=>p[0]-p[1]), ne: pick(p=>p[0]+p[1]), nw: pick(p=>p[1]-p[0]) }; };
const part = (r,u0,u1,v0,v1) => { const c=corners(r), at=(u,v)=>[0,1].map(i=>(1-v)*((1-u)*c.sw[i]+u*c.se[i])+v*((1-u)*c.nw[i]+u*c.ne[i])); return turf.polygon([[at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1),at(u0,v0)]]); };
const whole = (r) => turf.polygon([r]);
const join = (ps) => { const g = turf.truncate(ps.length > 1 ? turf.union(turf.featureCollection(ps)) : ps[0],{precision:5}).geometry; const c = turf.cleanCoords(g); if (c.type === 'Polygon') c.coordinates = c.coordinates.filter((r, i) => i === 0 || turf.area(turf.polygon([r])) > 40000); return turf.rewind(c); };
// The Coachella Canal as USGS NHD draws it (live, 2026-12-25). The rule stops at the canal and at Interstate 8, which runs along the south edge of the last sections.
const canal = [[-115.01933,32.80228],[-115.00303,32.79243],[-114.98669,32.78109],[-114.98227,32.77723],[-114.97136,32.76486],[-114.94992,32.7305],[-114.94672,32.72459],[-114.94309,32.71469],[-114.94317,32.71289],[-114.94295,32.71233]];
const westOfCanal = turf.polygon([[...canal,[-114.943,32.70],[-115.03,32.70],[-115.03,32.80228],canal[0]]]);
const out = {
 kanaka: join([...Object.values(s.kan1).map(whole), part(s.kan2['31'],0,1,0,0.25)]),
 eastmesa: join([turf.intersect(turf.featureCollection([turf.feature(join([...Object.values(s.em1), ...Object.values(s.em2)].map(whole))), westOfCanal]))]),
 tumco: join([part(s.tum['01'],0,0.5,0,0.5), part(s.tum['12'],0,1,0.5,1)]),
 cosumnes: join([whole(s.cos1['19']), whole(s.cos2['24'])]),
};
for (const [k,g] of Object.entries(out)) console.log(k,g.type,g.coordinates.length,g.coordinates.map(r=>r.length),Math.round(turf.area(g)/4046.86));
writeFileSync('/tmp/drawn.json',JSON.stringify(out));
