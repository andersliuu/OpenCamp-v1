import '@fontsource/geist/latin-300.css';
import '@fontsource/geist/latin-400.css';
import '@fontsource/geist/latin-500.css';
import '@fontsource/geist-mono/latin-400.css';
import './colours.css';
import './type.css';
import './style.css';
import { parseCoords } from './geo/coords.ts';
import { loadCell, type CellCoverage } from './geo/cell.ts';
import { cragsAt, type Crag, type CragsFile } from './geo/crags.ts';
import { LandIndex, type IndexFile } from './geo/landIndex.ts';
import { unpack } from './geo/packed.ts';
import { nearbyServices, type ServicesFile } from './geo/services.ts';
import type { NormalsFile } from './normals.ts';
import { cragHit, createMap, fitTo, lngLatAt, onLandDrawn, onMapClick, onMove, onTrouble, setNearestLine, setPin, showCrags, showHome, showLand, showPoint, showServices, showSpots, spotAt, surface } from './map.ts';
import { keepForecast } from './forecast.ts';
import { saveForOffline } from './offline.ts';
import { loadData } from './retry.ts';
import { isSaved, savedSpots, toggleSaved } from './saved.ts';
import { loadSpots, placeSpots } from './spots.ts';
import { setCssPatterns } from './style.ts';
import type { LngLat, PlacedSpot, Spot } from './types.ts';
import { createCellKey } from './ui/cellKey.ts';
import { createChips } from './ui/chips.ts';
import { el } from './ui/el.ts';
import { createGlance } from './ui/glance.ts';
import { cardContent, createHoverCard } from './ui/hoverCard.ts';
import { answerFor, flagFor, placeLines, renderInfo, spoken } from './ui/infoPanel.ts';
import { createLayersMenu, showClimbing } from './ui/layersMenu.ts';
import { createLegend } from './ui/legend.ts';
import { createLiveInfo, formatHeight } from './ui/liveInfo.ts';
import { createLogo } from './ui/logo.ts';
import { createPanel } from './ui/panel.ts';
import { createRules } from './ui/rulesPanel.ts';
import { createSearchBox } from './ui/searchBox.ts';
import { showForecastDate, sourceNotes } from './ui/sources.ts';
import { createSpotList } from './ui/spotList.ts';
import { pressChip } from './ui/shown.ts';
import { createThemeSwitch } from './ui/themeSwitch.ts';

const mapEl = document.getElementById('map')!;
setCssPatterns();
createMap(mapEl);
// Tells the timer in index.html that the app's own script arrived whole.
document.documentElement.dataset.started = '';
document.getElementById('stuck')!.hidden = true;

const reload = el('button', { type: 'button', textContent: 'Reload' });
const update = el('p', { className: 'notice', hidden: true }, 'New version ready', reload);
update.setAttribute('role', 'status');
// An uncoloured map beside a full map key reads as "no public land here", so say that the colours are on their way.
const loading = el('p', { className: 'notice plain', textContent: 'Loading land colours…' });
loading.setAttribute('role', 'status');
onLandDrawn(() => loading.remove());
const notices = el('div', { id: 'notices' }, loading, update);
document.body.append(notices);

