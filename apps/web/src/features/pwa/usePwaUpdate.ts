import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { canApplyPwaUpdate, shouldReloadOnNeedReload } from './pwaUpdateState.js';

const UPDATE_SAFETY_RESET_MS = 4000;

export interface PwaUpdateController {
  readonly needRefresh: boolean;
  readonly isUpdating: boolean;
  readonly applyUpdate: () => Promise<void>;
}

export function usePwaUpdate(isGameActive: boolean): PwaUpdateController {
  const [isUpdating, setIsUpdating] = useState(false);
  const resetTimerRef = useRef<number | null>(null);
  const isGameActiveRef = useRef(isGameActive);
  const userRequestedReloadRef = useRef(false);
  const pendingReloadRef = useRef(false);
  const setNeedRefreshRef = useRef<((value: boolean) => void) | null>(null);

  useEffect(() => {
    isGameActiveRef.current = isGameActive;
  }, [isGameActive]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onNeedReload() {
      if (
        shouldReloadOnNeedReload({
          isGameActive: isGameActiveRef.current,
          userRequestedReload: userRequestedReloadRef.current,
        })
      ) {
        window.location.reload();
        return;
      }
      pendingReloadRef.current = true;
      setNeedRefreshRef.current?.(true);
    },
  });

  useEffect(() => {
    setNeedRefreshRef.current = setNeedRefresh;
  }, [setNeedRefresh]);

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
    if (pendingReloadRef.current) {
      setIsUpdating(true);
      window.location.reload();
      return;
    }
    setIsUpdating(true);
    userRequestedReloadRef.current = true;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      userRequestedReloadRef.current = false;
      setIsUpdating(false);
    }, UPDATE_SAFETY_RESET_MS);

    try {
      await updateServiceWorker(true);
    } catch {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      userRequestedReloadRef.current = false;
      setIsUpdating(false);
    }
  }, [isGameActive, isUpdating, needRefresh, updateServiceWorker]);

  return {
    needRefresh,
    isUpdating,
    applyUpdate,
  };
}
