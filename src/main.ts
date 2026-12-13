import '@fontsource/public-sans/latin-400.css';
import '@fontsource/public-sans/latin-600.css';
import './style.css';
import { parseCoords } from './geo/coords.ts';
import { LandIndex, type IndexFile } from './geo/landIndex.ts';
import { createMap, fitTo, lngLatAt, onMapClick, onMove, setNearestLine, setPin, showLand, showPoint, showSpots, spotAt, surface } from './map.ts';
import { loadSpots, placeSpots } from './spots.ts';
import { setCssPatterns } from './style.ts';
import type { LngLat, Spot } from './types.ts';
import { el } from './ui/el.ts';
import { cardContent, createHoverCard } from './ui/hoverCard.ts';
import { renderInfo } from './ui/infoPanel.ts';
import { createLayersMenu } from './ui/layersMenu.ts';
import { createLegend } from './ui/legend.ts';
import { createPanel } from './ui/panel.ts';
import { createRules } from './ui/rulesPanel.ts';
import { createSearchBox } from './ui/searchBox.ts';
import { createSpotList } from './ui/spotList.ts';

const mapEl = document.getElementById('map')!;
setCssPatterns();
createMap(mapEl);

async function load<T>(file: string): Promise<T> {
  const res = await fetch(`data/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}

function start(index: IndexFile, builtAt: string, saved: Spot[]) {
  const land = new LandIndex(index);
  const spots = placeSpots(saved, land);
  const panel = createPanel(document.getElementById('panel')!, clear);

  function select(lngLat: LngLat, fly: boolean, spot?: Spot) {
    const report = land.report(lngLat);
    const { nearestBlm, nearestOpen } = report;
    const target = (nearestBlm && !(nearestOpen && nearestOpen.miles < nearestBlm.miles) ? nearestBlm : nearestOpen)?.point ?? null;
    setPin(lngLat);
    setNearestLine(lngLat, target);
    hover.hide();
    panel.show(renderInfo(report, lngLat, { onShowBoth: () => fitTo([lngLat, target!], panel.covered()) }, spot));
    showPoint(lngLat, fly, panel.covered());
    history.replaceState(null, '', `#${lngLat[1].toFixed(5)},${lngLat[0].toFixed(5)}`);
  }

  function clear() {
    setPin(null);
    setNearestLine([0, 0], null);
    history.replaceState(null, '', location.pathname);
  }

  function selectFromHash() {
    const coords = parseCoords(decodeURIComponent(location.hash.slice(1)));
    if (coords && 'lngLat' in coords) select(coords.lngLat, true);
  }

  if (spots.length) showSpots(spots);
  const hover = createHoverCard(surface(), mapEl, (x, y) => {
    const spot = spots[spotAt(x, y) ?? -1];
    return cardContent(land.report(spot?.lngLat ?? lngLatAt(x, y)), spot);
  }, panel.covered);
  onMove(hover.hide);
  const toolbar = el('div', { id: 'toolbar' },
    ...createLayersMenu(builtAt, spots.length > 0, hover.setEnabled),
    ...(spots.length ? createSpotList(spots, (spot) => select(spot.lngLat, true, spot)) : []),
    ...createRules());
  mapEl.append(el('div', { id: 'tools' }, createSearchBox(({ lngLat }) => select(lngLat, true)), toolbar), createLegend(spots.length > 0));
  onMapClick((lngLat, i) => (i === undefined ? select(lngLat, false) : select(spots[i].lngLat, false, spots[i])));
  addEventListener('hashchange', selectFromHash);
  selectFromHash();
}

try {
  const [index, manifest, spots] = await Promise.all([
    load<IndexFile>('index.json'),
    load<{ builtAt: string }>('manifest.json'),
    loadSpots(),
  ]);
  await showLand(index);
  start(index, manifest.builtAt, spots);
} catch (error) {
  console.error(error);
  mapEl.append(el('p', { className: 'error', textContent: 'Could not load the BLM data. Run "npm run data:all", then reload.' }));
}
