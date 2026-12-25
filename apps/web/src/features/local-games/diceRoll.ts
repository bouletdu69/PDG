import { createContext, useContext, useEffect, useState } from 'react';

export const DICE_ROLL_MS = 850;
const FACE_CHANGE_MS = 90;
/** Le vrai résultat s'affiche un peu avant l'arrêt, pendant le dernier rebond. */
const FACE_SETTLE_MS = 600;

export const DiceRollingContext = createContext(false);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Vrai pendant l'animation qui suit un nouveau lancer. `rollKey` doit changer à chaque lancer,
 * et valoir `null` sans lancer. Une partie restaurée ne relance pas les dés.
 */
export function useDiceRoll(rollKey: unknown): boolean {
  const [settledKey, setSettledKey] = useState<unknown>(() => rollKey);
  const isRolling = rollKey !== null && rollKey !== settledKey && !prefersReducedMotion();

  useEffect(() => {
    if (rollKey === settledKey) return;
    const timer = window.setTimeout(() => setSettledKey(() => rollKey), isRolling ? DICE_ROLL_MS : 0);
    return () => window.clearTimeout(timer);
  }, [rollKey, settledKey, isRolling]);

  return isRolling;
}

function pickFace<T>(faces: readonly T[], fallback: T): T {
  return faces[Math.floor(Math.random() * faces.length)] ?? fallback;
}

/** Fait défiler des faces au hasard pendant le lancer, puis montre la vraie. */
export function useTumblingFace<T>(value: T, faces: readonly T[], isRolling: boolean): T {
  const [shown, setShown] = useState<T>(() => (isRolling ? pickFace(faces, value) : value));

  useEffect(() => {
    if (!isRolling) return;
    const change = window.setInterval(() => setShown(pickFace(faces, value)), FACE_CHANGE_MS);
    const settle = window.setTimeout(() => {
      window.clearInterval(change);
      setShown(value);
    }, FACE_SETTLE_MS);
    return () => {
      window.clearInterval(change);
      window.clearTimeout(settle);
    };
  }, [faces, value, isRolling]);

  return isRolling ? shown : value;
}

export function useIsDiceRolling(): boolean {
  return useContext(DiceRollingContext);
}
