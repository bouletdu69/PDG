import { useEffect } from 'react';

export interface WakeLockSentinelLike {
  released?: boolean;
  release(): Promise<void>;
}

export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface VisibilityDocLike {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface WakeLockController {
  start(): Promise<void>;
  stop(): Promise<void>;
  handleVisibilityChange(): Promise<void>;
  isActive(): boolean;
}

export function createWakeLockController(options?: {
  readonly wakeLock?: WakeLockLike | null;
  readonly doc?: VisibilityDocLike | null;
}): WakeLockController {
  const wakeLock =
    options?.wakeLock !== undefined
      ? options.wakeLock
      : typeof navigator !== 'undefined' && 'wakeLock' in navigator
        ? ((navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock ?? null)
        : null;
  const doc =
    options?.doc !== undefined
      ? options.doc
      : typeof document !== 'undefined'
        ? document
        : null;

  let sentinel: WakeLockSentinelLike | null = null;
  let stopped = false;
  let listenerAttached = false;
  let generation = 0;

  const releaseSentinel = async (target: WakeLockSentinelLike | null): Promise<void> => {
    if (!target) {
      return;
    }
    try {
      await target.release();
    } catch {
      // Ignorer le rejet de libération tardive.
    }
  };

  const acquire = async (forceReplace = false): Promise<void> => {
    if (stopped || !wakeLock || typeof wakeLock.request !== 'function') {
      return;
    }
    if (!forceReplace && sentinel && !sentinel.released) {
      return;
    }
    const reqGen = ++generation;
    const previous = sentinel;
    sentinel = null;
    if (previous) {
      await releaseSentinel(previous);
    }
    if (stopped || reqGen !== generation) {
      return;
    }
    try {
      const next = await wakeLock.request('screen');
      if (stopped || reqGen !== generation) {
        await releaseSentinel(next);
        return;
      }
      sentinel = next;
    } catch {
      // Tolérance aux pannes : permission refusée, mode économie d'énergie ou navigateur non compatible.
      if (reqGen === generation) {
        sentinel = null;
      }
    }
  };

  const handleVisibilityChange = async (): Promise<void> => {
    if (stopped) {
      return;
    }
    if (doc && doc.visibilityState === 'visible') {
      await acquire(true);
    }
  };

  const onVisibilityEvent = () => {
    void handleVisibilityChange();
  };

  const start = async (): Promise<void> => {
    stopped = false;
    if (doc && !listenerAttached) {
      doc.addEventListener('visibilitychange', onVisibilityEvent);
      listenerAttached = true;
    }
    await acquire();
  };

  const stop = async (): Promise<void> => {
    stopped = true;
    generation += 1;
    if (doc && listenerAttached) {
      doc.removeEventListener('visibilitychange', onVisibilityEvent);
      listenerAttached = false;
    }
    const current = sentinel;
    sentinel = null;
    await releaseSentinel(current);
  };

  return {
    start,
    stop,
    handleVisibilityChange,
    isActive: () => Boolean(sentinel && !sentinel.released),
  };
}

/**
 * Maintient l'écran allumé pendant une partie locale (`E03-REQ-07`) si l'API `navigator.wakeLock` est supportée.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const controller = createWakeLockController();
    void controller.start();
    return () => {
      void controller.stop();
    };
  }, [active]);
}
