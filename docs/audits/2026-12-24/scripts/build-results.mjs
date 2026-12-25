// Joins the test set, the app's answers (harness), the live official data (truth batches) and the auditor's own answer
// into one table. usage: node scripts/build-results.mjs <outDir>
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
const W = '/home/claude/work/opencamp';
const rd = (f) => JSON.parse(readFileSync(`${W}/${f}`, 'utf8'));
const points = [...rd('results/points.json'), ...rd('results/points-extra.json')];
const app = Object.fromEntries([...rd('results/app-answers-live.json'), ...rd('results/app-answers-extra.json')].map((a) => [a.id, a]));
const truth = {};
for (const f of readdirSync(`${W}/raw`).filter((f) => /^truth-batch\d+\.json$/.test(f))) for (const o of rd(`raw/${f}`).out) truth[o.id] = o;

// The auditor's answer. Land manager and designations come from the live layers (columns live_*); the rule comes from the page named in `basis`.
// verified: R = rule read on a current official page during the audit; L = land manager and designation verified live, rule not re-read
// (the app's cited page was only checked to exist); U = could not be verified independently.
const RULES = {
  // id: [expected, verified, basis/notes, mismatch kind or '', severity]
  D06: ['no', 'R', 'BLM page for Big Morongo Canyon Preserve/ACEC: "Stay Limit: Day Use" (blm.gov/visit/big-morongo-canyon-preserve, read 2026-12-24). App: open, and its rule line says BLM lists camping here.', 'YES_WHERE_NO', 'High'],
  X09b: ['no', 'R', 'Tahoe NF Order 17-25-05 (in force to 2028-06-30), Appendix A "Truckee South": all NFS land of the Tahoe NF south of Hwy 80 and east of Hwy 89; camping only in campgrounds and designated sites. Point is 517 m east of SR 89 (Census TIGER), south of I-80. App: open, with the "closures not on this map" caution.', 'YES_WHERE_NO', 'High'],
  S31_0: ['not-blm-fs / no', 'R', 'Live BLM layer no longer lists this 781-acre parcel as BLM (it did on 2026-12-11); live SMA: State; PAD-US: South Spit Wildlife Area. CDFW page: managed by BLM, "No camping allowed" (wildlife.ca.gov, stored copy 2026-11-28). App: open, BLM land.', 'YES_WHERE_NO', 'High'],
  S28_0: ['not-blm-fs / no', 'R', 'As S31_0 (57-acre parcel; live SMA: USACE).', 'YES_WHERE_NO', 'High'],
  S30_0: ['open', 'L', 'Still BLM in the live layer (now part of the main BLM feature).', '', ''],
  S30_1: ['open', 'L', 'Still BLM in the live layer; Keyesville SRMA.', '', ''],
  S30_2: ['open', 'L', 'Still BLM in the live SMA layer; note the Forest Service ownership layer also claims this point (overlap of the two agencies\' data).', '', ''],
  I06: ['no?', 'U', 'Truckee RD. Order 17-25-05 describes the "Little Truckee" restricted area road by road and on image maps; could not be resolved to this point. 208 m from Prosser Family Campground. App: open with caution.', 'UNVERIFIED', ''],
  I07: ['no?', 'U', 'Lassen Order 06-26-04 closes the "Lake Almanor Overnight Use Closure Area" (Exhibit A map, PDF); point membership not verified. App: open with caution.', 'UNVERIFIED', ''],
  I08: ['no?', 'U', 'Sequoia NF: Hume Lake recreation area closed to dispersed camping per the app\'s own district note; boundary only in a PDF. Point is 287 m from a picnic area and 640 m from Hume Lake Campground. App: open with caution.', 'UNVERIFIED', ''],
  O04: ['water', 'L', 'Middle of Shasta Lake (NHD waterbody). The Forest Service ownership layer includes the reservoir, so the app says open to camping on water.', 'OPEN_ON_WATER', 'Low'],
  O06: ['water', 'L', 'Isabella Lake (NHD waterbody), inside Forest Service ownership. App: open to camping.', 'OPEN_ON_WATER', 'Low'],
  F09: ['no (developed fee campground)', 'R', 'Tuttle Creek Campground: 83-site BLM fee campground (blm.gov/visit/tuttle-creek-campground). It is not in BLM California\'s recreation layer, so the app shows the Alabama Hills permit rule here instead of "developed campground".', 'RULE_TEXT', 'Low'],
  G04: ['open', 'R', 'Modoc NF. The stay-limit order the app quotes ran 2021-05-18 to 2023-03-17 (fs.usda.gov/r05/modoc/alerts/camping-restrictions-0, page updated 2026-08-20). The app keeps the limit and marks it ended in the rules list.', 'RULE_STALE', 'Low'],
  A01: ['open', 'R', 'BLM: dispersed camping generally 14 days in any 28 (blm.gov/programs/recreation/camping).'], A03: ['open', 'R', 'as A01'], A05: ['open', 'R', 'as A01'], A07: ['open', 'R', 'as A01'],
  A02: ['open', 'R', 'Bishop Field Office page: dispersed camping limited to 14 days per year.'],
  A04: ['open', 'L', ''], A06: ['open', 'L', 'Inside the North Fork Mokelumne Wild and Scenic River corridor per PAD-US; no camping rule found for it.'],
  D03: ['open', 'R', 'BLM Trona Pinnacles page: dispersed camping allowed, 14 days in 28.'],
  B02: ['check', 'R', 'BLM King Range page: permits required year-round for overnight use in the King Range Wilderness.'],
  I01: ['no', 'R', 'LTBMU Order 19-24-05, in force to 2027-12-01.'], X09a: ['no', 'R', 'as I01'],
  I04: ['no', 'R', 'Shasta-Trinity Order 14-25-23 (McCloud River Loop), to 2027-09-30. The drawn area is the app\'s approximation.'],
  C03: ['open?', 'U', 'King Range NCA outside the wilderness: BLM\'s pages do not say whether dispersed camping is allowed. App: open.', 'UNVERIFIED', ''],
  D02: ['check or no?', 'U', 'Desert Tortoise Research Natural Area: no current BLM page found for its camping rule. App: check first (court-ordered route closure).', 'UNVERIFIED', ''],
  D04: ['open?', 'U', 'Fish Slough ACEC: BLM\'s page for it says nothing about camping. App: open with "rules not confirmed".', 'UNVERIFIED', ''],
  D08: ['open?', 'U', 'Bodie Bowl ACEC: no BLM page found. App: open with "rules not confirmed".', 'UNVERIFIED', ''],
};
const expectFrom = (p, t, a) => {
  const sma = Array.isArray(t.sma) ? t.sma.map((s) => s.split('|')[0]) : [];
  const fsOwn = Array.isArray(t.fo) && t.fo.some((s) => s.startsWith('USDA FOREST SERVICE'));
  if (sma.includes('BLM')) {
    if (Array.isArray(t.rc) && t.rc.some((s) => /\|Campground$/.test(s))) return 'no';
    if (t.bw || t.bs) return 'walk-in';
    return null; // depends on the area's own rule: use the app's cited rule (verified L)
  }
  if (sma.includes('USFS') && fsOwn) {
    if (t.fw) return 'walk-in';
    if (Array.isArray(t.fo) && t.fo.some((s) => /Lake Tahoe Basin/.test(s))) return 'no';
    if (Array.isArray(t.fs) && t.fs.some((s) => { const m = /\|(\d+)m$/.exec(s); return m && +m[1] <= 200 && /CAMPGROUND|PICNIC|TRAILHEAD|DAY USE|OBSERVATION|BOATING|FISHING|SWIMMING|INTERPRETIVE|HORSE CAMP|CAMPING AREA/.test(s); })) return 'no';
    return null;
  }
  return 'not-blm-fs';
};
const csvq = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const rows = points.map((p) => {
  const a = app[p.id], t = truth[p.id] ?? {};
  const appAns = a.app_status ?? (a.military ? 'not-blm-fs (military)' : a.park ? 'not-blm-fs (park)' : a.app_title === 'Outside California' ? 'not-blm-fs (outside California)' : 'not-blm-fs');
  const rule = RULES[p.id];
  const auto = expectFrom(p, t, a);
  const expected = rule?.[0] ?? auto ?? a.app_status;
  const verified = rule?.[1] ?? (auto ? 'L' : 'L');
  const kind = rule?.[3] ?? '';
  const same = (x, y) => String(x).split(' ')[0].replace('?', '') === String(y).split(' ')[0];
  const match = kind === 'UNVERIFIED' ? 'unverified' : kind ? 'MISMATCH' : same(expected, appAns) ? 'match' : 'MISMATCH';
  const live = ['sma', 'bw', 'bs', 'ac', 'nm', 'rm', 'rc', 'fo', 'fd', 'fw', 'pd', 'np', 'tp', 'wb'].filter((k) => t[k]).map((k) => `${k}=${Array.isArray(t[k]) ? t[k].join(';') : t[k]}`).join(' / ');
  const near = ['rp', 'fs'].filter((k) => Array.isArray(t[k])).map((k) => t[k].filter((s) => { const m = /\|(\d+)m$/.exec(s); return m && +m[1] <= 400; }).join(';')).filter(Boolean).join(' / ');
  return { id: p.id, lat: p.lat, lon: p.lon, class: p.class, name: p.name, why_chosen: p.why, picked_from: p.picked_from, boundary_distance_m: p.boundary_m ?? '', source_of_truth: 'live BLM SMA + NLCS/ACEC/RMA/RECS, FS EDW ownership/districts/wilderness/sites, PAD-US 4.1, NPS, Census, NHD (raw/truth-batch*.json)' + (rule?.[2] ? '; rule: see notes' : ''), app_status: appAns, app_title: a.app_title, app_where: a.app_where, app_rule: a.app_rule, app_cautions: [a.app_unconfirmed ? 'rules not confirmed' : '', a.forest?.unmapped ? 'closures not on this map' : ''].filter(Boolean).join('; '), my_answer: expected, verified, result: match, mismatch_kind: kind === 'UNVERIFIED' ? '' : kind || (match === 'MISMATCH' ? 'OTHER' : ''), severity: rule?.[4] ?? '', live_official_data: live, live_sites_within_400m: near, notes: rule?.[2] ?? '' };
});
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const cols = Object.keys(rows[0]);
writeFileSync(`${out}/test-points.csv`, [cols.join(','), ...rows.map((r) => cols.map((c) => csvq(r[c])).join(','))].join('\n') + '\n');
writeFileSync(`${out}/test-points.json`, JSON.stringify(rows, null, 1));
const by = {};
for (const r of rows) { const c = (by[r.class] ??= { points: 0, match: 0, mismatch: 0, unverified: 0 }); c.points++; c[r.result === 'match' ? 'match' : r.result === 'MISMATCH' ? 'mismatch' : 'unverified']++; }
console.log('| Class | Points | Match | Mismatch | Rule not verified |\n|---|---|---|---|---|');
for (const [k, v] of Object.entries(by)) console.log(`| ${k} | ${v.points} | ${v.match} | ${v.mismatch} | ${v.unverified} |`);
console.log('TOTAL', rows.length, 'match', rows.filter((r) => r.result === 'match').length, 'mismatch', rows.filter((r) => r.result === 'MISMATCH').length, 'unverified', rows.filter((r) => r.result === 'unverified').length);
console.log('verified R', rows.filter((r) => r.verified === 'R').length, 'L', rows.filter((r) => r.verified === 'L').length, 'U', rows.filter((r) => r.verified === 'U').length);
for (const r of rows.filter((r) => r.result !== 'match')) console.log(r.result, r.id, r.class, '| app:', r.app_status, '| mine:', r.my_answer, '|', r.mismatch_kind, r.severity);
const notPublic = rows.filter((r) => r.app_title === 'Not public land' && /(^|;)(ST|LG|USFW|USBR|NPS|USACE)\|/.test(';' + (truth[r.id]?.sma ?? []).join(';')));
console.log('"Not public land" shown on land the live SMA layer gives to a public agency:', notPublic.map((r) => r.id).join(' '));
