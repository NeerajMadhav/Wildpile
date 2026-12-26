/**
 * Limits how often something may happen, per phone or per address. Protects rooms from floods and code guessing.
 * `allow(key)` uses up one try; `allow(key, 0)` only asks whether any are left.
 */
export function createLimiter({ perMinute, burst, now = Date.now, maxKeys = 10_000 }) {
  const buckets = new Map();
  return function allow(key, cost = 1) {
    const time = now();
    const bucket = buckets.get(key) ?? { tokens: burst, time };
    bucket.tokens = Math.min(burst, bucket.tokens + ((time - bucket.time) / 60_000) * perMinute);
    bucket.time = time;
    const isAllowed = bucket.tokens >= 1;
    if (isAllowed) bucket.tokens -= cost;
    // Re-adding keeps the map in order of last use, so the oldest are dropped first.
    buckets.delete(key);
    buckets.set(key, bucket);
    if (buckets.size > maxKeys) buckets.delete(buckets.keys().next().value);
    return isAllowed;
  };
}
