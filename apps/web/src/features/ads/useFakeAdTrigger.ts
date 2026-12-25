import { useEffect } from 'react';
import { useFakeAdsEnabled } from './fakeAdsSetting.js';
import { isFakeAdDue } from './fakeAdTiming.js';

/** Partagé entre les parties : changer de jeu ne relance pas le compte à rebours. */
let lastAdAt: number | null = null;

export function useFakeAdTrigger(active: boolean, onShow: () => void): void {
  const enabled = useFakeAdsEnabled();
  const running = active && enabled;

  useEffect(() => {
    if (!running) return;
    lastAdAt ??= Date.now();
    let lastTouchAt = Date.now();
    let isTouching = false;
    const handleDown = () => {
      isTouching = true;
      lastTouchAt = Date.now();
    };
    const handleUp = () => {
      isTouching = false;
      lastTouchAt = Date.now();
    };
    const handleKey = () => {
      lastTouchAt = Date.now();
    };
    // Au retour sur l'appli (téléphone déverrouillé), on laisse la table reprendre.
    document.addEventListener('visibilitychange', handleUp);
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (document.visibilityState !== 'visible') return;
      if (!isFakeAdDue({ now, lastAdAt: lastAdAt ?? now, lastTouchAt, isTouching })) return;
      lastAdAt = now;
      onShow();
    }, 1_000);
    window.addEventListener('pointerdown', handleDown, true);
    window.addEventListener('pointerup', handleUp, true);
    window.addEventListener('pointercancel', handleUp, true);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleUp);
      window.removeEventListener('pointerdown', handleDown, true);
      window.removeEventListener('pointerup', handleUp, true);
      window.removeEventListener('pointercancel', handleUp, true);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [running, onShow]);
}
