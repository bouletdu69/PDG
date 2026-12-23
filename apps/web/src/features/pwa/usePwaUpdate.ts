import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { canApplyPwaUpdate, reloadForUpdate, shouldAutoReload } from './pwaUpdateState.js';

export interface PwaUpdateController {
  readonly needRefresh: boolean;
  readonly isUpdating: boolean;
  readonly applyUpdate: () => void;
}

/**
 * Le nouveau service worker prend la main tout seul (`skipWaiting`). La page se recharge sans
 * rien demander tant que personne n'y a touché ; ensuite, le bandeau « Actualiser » prend le relais.
 */
export function usePwaUpdate(isGameActive: boolean): PwaUpdateController {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const hasInteractedRef = useRef(false);

  useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      registrationRef.current = registration ?? null;
    },
    // Sans ce rappel, la bibliothèque rechargerait la page même en pleine partie.
    onNeedReload() {},
  });

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let hadController = navigator.serviceWorker.controller !== null;
    const handleControllerChange = () => {
      // Première installation : la page est déjà à jour.
      if (hadController) setNeedRefresh(true);
      hadController = true;
    };
    const handleInteraction = () => {
      hasInteractedRef.current = true;
    };
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible') return;
      // Hors-ligne : la prochaine ouverture réessaiera.
      registrationRef.current?.update().catch(() => {});
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('pointerdown', handleInteraction, true);
    window.addEventListener('keydown', handleInteraction, true);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('pointerdown', handleInteraction, true);
      window.removeEventListener('keydown', handleInteraction, true);
    };
  }, []);

  useEffect(() => {
    const isRoomRoute = window.location.pathname.startsWith('/room');
    if (
      shouldAutoReload({
        needRefresh,
        isGameActive,
        isRoomRoute,
        hasInteracted: hasInteractedRef.current,
      })
    ) {
      reloadForUpdate();
    }
  }, [needRefresh, isGameActive]);

  const applyUpdate = useCallback(() => {
    if (!canApplyPwaUpdate({ needRefresh, isGameActive, isUpdating })) return;
    setIsUpdating(true);
    reloadForUpdate();
  }, [isGameActive, isUpdating, needRefresh]);

  return { needRefresh, isUpdating, applyUpdate };
}
