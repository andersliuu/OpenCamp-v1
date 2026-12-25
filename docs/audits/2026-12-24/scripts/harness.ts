// Runs the app's own code for a list of points against the shipped public/data/index.json.
// usage: node scripts/harness.ts <points.json> <out.json>   (points: [{id, lat, lon, ...}])
import { readFileSync, writeFileSync } from 'node:fs';
import { JSDOM } from '/home/claude/opencamp-v1/node_modules/jsdom/lib/api.js'; // jsdom from the main clone's node_modules
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
for (const k of ['window', 'document', 'HTMLElement', 'Node', 'navigator', 'location', 'history']) { try { (globalThis as any)[k] = (dom.window as any)[k]; } catch { /* read-only in node */ } }
const REPO = process.env.OC_REPO ?? '/home/claude/opencamp-v1';
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const { answerFor, flagFor, renderInfo } = await import(`${REPO}/src/ui/infoPanel.ts`);
const INDEX = process.argv[4] ?? '/home/claude/work/opencamp/snapshot/x/public/data/index.json'; // default: the data the live site serves
const index = new LandIndex(unpack(JSON.parse(readFileSync(INDEX, 'utf8'))));
const [, , inFile, outFile] = process.argv;
const points = JSON.parse(readFileSync(inFile, 'utf8'));
const out = points.map((pt: any) => {
  const p: [number, number] = [pt.lon, pt.lat];
  const report = index.report(p);
  const a = answerFor(report);
  const node = renderInfo(report, p, { onShowNearest: () => {} });
  const text = (sel: string) => [...node.querySelectorAll(sel)].map((n: any) => n.textContent.replace(/\s+/g, ' ').trim());
  return {
    id: pt.id, lat: pt.lat, lon: pt.lon,
    app_title: a.title, app_where: a.where, app_rule: a.rule, app_unconfirmed: !!a.unconfirmed, app_flag: flagFor(report),
    app_status: report.status, app_agency: report.agency, military: report.military, park: report.park,
    fieldOffice: report.fieldOffice?.name ?? null, forest: report.forest,
    campground: report.campground,
    restrictions: report.restrictions.map((r: any) => ({ kind: r.kind, name: r.name, status: r.status, note: r.note, expires: r.expires })),
    nearestOpen: report.nearestOpen && { miles: +report.nearestOpen.miles.toFixed(3), bearing: report.nearestOpen.bearing, agency: report.nearestOpen.agency },
    panel_lead: text('#view-overview .lead p'), panel_rules: text('#view-overview .here li'), panel_footer: text('#view-overview footer'),
  };
});
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(`${out.length} points -> ${outFile}`);
