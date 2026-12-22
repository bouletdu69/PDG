export interface SlidingWindowRule {
  readonly max: number;
  readonly windowMs: number;
}

export interface RoomRateLimiterOptions {
  readonly maxKeys?: number;
  readonly now?: () => number;
}

export interface RoomRateLimiter {
  consume(bucket: string, key: string, rule: SlidingWindowRule): boolean;
  prune(): void;
  size(): number;
}

const DEFAULT_MAX_KEYS = 4096;

/**
 * Limiteur de débit en mémoire borné (fenêtre glissante) pour protéger
 * les événements Socket.IO (`AD-9`) sans risque de fuite mémoire sur `cdi-app` (`256 Mo`).
 */
export function createRoomRateLimiter(options: RoomRateLimiterOptions = {}): RoomRateLimiter {
  const maxKeys = options.maxKeys ?? DEFAULT_MAX_KEYS;
  const now = options.now ?? (() => Date.now());
  const buckets = new Map<string, number[]>();

  function pruneWindow(timestamps: number[], cutoff: number): number[] {
    let firstValid = 0;
    while (firstValid < timestamps.length) {
      const ts = timestamps[firstValid];
      if (ts !== undefined && ts > cutoff) {
        break;
      }
      firstValid += 1;
    }
    return firstValid === 0 ? timestamps : timestamps.slice(firstValid);
  }

  function evictOldestIfFull(): void {
    if (buckets.size < maxKeys) {
      return;
    }
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }

  function consume(bucket: string, key: string, rule: SlidingWindowRule): boolean {
    const currentMs = now();
    const cutoff = currentMs - rule.windowMs;
    const compositeKey = `${bucket}:${key}`;
    const existing = buckets.get(compositeKey);
    const active = existing ? pruneWindow(existing, cutoff) : [];

    if (active.length >= rule.max) {
      buckets.delete(compositeKey);
      buckets.set(compositeKey, active);
      return false;
    }

    if (!existing) {
      evictOldestIfFull();
    }
    active.push(currentMs);
    buckets.delete(compositeKey);
    buckets.set(compositeKey, active);
    return true;
  }

  function prune(): void {
    const currentMs = now();
    // Garde une fenêtre maximale de 5 minutes pour le nettoyage périodique.
    const maxCutoff = currentMs - 5 * 60 * 1000;
    for (const [key, timestamps] of buckets) {
      const active = pruneWindow(timestamps, maxCutoff);
      if (active.length === 0) {
        buckets.delete(key);
      } else if (active.length !== timestamps.length) {
        buckets.set(key, active);
      }
    }
  }

  return {
    consume,
    prune,
    size: () => buckets.size,
  };
}
