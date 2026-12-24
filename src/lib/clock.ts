let serverOffsetMs = 0;
let syncedOnce = false;

export async function syncServerClock(): Promise<number> {
  try {
    const t0 = Date.now();
    const res = await fetch('/api/server-time', { cache: 'no-store' });
    if (!res.ok) return serverOffsetMs;
    const data = (await res.json()) as { nowMs: number };
    const t1 = Date.now();
    const rtt = t1 - t0;
    const estimatedServerNow = data.nowMs + Math.round(rtt / 2);
    serverOffsetMs = estimatedServerNow - t1;
    syncedOnce = true;
  } catch {
    // Graceful fallback if dev server route is unreachable
  }
  return serverOffsetMs;
}

export function getServerNowMs(): number {
  return Date.now() + serverOffsetMs;
}

export function isClockSynced(): boolean {
  return syncedOnce;
}
