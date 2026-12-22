import { useCallback, useEffect, useRef, useState } from 'react';
import { getInitialOnlineStatus } from './networkState.js';

export interface OnlineStatusController {
  readonly isOnline: boolean;
  readonly justReconnected: boolean;
  readonly recheck: () => boolean;
}

export function useOnlineStatus(onReconnect?: () => void): OnlineStatusController {
  const [isOnline, setIsOnline] = useState<boolean>(() => getInitialOnlineStatus());
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef(!isOnline);
  const reconnectTimerRef = useRef<number | null>(null);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  const markOnline = useCallback(() => {
    setIsOnline(true);
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setJustReconnected(true);
      onReconnectRef.current?.();
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        setJustReconnected(false);
        reconnectTimerRef.current = null;
      }, 2000);
    }
  }, []);

  const markOffline = useCallback(() => {
    wasOfflineRef.current = true;
    setJustReconnected(false);
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    setIsOnline(false);
  }, []);

  useEffect(() => {
    const handleOnline = () => markOnline();
    const handleOffline = () => markOffline();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, [markOffline, markOnline]);

  const recheck = useCallback((): boolean => {
    const onlineNow = getInitialOnlineStatus();
    if (onlineNow) {
      markOnline();
    } else {
      markOffline();
    }
    return onlineNow;
  }, [markOffline, markOnline]);

  return {
    isOnline,
    justReconnected,
    recheck,
  };
}
