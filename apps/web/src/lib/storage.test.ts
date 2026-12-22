import { describe, expect, it } from 'vitest';
import { createSafeStorage, type KeyValueStorage } from './storage.js';

function createMemoryBacked(): KeyValueStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function createThrowingStorage(errorName = 'SecurityError'): KeyValueStorage {
  const throwErr = () => {
    const error = new Error(errorName);
    error.name = errorName;
    throw error;
  };
  return {
    getItem: throwErr,
    setItem: throwErr,
    removeItem: throwErr,
  };
}

describe('createSafeStorage', () => {
  it('uses localStorage when available', () => {
    const local = createMemoryBacked();
    const session = createMemoryBacked();
    const storage = createSafeStorage({ local, session });

    storage.setItem('k', 'v');
    expect(storage.getActiveTier()).toBe('localStorage');
    expect(storage.getItem('k')).toBe('v');
    expect(local.getItem('k')).toBe('v');
    expect(session.getItem('k')).toBeNull();
  });

  it('falls back silently to sessionStorage when localStorage throws SecurityError', () => {
    const local = createThrowingStorage('SecurityError');
    const session = createMemoryBacked();
    const storage = createSafeStorage({ local, session });

    expect(() => storage.setItem('age', 'true')).not.toThrow();
    expect(storage.getActiveTier()).toBe('sessionStorage');
    expect(storage.getItem('age')).toBe('true');
    expect(session.getItem('age')).toBe('true');
  });

  it('falls back silently to memory when both localStorage and sessionStorage throw', () => {
    const local = createThrowingStorage('SecurityError');
    const session = createThrowingStorage('QuotaExceededError');
    const storage = createSafeStorage({ local, session });

    expect(() => storage.setItem('age', 'true')).not.toThrow();
    expect(storage.getActiveTier()).toBe('memory');
    expect(storage.getItem('age')).toBe('true');

    expect(() => storage.removeItem('age')).not.toThrow();
    expect(storage.getItem('age')).toBeNull();
  });

  it('removes stale key from localStorage when setItem throws quota error before falling back', () => {
    const store = new Map<string, string>([['age', 'stale']]);
    const quotaLocal: KeyValueStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: () => {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: (key) => {
        store.delete(key);
      },
    };
    const session = createMemoryBacked();
    const storage = createSafeStorage({ local: quotaLocal, session });

    storage.setItem('age', 'fresh');
    expect(storage.getActiveTier()).toBe('sessionStorage');
    expect(store.has('age')).toBe(false);
    expect(storage.getItem('age')).toBe('fresh');
  });

  it('reports highest readable tier on getItem miss against empty healthy storage', () => {
    const local = createMemoryBacked();
    const session = createMemoryBacked();
    const storage = createSafeStorage({ local, session });

    expect(storage.getItem('missing')).toBeNull();
    expect(storage.getActiveTier()).toBe('localStorage');

    const blockedLocal = createThrowingStorage('SecurityError');
    const sessionOnly = createSafeStorage({ local: blockedLocal, session });
    expect(sessionOnly.getItem('missing')).toBeNull();
    expect(sessionOnly.getActiveTier()).toBe('sessionStorage');
  });
});
