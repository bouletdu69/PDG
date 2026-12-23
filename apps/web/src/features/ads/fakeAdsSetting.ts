import { useSyncExternalStore } from 'react';
import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';

export const FAKE_ADS_STORAGE_KEY = 'cdi_fake_ads_v1';

const listeners = new Set<() => void>();

/** Actives par défaut : seule la valeur `off` les coupe. */
export function areFakeAdsEnabled(storage: KeyValueStorage = safeStorage): boolean {
  return storage.getItem(FAKE_ADS_STORAGE_KEY) !== 'off';
}

export function setFakeAdsEnabled(
  enabled: boolean,
  storage: KeyValueStorage = safeStorage,
): void {
  storage.setItem(FAKE_ADS_STORAGE_KEY, enabled ? 'on' : 'off');
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFakeAdsEnabled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => areFakeAdsEnabled(),
    () => true,
  );
}
