import type { AddProtocolAction } from 'maplibre-gl';
import { FetchSource, PMTiles, Protocol } from 'pmtiles';
import { retrying } from './retry.ts';

/** Reads map tiles out of .pmtiles files, trying again when the server fails, sends something damaged or is halfway through an update. */
export function createTileReader(waits?: number[]): AddProtocolAction {
  const protocol = new Protocol();
  return (request, abort) => retrying(async () => {
    try {
      return await protocol.tile(request, abort);
    } catch (error) {
      // The library remembers a failed read, and would fail every tile in that area until the page is reloaded.
      if (!abort.signal.aborted) {
        for (const url of [...protocol.tiles.keys()]) {
          const source = new FetchSource(url);
          source.mustReload = true; // past the browser's cache, which may hold the damaged piece
          protocol.add(new PMTiles(source));
        }
      }
      throw error;
    }
  }, abort.signal, waits);
}
