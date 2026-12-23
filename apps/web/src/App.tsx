import { useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell.js';
import { AgeGate } from './features/gate/AgeGate.js';
import {
  confirmAdult,
  declineMinor,
  getInitialAgeGateState,
  returnToAgeGate,
  type AgeGateState,
} from './features/gate/ageGateState.js';
import { useIsGameActive } from './features/pwa/activeGameRegistry.js';
import { consumeUpdateReload } from './features/pwa/pwaUpdateState.js';
import { usePwaUpdate } from './features/pwa/usePwaUpdate.js';
import { formatAppRoute, parseAppRoute, type AppRoute } from './lib/routeParser.js';
import { safeStorage } from './lib/storage.js';
import {
  flushTelemetryBuffer,
  installTelemetryAutoFlush,
  recordSessionStart,
} from './lib/telemetry.js';

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseAppRoute(window.location.pathname));
  const [gateState, setGateState] = useState<AgeGateState>(() =>
    getInitialAgeGateState(safeStorage),
  );
  const sessionLoggedRef = useRef(false);
  const isGameActive = useIsGameActive();
  // E01-REQ-14 / INV-6: register SW immediately on cold visit (even before 18+ confirmation).
  const pwaUpdate = usePwaUpdate(isGameActive);

  // OKR-1: record session_start once on initial app open (including AgeGate on cold visits).
  useEffect(() => {
    if (!sessionLoggedRef.current) {
      sessionLoggedRef.current = true;
      if (!consumeUpdateReload()) recordSessionStart();
      void flushTelemetryBuffer();
    }
    return installTelemetryAutoFlush();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (gateState === 'verified') {
        setRoute(parseAppRoute(window.location.pathname));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [gateState]);

  const handleConfirmAdult = () => {
    const preservedRoute = parseAppRoute(window.location.pathname);
    const nextState = confirmAdult(safeStorage);
    setRoute(preservedRoute);
    setGateState(nextState);
  };

  const handleDeclineMinor = () => {
    setGateState(declineMinor());
  };

  const handleReturnToGate = () => {
    setGateState(returnToAgeGate());
  };

  const handleNavigateHome = () => {
    const nextRoute: AppRoute = { kind: 'home' };
    window.history.pushState({}, '', formatAppRoute(nextRoute));
    setRoute(nextRoute);
  };

  const handleNavigateRoom = (roomCode: string) => {
    const nextRoute: AppRoute = { kind: 'room', roomCode };
    window.history.pushState({}, '', formatAppRoute(nextRoute));
    setRoute(nextRoute);
  };

  const handleNavigatePath = (path: string) => {
    const parsed = parseAppRoute(path);
    window.history.replaceState({}, '', path);
    setRoute(parsed);
  };

  if (gateState !== 'verified') {
    return (
      <AgeGate
        state={gateState}
        roomCode={route.kind === 'room' ? route.roomCode : null}
        onConfirm={handleConfirmAdult}
        onDecline={handleDeclineMinor}
        onReturnToGate={handleReturnToGate}
      />
    );
  }

  return (
    <AppShell
      route={route}
      pwaUpdate={pwaUpdate}
      onNavigateHome={handleNavigateHome}
      onNavigateRoom={handleNavigateRoom}
      onNavigatePath={handleNavigatePath}
    />
  );
}
