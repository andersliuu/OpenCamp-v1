import './style.css';
import type { IndexFile } from './geo/landIndex.ts';
import { createMap, flyTo, setPin, showLand } from './map.ts';
import { createLegend } from './ui/legend.ts';
import { createSearchBox } from './ui/searchBox.ts';

const mapEl = document.getElementById('map')!;
createMap(mapEl);

async function load<T>(file: string): Promise<T> {
  const res = await fetch(`/data/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}

try {
  const [index, manifest] = await Promise.all([load<IndexFile>('index.json'), load<{ builtAt: string }>('manifest.json')]);
  mapEl.append(createLegend(manifest.builtAt), createSearchBox(({ lngLat }) => {
    setPin(lngLat);
    flyTo(lngLat);
  }));
  await showLand(index);
} catch (error) {
  console.error(error);
  mapEl.append(Object.assign(document.createElement('p'), { className: 'error', textContent: 'Could not load the BLM data. Run "npm run data:all", then reload.' }));
}
