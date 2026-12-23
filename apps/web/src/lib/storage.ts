export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type StorageTier = 'localStorage' | 'sessionStorage' | 'memory';

export interface SafeStorage extends KeyValueStorage {
  getActiveTier(): StorageTier;
}

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

function readWindowStorage(name: 'localStorage' | 'sessionStorage'): KeyValueStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window[name];
  } catch {
    return null;
  }
}

export interface SafeStorageCandidates {
  local?: KeyValueStorage | null;
  session?: KeyValueStorage | null;
}

export function createSafeStorage(candidates?: SafeStorageCandidates): SafeStorage {
  const memory = createMemoryStorage();
  const getLocal = (): KeyValueStorage | null =>
    candidates ? (candidates.local ?? null) : readWindowStorage('localStorage');
  const getSession = (): KeyValueStorage | null =>
    candidates ? (candidates.session ?? null) : readWindowStorage('sessionStorage');

  let lastTier: StorageTier = 'memory';

  function getItem(key: string): string | null {
    let highestReadableTier: StorageTier | null = null;

    const local = getLocal();
    if (local) {
      try {
        const value = local.getItem(key);
        highestReadableTier = 'localStorage';
        if (value !== null) {
          lastTier = 'localStorage';
          return value;
        }
      } catch {
        // Fallback silently to sessionStorage / memory
      }
    }

    const session = getSession();
    if (session) {
      try {
        const value = session.getItem(key);
        if (highestReadableTier === null) {
          highestReadableTier = 'sessionStorage';
        }
        if (value !== null) {
          lastTier = 'sessionStorage';
          return value;
        }
      } catch {
        // Fallback silently to memory
      }
    }

    const memoryValue = memory.getItem(key);
    if (memoryValue !== null) {
      lastTier = 'memory';
      return memoryValue;
    }

    lastTier = highestReadableTier ?? 'memory';
    return null;
  }

  function setItem(key: string, value: string): void {
    const local = getLocal();
    if (local) {
      try {
        local.setItem(key, value);
        lastTier = 'localStorage';
        return;
      } catch {
        try {
          local.removeItem(key);
        } catch {
          // Best-effort cleanup to avoid stale value shadowing fallback
        }
      }
    }

    const session = getSession();
    if (session) {
      try {
        session.setItem(key, value);
        lastTier = 'sessionStorage';
        return;
      } catch {
        try {
          session.removeItem(key);
        } catch {
          // Best-effort cleanup to avoid stale value shadowing fallback
        }
      }
    }

    memory.setItem(key, value);
    lastTier = 'memory';
  }

  function removeItem(key: string): void {
    const local = getLocal();
    if (local) {
      try {
        local.removeItem(key);
      } catch {
        // Ignore blocked storage
      }
    }

    const session = getSession();
    if (session) {
      try {
        session.removeItem(key);
      } catch {
        // Ignore blocked storage
      }
    }

    memory.removeItem(key);
  }

  return {
    getItem,
    setItem,
    removeItem,
    getActiveTier: () => lastTier,
  };
}

export const safeStorage: SafeStorage = createSafeStorage();

/** Survit à un rechargement, mais pas à la fermeture de l'appli. */
export const appSessionStorage: SafeStorage = createSafeStorage({
  get session() {
    return readWindowStorage('sessionStorage');
  },
});
