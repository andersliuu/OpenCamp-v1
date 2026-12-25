import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchAllFeatures, fetchCount } from '../pipeline/esri.ts';
import { STATE_BBOX, type Source } from '../pipeline/sources.ts';

const src: Source = { key: 't', url: 'https://example.test/MapServer/2', where: "ST='CA'", outFields: ['OBJECTID', 'NAME'], nameField: 'NAME' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const feature = (id: number) => ({ type: 'Feature', properties: { OBJECTID: id }, geometry: { type: 'Point', coordinates: [0, 0] } });

/** Fake ArcGIS layer holding ids 1..total, serving at most `max` per request. */
function fakeLayer({ total, reportedCount = total, max = 2000, pagination = true }: { total: number; reportedCount?: number; max?: number; pagination?: boolean }) {
  const pages: URLSearchParams[] = [];
  const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const p = url.searchParams;
    if (!url.pathname.endsWith('/query')) return json({ advancedQueryCapabilities: { supportsPagination: pagination } });
    if (p.get('returnCountOnly') === 'true') return json({ count: reportedCount });
    const all = Array.from({ length: total }, (_, i) => i + 1);
    if (p.get('returnIdsOnly') === 'true') return json({ objectIdFieldName: 'OBJECTID', objectIds: all });
    pages.push(p);
    const offset = Number(p.get('resultOffset') ?? 0);
    const ids = p.has('objectIds') ? p.get('objectIds')!.split(',').map(Number) : all.slice(offset, offset + max);
    const more = !p.has('objectIds') && offset + max < total;
    return json({ type: 'FeatureCollection', features: ids.map(feature), ...(more && { exceededTransferLimit: true }) });
  });
  return { fetchFn: fetchFn as unknown as typeof fetch, pages };
}

describe('fetchAllFeatures', () => {
  test('follows pages until every feature is fetched', async () => {
    const { fetchFn, pages } = fakeLayer({ total: 4137 });
    const fc = await fetchAllFeatures(src, STATE_BBOX, fetchFn);
    expect(fc.features).toHaveLength(4137);
    expect(pages.map((p) => p.get('resultOffset'))).toEqual(['0', '2000', '4000']);
    for (const p of pages) {
      expect(p.get('f')).toBe('geojson');
      expect(p.get('outSR')).toBe('4326');
      expect(p.get('orderByFields')).toBe('OBJECTID');
      expect(p.get('where')).toBe("ST='CA'");
      expect(p.get('geometry')).toBe(STATE_BBOX.join(','));
    }
  });

  test('fetches by object id in batches of 500 when the layer cannot paginate', async () => {
    const { fetchFn, pages } = fakeLayer({ total: 1200, pagination: false });
    const fc = await fetchAllFeatures(src, STATE_BBOX, fetchFn);
    expect(fc.features).toHaveLength(1200);
    expect(pages.map((p) => p.get('objectIds')!.split(',').length)).toEqual([500, 500, 200]);
  });

  test('rejects with both numbers when the total differs from the service count', async () => {
    const { fetchFn } = fakeLayer({ total: 120, reportedCount: 150 });
    await expect(fetchAllFeatures(src, STATE_BBOX, fetchFn)).rejects.toThrow(/120.*150/);
  });
});

describe('service errors', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test('an error body sent with HTTP 200 rejects, naming the URL', async () => {
    const fetchFn = (async () => json({ error: { code: 500, message: 'boom' } })) as unknown as typeof fetch;
    await expect(fetchCount(src, STATE_BBOX, fetchFn)).rejects.toThrow(src.url);
  });

  test('a 200 response that is not JSON rejects, naming the URL', async () => {
    const fetchFn = (async () => new Response('<html>maintenance</html>')) as unknown as typeof fetch;
    await expect(fetchCount(src, STATE_BBOX, fetchFn)).rejects.toThrow(src.url);
  });

  test('HTTP 503 is retried twice, then rejects', async () => {
    const fetchFn = vi.fn(async () => json({}, 503));
    const result = expect(fetchCount(src, STATE_BBOX, fetchFn as unknown as typeof fetch)).rejects.toThrow(/503.*example\.test/);
    await vi.runAllTimersAsync();
    await result;
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test('a 503 followed by success succeeds', async () => {
    const fetchFn = vi.fn(async () => json({ count: 7 }));
    fetchFn.mockImplementationOnce(async () => json({}, 503));
    const result = fetchCount(src, STATE_BBOX, fetchFn as unknown as typeof fetch);
    await vi.runAllTimersAsync();
    expect(await result).toBe(7);
  });
});
