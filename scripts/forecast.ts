// Publishes the forecast that pipeline/forecast.py made, on a branch of its own that is meant to hold a single commit:
// four files a day would otherwise add gigabytes a year, and a push to gh-pages would redeploy the whole site.
//   node scripts/forecast.ts due               is a newer run worth looking for? Writes due= and live= to $GITHUB_OUTPUT
//   node scripts/forecast.ts check <file>      checks a file with the app's own reader, and publishes nothing
//   node scripts/forecast.ts publish <file>    checks it and pushes it
//   node scripts/forecast.ts watch             opens an issue when the live forecast is over a day old, and closes it when it recovers
// It reads the live file from git, because the web address can be 5 minutes behind.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hrrr, type PointForecast } from '../src/hrrr.ts';

const HOUR = 3_600_000;
const BRANCH = 'forecast', FILE = 'hrrr.bin.gz';
const LARGEST = 6_000_000; // bytes; the aim is 3 MB, and a stormy week with smoke comes close to it
export const STALE = 24 * HOUR;
const OLD_NEWS = 'it is not newer than the live one';
const ISSUE = 'The weather forecast has stopped updating';
/** Spread over the state: a file that has no numbers for one of these is not California's. */
const PLACES: [string, [number, number]][] = [['Crescent City', [-124.2, 41.76]], ['Alturas', [-120.54, 41.49]], ['Sacramento', [-121.49, 38.58]], ['Bishop', [-118.4, 37.36]], ['Los Angeles', [-118.24, 34.05]], ['Needles', [-114.61, 34.85]], ['El Centro', [-115.56, 32.79]]];

/** The newest run that can be finished by now: they start at 00, 06, 12 and 18 UTC and take about 2 hours. */
export const newestRun = (now: number) => Math.floor((now - 1.75 * HOUR) / (6 * HOUR)) * 6 * HOUR;

/** Why a file must not be published, or null when it may. The pipeline checked NOAA's numbers; this checks what the app will show. */
export async function problem(file: Uint8Array<ArrayBuffer>, live: number | null, now: number): Promise<string | null> {
  if (file.length > LARGEST) return `${file.length} bytes is too large`;
  let forecast: Hrrr;
  try { forecast = await Hrrr.read(file); } catch (error) { return `the app cannot read it: ${(error as Error).message}`; }
  if (forecast.run > now || now - forecast.run > STALE) return `its run is from ${new Date(forecast.run).toISOString()}`;
  if (live !== null && forecast.run <= live) return OLD_NEWS;
  if (forecast.end - forecast.run !== 48 * HOUR) return 'it does not cover 48 hours';
  for (const [name, place] of PLACES) {
    const found = forecast.at(place);
    if (!found) return `it has nothing for ${name}`;
    if (!found.halves.some((h) => h.kind === 'night') || !found.halves.some((h) => h.kind === 'day')) return 'it has no whole night or day';
    if (!sensible(found)) return `its numbers for ${name} are impossible`;
  }
  return null;
}
const sensible = ({ steps, halves }: PointForecast) => [...steps, ...halves].every((s) =>
  s.low >= -40 && s.high <= 135 && s.low <= s.high && s.wind >= 0 && s.wind <= 200 && s.gust >= 0 && s.gust <= 200 && s.rain >= 0 && s.snow >= 0 && s.cloud <= 100 && s.smoke >= 0);

const git = (args: string[], cwd?: string) => execFileSync('git', args, { cwd, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] });
const gh = (...args: string[]) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

/** The run that is live, or null when there is no forecast yet or it cannot be read, so that any good one may replace it. */
async function liveRun(): Promise<number | null> {
  if (!git(['ls-remote', '--heads', 'origin', BRANCH]).toString().trim()) return null;
  git(['fetch', '-q', '--depth', '1', 'origin', BRANCH]);
  try {
    return (await Hrrr.read(new Uint8Array(git(['show', `FETCH_HEAD:${FILE}`])))).run;
  } catch (error) {
    console.log(`The live file cannot be read: ${(error as Error).message}`);
    return null;
  }
}
const stamp = (at: number) => `${new Date(at).toISOString().slice(0, 16)}Z`;

/** Puts the file on the branch, from a new repository, so that its history never grows. */
async function push(file: Uint8Array<ArrayBuffer>): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'forecast-')), { run } = await Hrrr.read(file);
  writeFileSync(join(folder, FILE), file);
  writeFileSync(join(folder, 'README.md'), 'The weather file OpenCamp keeps for offline use, made from NOAA\'s HRRR model by `.github/workflows/forecast.yml`. This branch has no history. See "The forecast" in the README on `main`.\n');
  const [name, email, origin] = [['config', 'user.name'], ['config', 'user.email'], ['remote', 'get-url', 'origin']].map((args) => git(args).toString().trim());
  git(['init', '-q', '-b', BRANCH], folder);
  git(['config', 'user.name', name], folder);
  git(['config', 'user.email', email], folder);
  git(['add', '-A'], folder);
  git(['commit', '-q', '-m', `Forecast from the ${stamp(run)} run`], folder);
  // NOT FINISHED: an ordinary push only works while the branch does not exist yet. Replacing it is a decision for the owner: see the 1.5.0 report.
  git(['push', '-q', origin, BRANCH], folder);
  console.log(`Published the run of ${stamp(run)}, ${(file.length / 1e6).toFixed(2)} MB.`);
}

if (import.meta.main) {
  const [command, path] = process.argv.slice(2);
  const now = Date.now(), live = await liveRun();
  console.log(`Live now: ${live === null ? 'no forecast' : `the run of ${stamp(live)}`}`);
  if (command === 'due') {
    const due = live === null || live < newestRun(now);
    console.log(due ? `The run of ${stamp(newestRun(now))} should be ready.` : 'Nothing newer can be ready yet.');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\nlive=${live === null ? '' : stamp(live)}\n`);
  } else if (command === 'check' || command === 'publish') {
    if (statSync(path).size > LARGEST) throw new Error('The file is too large. The old forecast stays.');
    const file = new Uint8Array(readFileSync(path));
    const wrong = await problem(file, live, now);
    if (wrong === OLD_NEWS) console.log(`Nothing to do: ${wrong}.`);
    else if (wrong) throw new Error(`Not published: ${wrong}. The old forecast stays.`);
    else if (command === 'check') console.log('This file may be published.');
    else await push(file);
  } else if (command === 'watch') {
    // Only the issues it opened itself: a visitor's own report is not its to close.
    const open = gh('issue', 'list', '--state', 'open', '--search', `"${ISSUE}" in:title author:app/github-actions`, '--json', 'number', '--jq', '.[].number').split('\n').filter(Boolean);
    const stale = live === null || now - live > STALE;
    if (stale && !open.length) {
      gh('issue', 'create', '--title', ISSUE, '--body', `${live === null ? 'There is no readable forecast on the `forecast` branch.' : `The live forecast is from ${stamp(live)}, over 24 hours ago.`} The app says how old it is, and uses the National Weather Service once its hours have passed.\n\nLook at the last runs of "Forecast" on the Actions tab. This closes by itself when a new forecast is published.`);
    }
    if (!stale) for (const number of open) gh('issue', 'close', number, '--comment', `Working again: the live forecast is from ${stamp(live!)}.`);
    console.log(stale ? 'Too old.' : 'Fresh enough.');
  } else throw new Error('Usage: node scripts/forecast.ts due | check <file> | publish <file> | watch');
}
