import './style.css';
import { parseCoords } from './geo/coords.ts';
import { LandIndex, type IndexFile } from './geo/landIndex.ts';
import { createMap, fitTo, onMapClick, setNearestLine, setPin, showLand, showPoint, showSpots } from './map.ts';
import { loadSpots, placeSpots } from './spots.ts';
import type { LngLat, Spot } from './types.ts';
import { el } from './ui/el.ts';
import { renderInfo } from './ui/infoPanel.ts';
import { createLegend } from './ui/legend.ts';
import { createRules } from './ui/rulesPanel.ts';
import { createSearchBox } from './ui/searchBox.ts';
import { createSpotList } from './ui/spotList.ts';

const mapEl = document.getElementById('map')!;
const panel = document.getElementById('panel')!;
createMap(mapEl);

async function load<T>(file: string): Promise<T> {
  const res = await fetch(`/data/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}

function start(index: IndexFile, builtAt: string, saved: Spot[]) {
  const land = new LandIndex(index);
  const spots = placeSpots(saved, land);

  function select(lngLat: LngLat, fly: boolean, spot?: Spot) {
    const report = land.report(lngLat);
    const target = (report.nearestBlm ?? report.nearestOpen)?.point ?? null;
    setPin(lngLat);
    setNearestLine(lngLat, target);
    panel.replaceChildren(renderInfo(report, lngLat, { onShowBoth: () => fitTo([lngLat, target!]), onClose: clear }, spot));
    panel.hidden = false;
    panel.scrollTop = 0;
    showPoint(lngLat, fly);
    history.replaceState(null, '', `#${lngLat[1].toFixed(5)},${lngLat[0].toFixed(5)}`);
  }

  function clear() {
    panel.hidden = true;
    setPin(null);
    setNearestLine([0, 0], null);
    history.replaceState(null, '', location.pathname);
  }

  function selectFromHash() {
    const coords = parseCoords(decodeURIComponent(location.hash.slice(1)));
    if (coords && 'lngLat' in coords) select(coords.lngLat, true);
  }

  const searchBox = createSearchBox(({ lngLat }) => select(lngLat, true));
  searchBox.append(createRules());
  if (spots.length) {
    showSpots(spots);
    searchBox.append(createSpotList(spots, (spot) => select(spot.lngLat, true, spot)));
  }
  mapEl.append(createLegend(builtAt, spots.length > 0), searchBox);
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
