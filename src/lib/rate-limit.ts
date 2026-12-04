/**
 * Small fixed-window rate limiter kept in memory.
 * Good enough for a single server; swap for Redis when running several instances.
 */
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryInSec: number } {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    return { ok: true, retryInSec: 0 };
  }
  h.count++;
  return { ok: h.count <= limit, retryInSec: Math.ceil((h.resetAt - now) / 1000) };
}

/** Clear a key, e.g. after a successful sign-in so only failed attempts count. */
export function resetRateLimit(key: string) {
  hits.delete(key);
}
