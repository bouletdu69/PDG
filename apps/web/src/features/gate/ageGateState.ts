import type { KeyValueStorage } from '../../lib/storage.js';

export const AGE_VERIFIED_STORAGE_KEY = 'cdi_age_verified_v1';
export const AGE_GATE_LEGAL_TEXT =
  "L'abus d'alcool est dangereux pour la santé, à consommer avec modération.";

export type AgeGateState = 'ask' | 'minor' | 'verified';

export function getInitialAgeGateState(storage: KeyValueStorage): AgeGateState {
  return storage.getItem(AGE_VERIFIED_STORAGE_KEY) === 'true' ? 'verified' : 'ask';
}

export function confirmAdult(storage: KeyValueStorage): AgeGateState {
  storage.setItem(AGE_VERIFIED_STORAGE_KEY, 'true');
  return 'verified';
}

/**
 * Le refus mineur ne doit jamais être persisté en localStorage/sessionStorage (E01-REQ-04).
 */
export function declineMinor(): AgeGateState {
  return 'minor';
}

export function returnToAgeGate(): AgeGateState {
  return 'ask';
}

export function canDismissAgeGate(): boolean {
  return false;
}