function start(dates: Record<string, string>, details: Promise<[IndexFile, Spot[], ServicesFile | null, NormalsFile, CragsFile | null]>) {
  let land: LandIndex | undefined; // undefined until the details have loaded; the map is already usable
  let spots: PlacedSpot[] = [], imported: Spot[] = [];
  let services: ServicesFile | null = null;
  let crags: Crag[] = [];
  let normals: NormalsFile = [];
  let cell: CellCoverage | null = null;
  let online = new AbortController(); // for the questions about the place being shown
  let latest = 0;
  const panel = createPanel(document.getElementById('panel')!, clear);

  // After the land and the details, so that the answer never waits for the weather.
  const forecasts = keepForecast(details);

  /** Those from Google Maps and those saved here: on the map, in the list, and everything that is only there when there are any. */
  function showAllSpots() {
    const had = spots.length > 0;
    spots = placeSpots([...imported, ...savedSpots()], land!);
    if (!had && !spots.length) return;
    showSpots(spots);
    for (const id of ['spots-button', 'spots']) document.getElementById(id)?.remove();
    if (spots.length) rules[1].before(...createSpotList(spots, (spot) => select(spot.lngLat, true, spot)));
    for (const id of ['spots-toggle', 'chip-spots']) document.getElementById(id)!.hidden = !spots.length;
    if (had !== spots.length > 0) redrawKey();
  }

  /** The map key only explains what is on the map: my spots once there are any, and the crags once they have loaded. */
  function redrawKey() {
    const next = createLegend(spots.length > 0, crags.length > 0);
    next.open = legend.open;
    legend.replaceWith(next);
    legend = next;
  }

  const near = (p: LngLat) => (services ? nearbyServices(services, p) : []);

  /** Shows what is at lngLat. The crags that stand exactly there come with it: after a click on their mark, or from a shared link. */
  async function select(lngLat: LngLat, fly: boolean, spot?: Spot) {
    const turn = ++latest;
    online.abort();
    online = new AbortController();
    hover.hide();
    hint.remove();
    try { localStorage.setItem('clicked', '1'); } catch { /* it will be said once more */ }
    setPin(lngLat);
    if (!land) {
      panel.show(el('p', { className: 'loading', textContent: 'Loading the details…' }), 'Loading the details');
      await ready.catch(() => {}); // reported where start() is called
      if (turn === latest && !land) panel.show(el('p', { className: 'loading', textContent: 'The details could not be loaded. Check your connection and reload.' }), 'The details could not be loaded');
      if (turn !== latest || !land) return; // another place was chosen, or the panel closed, meanwhile
    }
    const here = cragsAt(crags, lngLat);
    const report = land.report(lngLat);
    const { nearestBlm, nearestOpen } = report;
    const target = (nearestBlm && !(nearestOpen && nearestOpen.miles < nearestBlm.miles) ? nearestBlm : nearestOpen)?.point ?? null;
    setNearestLine(lngLat, target);
    const said = answerFor(report), flag = flagFor(report);
    setPin(lngLat, said.swatch, flag);
    const glance = createGlance(lngLat, normals);
    const full = createLiveInfo(lngLat, online.signal, spot, normals, forecasts, (state) => {
      glance.update(state);
      if (state.feet !== null) setPin(lngLat, said.swatch, `${flag} · ${formatHeight(state.feet)}`);
    });
    // One from Google Maps is in the list already, and only leaves it there; outside California there is no list to be in.
    const save = (spot && !spot.own) || !(report.agency || report.fieldOffice) ? undefined : { saved: isSaved(lngLat), toggle: () => { const saved = toggleSaved(lngLat, said.where); showAllSpots(); if (saved) pressChip('spots', true); return saved; } };
    panel.show(renderInfo(report, lngLat, { onShowNearest: () => fitTo([lngLat, target!], panel.covered()), onAllRules: () => rules[0].click(), save, noServices: !services, cell, landDate: dates.land }, spot, near(lngLat), { glance: glance.node, full }, here), `${here.length ? `${placeLines(here).name}. ` : ''}${spoken(said)}`);
    showPoint(lngLat, fly, panel.covered());
    history.replaceState(null, '', `#${lngLat[1].toFixed(5)},${lngLat[0].toFixed(5)}`);
  }

  function clear() {
    latest++;
    online.abort();
    setPin(null);
    setNearestLine([0, 0], null);
    history.replaceState(null, '', location.pathname);
  }

  function selectFromHash() {
    const coords = parseCoords(decodeURIComponent(location.hash.slice(1)));
    if (coords && 'lngLat' in coords) select(coords.lngLat, true);
  }

  const hover = createHoverCard(surface(), mapEl, (x, y) => {
    if (!land) return null;
    const spot = spots[spotAt(x, y) ?? -1];
    const crag = spot ? undefined : crags[cragHit(x, y) ?? -1];
    const p = spot?.lngLat ?? (crag ? ([crag[0], crag[1]] as LngLat) : lngLatAt(x, y));
    return cardContent(land.report(p), spot, near(p), crag && cragsAt(crags, p));
  }, panel.covered);
  onMove(hover.hide);

  // Until the first click, and then never again.
  let seen = false;
  try { seen = !!localStorage.getItem('clicked'); } catch { /* storage is blocked */ }
  const hint = el('p', { className: 'notice plain', hidden: seen || !!location.hash, textContent: `${matchMedia('(hover: hover)').matches ? 'Click' : 'Tap'} the map to see if you can camp there` });
  notices.prepend(hint);

  const rules = createRules();
  const forecastDate = () => {
    const newest = forecasts.current(), line = document.getElementById('forecast-date');
    if (newest && line) showForecastDate(line, newest);
  };
  forecasts.onNew(forecastDate, new AbortController().signal); // the menu can be open while it arrives
  let legend = createLegend(false);
  document.getElementById('side')!.prepend(el('div', { id: 'tools', role: 'search' }, createSearchBox(({ lngLat }) => select(lngLat, true).then(panel.focusAnswer), (p) => (land ? answerFor(land.report(p)).swatch : null), createLogo(() => showHome(panel.covered())))));
  document.getElementById('bar')!.append(createChips(rules[0]), el('div', { className: 'group' }, rules[1], createThemeSwitch()));
  document.getElementById('dock')!.append(...createLayersMenu(dates, hover.setEnabled, forecastDate), legend);
  // A click on a spot or a crag puts the pin on it, not beside it.
  onMapClick((lngLat, i, c) => { const spot = spots[i ?? -1], crag = crags[c ?? -1]; select(spot?.lngLat ?? (crag ? [crag[0], crag[1]] : lngLat), false, spot); });
  addEventListener('hashchange', selectFromHash);
  if (!location.hash) showHome(0, false); // now that the tools and the key are there to fit around
  // Esc closes the top thing that is open. Windows and menus close themselves and give the focus back; then the map key, then the panel.
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], :popover-open')) return;
    if (legend.open) { legend.open = false; legend.querySelector('summary')!.focus(); }
    else if (!document.getElementById('panel')!.hidden) { panel.hide(); mapEl.querySelector<HTMLElement>('canvas')!.focus(); }
  });

  // Asked for with the details, so that a place opened from a link has its cell signal too. A small file, and null if it does not load.
  const coverage = loadCell();
  const ready = details.then(async ([index, saved, found, typical, climbing]) => {
    cell = await coverage;
    if (cell) legend.before(createCellKey(cell));
    land = new LandIndex(index);
    services = found;
    normals = typical;
    if (services) showServices(services);
    // Without the file, the app is as it was before it had crags.
    if (climbing) {
      crags = climbing.crags;
      showCrags(climbing);
      showClimbing(climbing.all);
      redrawKey();
    }
    imported = saved;
    showAllSpots();
  });
  const missing = el('div', { className: 'notice', hidden: true });
  missing.setAttribute('role', 'status');
  notices.append(missing);
  onTrouble((failed) => {
    const lines = sourceNotes(failed, dates);
    missing.replaceChildren(...lines.map((line) => el('p', { textContent: line })));
    missing.hidden = !lines.length;
  });

  selectFromHash();
  return ready;
}

