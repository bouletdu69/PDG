import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { canApplyPwaUpdate } from './pwaUpdateState.js';

const UPDATE_SAFETY_RESET_MS = 4000;

export interface PwaUpdateController {
  readonly needRefresh: boolean;
  readonly isUpdating: boolean;
  readonly applyUpdate: () => Promise<void>;
}

export function usePwaUpdate(isGameActive: boolean): PwaUpdateController {
  const [isUpdating, setIsUpdating] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
  });

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (!canApplyPwaUpdate({ needRefresh, isGameActive, isUpdating })) {
      return;
    }
    setIsUpdating(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setIsUpdating(false);
    }, UPDATE_SAFETY_RESET_MS);

    try {
      await updateServiceWorker(true);
    } catch {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      setIsUpdating(false);
    }
  }, [isGameActive, isUpdating, needRefresh, updateServiceWorker]);

  return {
    needRefresh,
    isUpdating,
    applyUpdate,
  };
}
