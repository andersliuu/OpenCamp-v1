/** Runs task, and again after each wait if it fails, unless the signal says it is no longer wanted. */
export async function retrying<T>(task: (cache: RequestCache) => Promise<T>, signal?: AbortSignal, waits = [500, 1500]): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      // The browser may have kept a damaged answer, so only the first try may use its cache.
      return await task(i ? 'reload' : 'default');
    } catch (error) {
      if (signal?.aborted || i >= waits.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, waits[i]));
    }
  }
}

/** USGS's road server answers "502 Bad Gateway" now and then when busy, and the next try usually works. MapLibre never retries by itself. */
export const fetchRetrying = (url: string, signal: AbortSignal, waits?: number[]): Promise<ArrayBuffer> => retrying(async (cache) => {
  const res = await fetch(url, { signal, cache });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}, signal, waits);

/** One of the site's own data files. */
export const loadData = <T>(file: string, priority?: RequestPriority, waits?: number[]): Promise<T> => retrying(async (cache) => {
  const res = await fetch(`data/${file}`, { priority, cache });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}, undefined, waits);
