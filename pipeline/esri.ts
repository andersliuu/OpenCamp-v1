import type { Feature, FeatureCollection } from 'geojson';
import type { Source } from './sources.ts';

type BBox = [number, number, number, number];

async function getJson(url: string, fetchFn: typeof fetch): Promise<any> {
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await fetchFn(url, { signal: AbortSignal.timeout(180_000) });
    if (res.ok) break;
    if (attempt === 2) throw new Error(`HTTP ${res.status} from ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** attempt));
  }
  const text = await res.text();
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`Response is not JSON (${text.slice(0, 80)}) from ${url}`);
  }
  // ArcGIS reports errors with HTTP 200.
  if (body.error) throw new Error(`Service error ${JSON.stringify(body.error)} from ${url}`);
  return body;
}

function queryUrl(src: Source, bbox: BBox, params: Record<string, string>): string {
  return `${src.url}/query?${new URLSearchParams({
    where: src.where,
    geometry: bbox.join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    ...params,
  })}`;
}

export async function fetchCount(src: Source, bbox: BBox, fetchFn: typeof fetch = fetch): Promise<number> {
  const body = await getJson(queryUrl(src, bbox, { returnCountOnly: 'true', f: 'json' }), fetchFn);
  if (typeof body.count !== 'number') throw new Error(`No count in response from ${src.url}`);
  return body.count;
}

export async function fetchAllFeatures(src: Source, bbox: BBox, fetchFn: typeof fetch = fetch): Promise<FeatureCollection> {
  const geo = { f: 'geojson', outFields: src.outFields.join(','), outSR: '4326', geometryPrecision: '6' };
  const meta = await getJson(`${src.url}?f=json`, fetchFn);
  const expected = await fetchCount(src, bbox, fetchFn);
  const features: Feature[] = [];

  if (meta.advancedQueryCapabilities?.supportsPagination) {
    // Paging to the expected count, not to the exceededTransferLimit flag, means a
    // response that omits the flag cannot silently end the download early.
    while (features.length < expected) {
      const page = await getJson(queryUrl(src, bbox, { ...geo, orderByFields: 'OBJECTID', resultOffset: String(features.length) }), fetchFn);
      if (!page.features?.length) break;
      features.push(...page.features);
    }
  } else {
    const { objectIds } = await getJson(queryUrl(src, bbox, { returnIdsOnly: 'true', f: 'json' }), fetchFn);
    for (let i = 0; i < (objectIds ?? []).length; i += 500) {
      const page = await getJson(queryUrl(src, bbox, { ...geo, objectIds: objectIds.slice(i, i + 500).join(',') }), fetchFn);
      features.push(...(page.features ?? []));
    }
  }

  if (features.length !== expected) throw new Error(`Fetched ${features.length} features but the service reports ${expected}: ${src.url}`);
  return { type: 'FeatureCollection', features };
}
