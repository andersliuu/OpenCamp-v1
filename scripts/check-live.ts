// Downloads every file of the live site several times over and compares each with the hash in the live sw.js.
// node scripts/check-live.ts [address] [rounds] [seconds between rounds]
import { createHash } from 'node:crypto';

const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const PIECE = 16384; // the map reader's first read of a .pmtiles file

/** What arrived wrong, one line per file and round. Empty when the site is whole. */
export async function checkLive(base: string, rounds = 5, pause = 5000, get: typeof fetch = fetch): Promise<string[]> {
  const bad: string[] = [];
  // GitHub's servers keep a copy for 10 minutes and ignore ?query, so there is no way past a bad copy. Asking again can reach another server, hence the rounds.
  const ask = async (path: string, range?: string) => {
    const res = await get(new URL(path, base), { headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache', ...(range ? { Range: range } : {}) } });
    return { status: res.status, body: new Uint8Array(await res.arrayBuffer()) };
  };
  for (let round = 1; round <= rounds; round++) {
    const wrong = (path: string, what: string) => bad.push(`round ${round}: ${path}: ${what}`);
    const worker = await ask('sw.js').catch((error) => ({ status: 0, body: new TextEncoder().encode(String(error)) }));
    const files = /const FILES = (\{.*?\});/.exec(new TextDecoder().decode(worker.body))?.[1];
    if (!files) wrong('sw.js', `HTTP ${worker.status}, ${worker.body.length} bytes, no list of files`);
    else await Promise.all(Object.entries(JSON.parse(files) as Record<string, string>).map(async ([path, wanted]) => {
      try {
        const whole = await ask(path);
        if (whole.status !== 200 || sha(whole.body) !== wanted) return wrong(path, `HTTP ${whole.status}, ${whole.body.length} bytes, not the file of this version`);
        if (!path.endsWith('.pmtiles')) return;
        const piece = await ask(path, `bytes=0-${PIECE - 1}`);
        if (piece.status !== 206 || Buffer.compare(piece.body, whole.body.subarray(0, PIECE))) wrong(path, `its first ${PIECE} bytes came as HTTP ${piece.status}, ${piece.body.length} bytes`);
      } catch (error) {
        wrong(path, String(error));
      }
    }));
    if (round < rounds) await new Promise((resolve) => setTimeout(resolve, pause));
  }
  return bad;
}

if (import.meta.main) {
  const [base = 'https://andersliuu.github.io/OpenCamp-v1/nevada/', rounds = '5', pause = '5'] = process.argv.slice(2);
  const bad = await checkLive(base, Number(rounds), Number(pause) * 1000);
  if (bad.length) {
    console.error(`LIVE SITE IS BROKEN: ${bad.length} wrong answers from ${base}\n${bad.join('\n')}`);
    process.exit(1);
  }
  console.log(`Live site is whole: every file right in ${rounds} rounds (${base}).`);
}
