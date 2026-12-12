/** USGS's road server answers "502 Bad Gateway" now and then when busy, and the next try usually works. MapLibre never retries by itself. */
export async function fetchRetrying(url: string, signal: AbortSignal, waits = [500, 1500]): Promise<ArrayBuffer> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.arrayBuffer();
    } catch (error) {
      if (signal.aborted || i >= waits.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, waits[i]));
    }
  }
}
