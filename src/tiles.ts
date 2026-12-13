import type { AddProtocolAction } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { retrying } from './retry.ts';

/** Reads map tiles out of .pmtiles files, trying again when the server fails or is halfway through an update. */
export function createTileReader(waits?: number[]): AddProtocolAction {
  const protocol = new Protocol();
  return (request, abort) => retrying(async () => {
    try {
      return await protocol.tile(request, abort);
    } catch (error) {
      // The library remembers a failed read, and would fail every tile in that area until the page is reloaded.
      if (!abort.signal.aborted) protocol.tiles.clear();
      throw error;
    }
  }, abort.signal, waits);
}
