/**
 * Sliding-window counter per key, in memory. Returns the seconds to wait, or
 * 0 if allowed. With `record` false it only checks (so a caller combining
 * several limits records a hit only once every limit allows the call).
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now(), record = true): number => {
    // Forget idle keys now and then, so many distinct keys cannot pile up.
    if (hits.size > 1_000) {
      for (const [k, times] of hits) if (!times.some((t) => now - t < windowMs)) hits.delete(k);
    }
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    }
    if (record) recent.push(now);
    hits.set(key, recent);
    return 0;
  };
}
