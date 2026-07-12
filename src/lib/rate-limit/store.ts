/**
 * Edge-safe in-memory rate-limit store (globalThis).
 * Warm Netlify/Node isolates share state; cold starts reset counters
 * (auth backoff still slows attackers within each instance).
 */

export type WindowResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  limit: number;
};

export type BackoffState = {
  failures: number;
  blockedUntil: number;
};

type WindowBucket = {
  hits: number[];
};

type StoreShape = {
  windows: Map<string, WindowBucket>;
  backoff: Map<string, BackoffState>;
  lastPruneAt: number;
};

const STORE_KEY = "__olog_rate_limit_store_v1__";

function getStore(): StoreShape {
  const g = globalThis as typeof globalThis & {
    [STORE_KEY]?: StoreShape;
  };
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = {
      windows: new Map(),
      backoff: new Map(),
      lastPruneAt: Date.now(),
    };
  }
  return g[STORE_KEY];
}

function prune(now: number): void {
  const store = getStore();
  if (now - store.lastPruneAt < 60_000) return;
  store.lastPruneAt = now;

  for (const [key, bucket] of store.windows) {
    if (bucket.hits.length === 0) {
      store.windows.delete(key);
      continue;
    }
    const newest = bucket.hits[bucket.hits.length - 1] ?? 0;
    if (now - newest > 60 * 60_000) {
      store.windows.delete(key);
    }
  }

  for (const [key, state] of store.backoff) {
    if (state.blockedUntil < now && state.failures === 0) {
      store.backoff.delete(key);
    }
  }
}

/** Sliding-window consume. */
export function consumeWindow(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): WindowResult {
  prune(now);
  const store = getStore();
  const cutoff = now - windowMs;
  let bucket = store.windows.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    store.windows.set(key, bucket);
  }

  bucket.hits = bucket.hits.filter((t) => t > cutoff);

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
      limit,
    };
  }

  bucket.hits.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.hits.length),
    retryAfterSec: 0,
    limit,
  };
}

export function getBackoff(key: string): BackoffState {
  return getStore().backoff.get(key) ?? { failures: 0, blockedUntil: 0 };
}

export function setBackoff(key: string, state: BackoffState): void {
  getStore().backoff.set(key, state);
}

export function clearBackoff(key: string): void {
  getStore().backoff.delete(key);
}
