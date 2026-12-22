// The rules in rules/ are written by hand, so nothing can refresh them. This lists the ones to read again:
// orders that have ended or end within 45 days, and source pages that stopped answering. Prints Markdown; exits 1 when there is something to do.
//   node scripts/watch-rules.ts [--offline]   (--offline skips the pages)
import { readFileSync } from 'node:fs';

const DAYS = 45;
export interface Rule { name: string; sourceUrl: string; expires?: string }

export function rules(): Rule[] {
  const overrides: { match: Record<string, string>; sourceUrl: string; expires?: string }[] = JSON.parse(readFileSync('rules/overrides.json', 'utf8'));
  const areas: { features: { properties: Rule }[] } = JSON.parse(readFileSync('rules/areas.geojson', 'utf8'));
  return [...overrides.map(({ match, sourceUrl, expires }) => ({ name: Object.values(match).join(' '), sourceUrl, expires })), ...areas.features.map(({ properties: { name, sourceUrl, expires } }) => ({ name, sourceUrl, expires }))];
}

/** Rules whose order has ended, or ends within `days` of today (YYYY-MM-DD), soonest first. */
export function ending(all: Rule[], today: string, days = DAYS): Rule[] {
  const limit = new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  return all.filter((r) => r.expires && r.expires <= limit).sort((a, b) => a.expires!.localeCompare(b.expires!));
}

/** The pages that no longer answer, each with what came back. One request every two seconds, and a second try before giving up on one. */
export async function deadPages(urls: string[], get: typeof fetch = fetch, pause = 2000): Promise<string[]> {
  const dead: string[] = [];
  for (const url of urls) {
    let problem = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await get(url, { redirect: 'follow', signal: AbortSignal.timeout(60_000), headers: { 'User-Agent': 'Mozilla/5.0 (rule page check, once a month)' } });
        problem = res.ok ? '' : `HTTP ${res.status}`;
      } catch (error) {
        problem = (error as Error).message;
      }
      await new Promise((resolve) => setTimeout(resolve, pause));
      if (!problem) break;
    }
    if (problem) dead.push(`${url} (${problem})`);
  }
  return dead;
}

if (import.meta.main) {
  const today = new Date().toISOString().slice(0, 10);
  const all = rules();
  const soon = ending(all, today);
  const dead = process.argv.includes('--offline') ? [] : await deadPages([...new Set(all.map((r) => r.sourceUrl))]);
  if (!soon.length && !dead.length) console.log(`Nothing to recheck: no rule ends within ${DAYS} days, and all ${new Set(all.map((r) => r.sourceUrl)).size} pages answer.`);
  else {
    console.log([
      ...(soon.length ? [`## Orders that have ended or end within ${DAYS} days`, '', 'Read each page, then update `rules/` and the Recheck table in `docs/data-notes.md`. Until then the app keeps the rule as strict as it was and says the order has ended.', '',
        ...soon.map((r) => `- ${r.expires! < today ? '**Ended**' : 'Ends'} ${r.expires}: ${r.name} — ${r.sourceUrl}`), ''] : []),
      ...(dead.length ? ['## Rule pages that stopped answering', '', 'The rule may have moved or been withdrawn. Find its new page and update `sourceUrl`.', '', ...dead.map((d) => `- ${d}`)] : []),
    ].join('\n'));
    process.exit(1);
  }
}