try {
  const details = Promise.all([loadData<object>('index.json', 'low').then(unpack), loadSpots(), loadData<ServicesFile>('services.json', 'low').catch((error) => { console.error('Water and services:', error); return null; }),
    loadData<NormalsFile>('normals.json', 'low').catch((error) => { console.error('Typical weather:', error); return []; }),
    loadData<CragsFile>('crags.json', 'low').catch((error) => { console.error('Climbing crags:', error); return null; })]);
  details.catch(() => {}); // reported below, once the map is up
  const [manifest] = await Promise.all([loadData<{ builtAt: string; dates?: Record<string, string> }>('manifest.json'), showLand()]);
  await start({ land: manifest.builtAt, ...manifest.dates }, details);
} catch (error) {
  console.error(error);
  document.body.append(el('p', { className: 'error', textContent: 'Could not load the land data. Check your connection and reload. If you run this yourself, see "Refresh the land data" in the README.' }));
}
// Last, so that saving everything for offline use never slows down the first visit. Also after a failed start: the saved copy is what repairs it.
if (import.meta.env.PROD) saveForOffline((text) => { const line = document.getElementById('offline'); if (line) line.textContent = text; }, (apply) => {
  reload.disabled = false;
  reload.textContent = 'Reload';
  reload.onclick = () => { reload.disabled = true; reload.textContent = 'Updating…'; apply(); };
  update.hidden = false;
});
