// How long the answer data takes to become usable (Node on this container; a mid-range phone is several times slower).
import { readFileSync } from 'node:fs';
const REPO = '/home/claude/opencamp-v1';
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const text = readFileSync('/home/claude/work/opencamp/snapshot/x/public/data/index.json', 'utf8');
const runs = [];
for (let i = 0; i < 5; i++) {
  const t0 = performance.now(); const j = JSON.parse(text); const t1 = performance.now(); const u = unpack(j); const t2 = performance.now(); const idx = new LandIndex(u); const t3 = performance.now();
  idx.report([-118.109, 36.6066]); const t4 = performance.now(); idx.report([-119.59, 37.745]); const t5 = performance.now();
  runs.push({ parse: +(t1 - t0).toFixed(0), unpack: +(t2 - t1).toFixed(0), index: +(t3 - t2).toFixed(0), reportOnBlm: +(t4 - t3).toFixed(1), reportOffLand: +(t5 - t4).toFixed(1) });
}
console.log(JSON.stringify(runs));
