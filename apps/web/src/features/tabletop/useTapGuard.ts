import { useEffect, useRef } from 'react';

const TAP_GUARD_MS = 450;

/** Ignore un double appui : après chaque coup, le bouton suivant arrive au même endroit. */
export function useTapGuard(moveCount: number): (action: () => void) => void {
  const changedAt = useRef(0);
  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    changedAt.current = Date.now();
  }, [moveCount]);
  return (action) => {
    if (Date.now() - changedAt.current >= TAP_GUARD_MS) action();
  };
}
