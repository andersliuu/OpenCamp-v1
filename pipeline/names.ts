// Names as the agencies store them carry field codes, abbreviations, stray spaces and cut-off words. This makes them readable, for
// display only: process.ts cleans them after every rule has been matched by the stored name, and compare.ts cleans both sides.

const LONGEST = 40; // the Forest Service's names stop here, in the middle of a word if need be
/** The last word of a name that was cut off, where it can only be one word. */
const ENDINGS: [RegExp, string][] = [
  [/ And Interpretive$/, ''], [/ Interpretive S(i|it)?$/, ' Interpretive Site'], [/ Trailh(e|ea)?$/, ' Trailhead'], [/ Trai$/, ' Trail'], [/ Cam$/, ' Camp'],
  [/ Campgr(o|ou|oun)?$/, ' Campground'], [/ Visitor Cent(e)?$/, ' Visitor Center'], [/ Gard(e)?$/, ' Garden'], [/ Special Interes$/, ' Special Interest Area'],
];

const SHORT: [RegExp, string][] = [[/\bRoad\b/gi, 'Rd'], [/\bHighway\b/gi, 'Hwy'], [/\bCampground\b/gi, 'Camp'], [/\bMountain\b/gi, 'Mtn']];
/** A road's name as written along its line: short, in normal letters, without the record number some start with. Its number where it has no name; the signs on dirt roads often have only that. */
export function roadName(stored: unknown, ...numbers: unknown[]): { name?: string; num?: string } {
  const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const num = numbers.map(clean).find(Boolean);
  let name = clean(stored).replace(/^\w*\d\w*: ?/, '');
  if (!/[a-z]/.test(name)) name = name.replace(/[A-Z][A-Z']+/g, (word, at: number) => (/\d/.test(name[at - 1] ?? '') || /\d/.test(name[at + word.length] ?? '') || /^(OHV|[A-Z]{2})$/.test(word) && !/^(RD|MT|ST|DR|LN|OF|TO|IN|ON)$/.test(word) ? word : word[0] + word.slice(1).toLowerCase()));
  for (const [long, short] of SHORT) name = name.replace(long, short);
  if (!name) return num ? { name: num } : {};
  return { name, ...(num && num !== name && { num }) };
}

export function displayName(stored: string): string {
  let name = stored;
  // Cut off: finish the last word, or drop an unclosed bracket.
  if (name.length === LONGEST) {
    for (const [cut, whole] of ENDINGS) name = name.replace(cut, whole);
    name = name.replace(/\s*-?\s*\([^)]*$/, '');
  }
  name = name.replace(/\s+W\*$/, '').replace(/\s+/g, ' ').trim();
  name = name.replace(/\( /g, '(').replace(/ \)/g, ')').replace(/(\S)\/ /g, '$1/');
  if (/[A-Z]{4}/.test(name) && !/[a-z]/.test(name)) name = name.toLowerCase().replace(/(^|[\s(/-])[a-z]/g, (c) => c.toUpperCase()).replace(/ Usfs$/, ' (USFS)');
  return name
    .replace(/ Centroid$/, '') // a point in the middle of an area
    .replace(/ (Trailhead)? ?\d\d[EWNS]\d\d[A-Z]?$/, (_, word) => (word ? ` ${word}` : '')) // a trail's number
    .replace(/ \(minor\)$/, '')
    .replace(/\(Ohv\)|\bOhv\b/g, 'OHV')
    .replace(/\bPct\b/, 'PCT')
    .replace(/ Th \(Trailhead\)$| Th$/, ' Trailhead')
    .replace(/\bC[Gg]\b/g, 'Campground')
    .replace(/\bPg&e\b/, 'PG&E')
    .replace(/\bPg Picnic Area\b/, 'Picnic Area')
    .replace(/\bPg\b/g, 'Picnic Ground')
    .replace(/'S\b/g, "'s")
    .replace(/ - Yp(\d+)$/, ' - Yellow Post Site $1')
    .replace(/\(([a-z])/g, (_, letter) => `(${letter.toUpperCase()}`)
    .replace(/\(Ca\)$/, '(CA)');
}
