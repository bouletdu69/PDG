import { useSyncExternalStore } from 'react';

export interface ActiveGameRegistry {
  acquire(): () => void;
  isActive(): boolean;
  getCount(): number;
  subscribe(listener: () => void): () => void;
}

export function createActiveGameRegistry(): ActiveGameRegistry {
  const locks = new Set<symbol>();
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function acquire(): () => void {
    const token = Symbol('active-game-lock');
    const wasActive = locks.size > 0;
    locks.add(token);
    if (!wasActive) {
      notify();
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      locks.delete(token);
      if (locks.size === 0) {
        notify();
      }
    };
  }

  function isActive(): boolean {
    return locks.size > 0;
  }

  function getCount(): number {
    return locks.size;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    acquire,
    isActive,
    getCount,
    subscribe,
  };
}

const defaultRegistry = createActiveGameRegistry();

export function acquireActiveGameLock(): () => void {
  return defaultRegistry.acquire();
}

export function isGameActive(): boolean {
  return defaultRegistry.isActive();
}

export function getActiveGameCount(): number {
  return defaultRegistry.getCount();
}

export function subscribeActiveGame(listener: () => void): () => void {
  return defaultRegistry.subscribe(listener);
}

export function useIsGameActive(): boolean {
  return useSyncExternalStore(subscribeActiveGame, isGameActive, () => false);
}
