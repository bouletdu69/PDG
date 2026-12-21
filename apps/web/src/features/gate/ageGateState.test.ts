import { describe, expect, it } from 'vitest';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { parseAppRoute } from '../../lib/routeParser.js';
import {
  AGE_GATE_LEGAL_TEXT,
  AGE_VERIFIED_STORAGE_KEY,
  canDismissAgeGate,
  confirmAdult,
  declineMinor,
  getInitialAgeGateState,
  returnToAgeGate,
} from './ageGateState.js';

function createThrowingStorage(): KeyValueStorage {
  const fail = () => {
    throw new Error('Blocked');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

describe('ageGateState (ST-1 / INV-6)', () => {
  it('starts in ask state when storage is empty', () => {
    const storage = createSafeStorage({ local: null, session: null });
    expect(getInitialAgeGateState(storage)).toBe('ask');
    expect(canDismissAgeGate()).toBe(false);
    expect(AGE_GATE_LEGAL_TEXT).toBe(
      "L'abus d'alcool est dangereux pour la santé, à consommer avec modération.",
    );
  });

  it('persists adult confirmation via resilient storage fallback', () => {
    const storage = createSafeStorage({
      local: createThrowingStorage(),
      session: createThrowingStorage(),
    });
    expect(confirmAdult(storage)).toBe('verified');
    expect(storage.getItem(AGE_VERIFIED_STORAGE_KEY)).toBe('true');
    expect(getInitialAgeGateState(storage)).toBe('verified');
  });

  it('never persists minor refusal across reloads', () => {
    const storage = createSafeStorage({ local: null, session: null });
    expect(declineMinor()).toBe('minor');
    expect(storage.getItem(AGE_VERIFIED_STORAGE_KEY)).toBeNull();
    expect(getInitialAgeGateState(storage)).toBe('ask');
    expect(returnToAgeGate()).toBe('ask');
  });

  it('preserves /room/:code deep link across age gate confirmation', () => {
    const storage = createSafeStorage({ local: null, session: null });
    const initialRoute = parseAppRoute('/room/abcd');
    expect(initialRoute).toEqual({ kind: 'room', roomCode: 'ABCD' });
    expect(getInitialAgeGateState(storage)).toBe('ask');
    expect(confirmAdult(storage)).toBe('verified');
    expect(initialRoute).toEqual({ kind: 'room', roomCode: 'ABCD' });
  });
});
