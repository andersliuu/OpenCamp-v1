/** Runs task, and again after each wait if it fails, unless the signal says it is no longer wanted. */
export async function retrying<T>(task: () => Promise<T>, signal: AbortSignal, waits = [500, 1500]): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await task();
    } catch (error) {
      if (signal.aborted || i >= waits.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, waits[i]));
    }
  }
}

/** USGS's road server answers "502 Bad Gateway" now and then when busy, and the next try usually works. MapLibre never retries by itself. */
export const fetchRetrying = (url: string, signal: AbortSignal, waits?: number[]): Promise<ArrayBuffer> => retrying(async () => {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}, signal, waits);
