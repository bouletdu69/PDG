import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LE99_GAME_SLUG,
  validateLe99Pseudo,
  type Le99Difficulty,
  type Le99JackChoice,
} from '@cdi/shared/le99-client';
import { ArrowLeftIcon, QrCodeIcon } from '../../components/Icons.js';
import { flushTelemetryBuffer, recordGameLaunch } from '../../lib/telemetry.js';
import { acquireActiveGameLock } from '../pwa/activeGameRegistry.js';
import { Le99LobbyView } from './Le99LobbyView.js';
import { createLe99RoomClient, type Le99RoomClient } from './roomClient.js';
import {
  clearRoomToken,
  readLastGuestPseudo,
  readRoomToken,
  saveLastGuestPseudo,
  saveRoomToken,
} from './roomStorage.js';
import {
  createActionId,
  createInitialLe99ViewState,
  HOST_TRANSFER_NOTICE_MS,
  MANUAL_RETRY_DELAY_MS,
  mapTerminalError,
  shouldClearRoomTokenOnFinished,
  ST4_COPY,
  STATUS_TOAST_DURATION_MS,
  TERMINAL_ERROR_CODES,
  type Le99ClientViewState,
} from './roomStore.js';
import { Le99TableView } from './Le99TableView.js';

const RECONNECT_BACKOFF_MS = [300, 1000, 2000, 3500, 5000] as const;

export interface Le99RoomHostProps {
  /** `null` when creating a new room from Fiche Le 99, otherwise the `/room/:code` to join. */
  roomCode: string | null;
  initialDifficulty?: Le99Difficulty;
  authenticatedPseudo?: string | null;
  onRoomCreated?: (roomCode: string) => void;
  onRequestCreateNew?: () => void;
  onExitHome: () => void;
}

export function Le99RoomHost({
  roomCode,
  initialDifficulty = 'india',
  authenticatedPseudo = null,
  onRoomCreated,
  onRequestCreateNew,
  onExitHome,
}: Le99RoomHostProps) {
  const defaultPseudo = authenticatedPseudo?.trim() || readLastGuestPseudo() || '';
  const [view, setView] = useState<Le99ClientViewState>(() =>
    createInitialLe99ViewState(defaultPseudo),
  );
  const [pseudoInput, setPseudoInput] = useState(defaultPseudo);
  const [difficultyInput, setDifficultyInput] = useState<Le99Difficulty>(initialDifficulty);
  const [busy, setBusy] = useState(false);

  const clientRef = useRef<Le99RoomClient | null>(null);
  const launchedRoundRef = useRef<number>(0);
  const sessionGenRef = useRef<number>(0);
  const viewStatusRef = useRef<Le99ClientViewState['status']>(view.status);
  const activeRoomCodeRef = useRef<string | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const playerIdRef = useRef<string | null>(null);
  const disconnectedAtRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const manualRetryTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hostTransferTimerRef = useRef<number | null>(null);
  const sessionStoppedRef = useRef<boolean>(false);
  const reconnectInFlightRef = useRef<boolean>(false);
  const initialRestoreForRef = useRef<string | null>(null);
  const beginReconnectRef = useRef<((code?: string, token?: string) => void) | null>(null);

  useEffect(() => {
    viewStatusRef.current = view.status;
  }, [view.status]);

  // Verrouillage des mises à jour PWA tant que le salon ou une reconnexion est actif.
  useEffect(() => {
    if (view.status !== 'active' && view.connectionStatus !== 'reconnecting') {
      return;
    }
    return acquireActiveGameLock();
  }, [view.status, view.connectionStatus]);

  useEffect(() => {
    if (roomCode === null) {
      setDifficultyInput(initialDifficulty);
    }
  }, [roomCode, initialDifficulty]);

  useEffect(() => {
    if (authenticatedPseudo && pseudoInput.trim().length === 0) {
      setPseudoInput(authenticatedPseudo);
    }
  }, [authenticatedPseudo, pseudoInput]);

  const clearReconnectTimers = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (manualRetryTimerRef.current !== null) {
      window.clearTimeout(manualRetryTimerRef.current);
      manualRetryTimerRef.current = null;
    }
  }, []);

  const clearFeedbackTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (hostTransferTimerRef.current !== null) {
      window.clearTimeout(hostTransferTimerRef.current);
      hostTransferTimerRef.current = null;
    }
  }, []);

  const showStatusToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setView((prev) => ({ ...prev, statusToast: message }));
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setView((prev) => ({ ...prev, statusToast: null }));
    }, STATUS_TOAST_DURATION_MS);
  }, []);

  const showHostTransferNotice = useCallback((message: string) => {
    if (hostTransferTimerRef.current !== null) {
      window.clearTimeout(hostTransferTimerRef.current);
    }
    setView((prev) => ({ ...prev, hostTransferNotice: message }));
    hostTransferTimerRef.current = window.setTimeout(() => {
      hostTransferTimerRef.current = null;
      setView((prev) => ({ ...prev, hostTransferNotice: null }));
    }, HOST_TRANSFER_NOTICE_MS);
  }, []);

  const teardownClient = useCallback(() => {
    sessionGenRef.current += 1;
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, []);

  const resetSessionRefs = useCallback(() => {
    activeRoomCodeRef.current = null;
    activeTokenRef.current = null;
    playerIdRef.current = null;
    disconnectedAtRef.current = null;
    retryAttemptRef.current = 0;
    reconnectInFlightRef.current = false;
  }, []);

  // Reset when switching between create / another room code.
  useEffect(() => {
    if (view.status === 'connecting') {
      sessionStoppedRef.current = false;
      initialRestoreForRef.current = null;
      clearReconnectTimers();
      clearFeedbackTimers();
      resetSessionRefs();
      teardownClient();
      launchedRoundRef.current = 0;
      setBusy(false);
      setView(createInitialLe99ViewState(defaultPseudo));
      return;
    }
    if (view.status === 'active' && roomCode !== null && view.roomState?.roomCode !== roomCode) {
      sessionStoppedRef.current = false;
      initialRestoreForRef.current = null;
      clearReconnectTimers();
      clearFeedbackTimers();
      resetSessionRefs();
      teardownClient();
      launchedRoundRef.current = 0;
      setBusy(false);
      setView(createInitialLe99ViewState(defaultPseudo));
      return;
    }
    if (view.status === 'active' && view.roomState?.roomCode === roomCode) {
      return;
    }
    if (view.status === 'active' && roomCode === null) {
      return;
    }
    sessionStoppedRef.current = false;
    initialRestoreForRef.current = null;
    clearReconnectTimers();
    clearFeedbackTimers();
    resetSessionRefs();
    teardownClient();
    launchedRoundRef.current = 0;
    setBusy(false);
    setView((prev) => ({
      ...prev,
      connectionStatus: 'connected',
      showManualRetry: false,
      statusToast: null,
      hostTransferNotice: null,
      inlineError: null,
      terminalError: null,
      ...(prev.status === 'terminal_error' ? { status: 'prompt' } : {}),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, teardownClient, clearReconnectTimers, clearFeedbackTimers, resetSessionRefs]);

  useEffect(() => {
    return () => {
      sessionStoppedRef.current = true;
      clearReconnectTimers();
      clearFeedbackTimers();
      teardownClient();
    };
  }, [teardownClient, clearReconnectTimers, clearFeedbackTimers]);

  // OKR-2 / E04-REQ-13: emit game_launch with mode 'jouable_multi' when entering playing phase.
  useEffect(() => {
    const state = view.roomState;
    if (!state || state.phase !== 'playing') return;
    if (launchedRoundRef.current === state.roundNumber) return;
    launchedRoundRef.current = state.roundNumber;
    recordGameLaunch({
      gameSlug: LE99_GAME_SLUG,
      zone: 'table_de_jeu',
      mode: 'jouable_multi',
    });
    void flushTelemetryBuffer();
  }, [view.roomState]);

  const ensureClient = useCallback((): Le99RoomClient => {
    if (clientRef.current) {
      return clientRef.current;
    }
    const client = createLe99RoomClient({
      onState: (nextState) => {
        if (shouldClearRoomTokenOnFinished(nextState)) {
          clearRoomToken(nextState.roomCode);
          activeTokenRef.current = null;
        }
        setView((prev) => {
          const shouldClearContest =
            nextState.phase === 'waiting' ||
            (nextState.phase === 'finished' && prev.roomState?.phase === 'playing') ||
            (prev.roomState !== null && nextState.turnId !== prev.roomState.turnId);
          return {
            ...prev,
            roomState: nextState,
            ...(nextState.phase === 'waiting' ? { hand: [] } : {}),
            ...(shouldClearContest ? { lastContested: null } : {}),
          };
        });
      },
      onHand: (handPayload) => {
        setView((prev) => ({
          ...prev,
          hand: handPayload.cards,
        }));
      },
      onScoreContested: (payload) => {
        setView((prev) => ({
          ...prev,
          lastContested: payload,
        }));
      },
      onExpiryWarning: (warning) => {
        setView((prev) => ({
          ...prev,
          expiryWarning: warning,
        }));
      },
      onPlayerReconnected: (payload) => {
        if (playerIdRef.current && payload.playerId === playerIdRef.current) {
          return;
        }
        showStatusToast(ST4_COPY.playerBackToast(payload.pseudo));
      },
      onHostTransferred: (payload) => {
        showHostTransferNotice(ST4_COPY.hostTransferred(payload.newHostPseudo, payload.reason));
      },
      onSessionEvicted: (payload) => {
        sessionStoppedRef.current = true;
        clearReconnectTimers();
        if (payload.reason !== 'multi_tab') {
          clearRoomToken(payload.roomCode);
          activeTokenRef.current = null;
        }
        activeRoomCodeRef.current = null;
        teardownClient();
        setBusy(false);
        const title =
          payload.reason === 'multi_tab'
            ? ST4_COPY.multiTabEvictedTitle
            : payload.reason === 'kicked'
              ? ST4_COPY.kickedTitle
              : 'Session expirée';
        const message =
          payload.reason === 'multi_tab'
            ? ST4_COPY.multiTabEvictedMessage
            : payload.reason === 'kicked'
              ? ST4_COPY.kickedMessage
              : payload.message;
        setView((prev) => ({
          ...prev,
          status: 'terminal_error',
          connectionStatus: 'connected',
          showManualRetry: false,
          hand: [],
          terminalError: {
            code: payload.reason === 'multi_tab' ? 'UNAUTHORIZED' : 'SESSION_EXPIRED',
            title,
            message,
            canCreateRoom: payload.reason !== 'multi_tab',
          },
        }));
      },
      onRoomExpired: (expired) => {
        sessionStoppedRef.current = true;
        clearReconnectTimers();
        clearRoomToken(expired.roomCode);
        activeTokenRef.current = null;
        activeRoomCodeRef.current = null;
        teardownClient();
        setView((prev) => ({
          ...prev,
          status: 'terminal_error',
          connectionStatus: 'connected',
          showManualRetry: false,
          hand: [],
          terminalError: mapTerminalError('ROOM_EXPIRED', expired.message),
        }));
      },
      onRoomError: (envelope) => {
        setView((prev) => ({
          ...prev,
          inlineError: envelope.error.message,
        }));
      },
      onConnectError: () => {
        if (viewStatusRef.current === 'active' || reconnectInFlightRef.current) {
          return;
        }
        teardownClient();
        setView((prev) => ({
          ...prev,
          inlineError: 'Connexion temps réel impossible pour le moment.',
          ...(prev.status === 'connecting' ? { status: 'prompt' } : {}),
        }));
        setBusy(false);
      },
      onDisconnect: () => {
        if (sessionStoppedRef.current) {
          return;
        }
        if (viewStatusRef.current === 'active' && activeRoomCodeRef.current && activeTokenRef.current) {
          beginReconnectRef.current?.(activeRoomCodeRef.current, activeTokenRef.current);
        }
      },
    });
    clientRef.current = client;
    return client;
  }, [teardownClient, clearReconnectTimers, showStatusToast, showHostTransferNotice]);

  const attemptReconnect = useCallback(
    async (targetCode: string, token: string, immediate = false) => {
      if (sessionStoppedRef.current) {
        return;
      }
      if (reconnectInFlightRef.current) {
        if (!immediate) {
          return;
        }
        teardownClient();
        reconnectInFlightRef.current = false;
        retryAttemptRef.current = 0;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setView((prev) => ({ ...prev, connectionStatus: 'offline' }));
        if (retryTimerRef.current !== null) {
          window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
        const delay = RECONNECT_BACKOFF_MS[RECONNECT_BACKOFF_MS.length - 1];
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          void attemptReconnect(targetCode, token);
        }, delay);
        return;
      }

      reconnectInFlightRef.current = true;
      setView((prev) => ({
        ...prev,
        connectionStatus: 'reconnecting',
        inlineError: null,
      }));

      teardownClient();
      const client = ensureClient();
      const requestGen = sessionGenRef.current;
      const response = await client.reconnectRoom(targetCode, token);

      if (sessionGenRef.current === requestGen) {
        reconnectInFlightRef.current = false;
      }
      if (sessionStoppedRef.current || sessionGenRef.current !== requestGen) {
        return;
      }

      if (!response.ok) {
        if (
          TERMINAL_ERROR_CODES.has(response.error.code) ||
          response.error.code === 'INVALID_PAYLOAD' ||
          response.error.code === 'INVALID_ROOM_CODE'
        ) {
          sessionStoppedRef.current = true;
          clearReconnectTimers();
          clearRoomToken(targetCode);
          activeTokenRef.current = null;
          activeRoomCodeRef.current = null;
          teardownClient();
          setBusy(false);
          setView((prev) => ({
            ...prev,
            status: 'terminal_error',
            connectionStatus: 'connected',
            showManualRetry: false,
            hand: [],
            terminalError: mapTerminalError(response.error.code, response.error.message),
          }));
          return;
        }

        const attemptIdx = Math.min(retryAttemptRef.current, RECONNECT_BACKOFF_MS.length - 1);
        retryAttemptRef.current += 1;
        const delay = RECONNECT_BACKOFF_MS[attemptIdx] ?? 5000;
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          void attemptReconnect(targetCode, token);
        }, delay);
        return;
      }

      const elapsedMs =
        disconnectedAtRef.current !== null
          ? Math.max(0, Date.now() - disconnectedAtRef.current)
          : response.data.reconnect_ms;
      disconnectedAtRef.current = null;
      retryAttemptRef.current = 0;
      clearReconnectTimers();

      activeRoomCodeRef.current = response.data.roomCode;
      activeTokenRef.current = response.data.reconnectToken;
      playerIdRef.current = response.data.playerId;

      saveLastGuestPseudo(response.data.pseudo);
      if (shouldClearRoomTokenOnFinished(response.data.state)) {
        clearRoomToken(response.data.roomCode);
        activeTokenRef.current = null;
      } else {
        saveRoomToken(response.data.roomCode, {
          token: response.data.reconnectToken,
          playerId: response.data.playerId,
          pseudo: response.data.pseudo,
        });
      }

      setBusy(false);
      setView((prev) => ({
        ...prev,
        status: 'active',
        connectionStatus: 'connected',
        showManualRetry: false,
        playerId: response.data.playerId,
        pseudo: response.data.pseudo,
        roomState: response.data.state,
        hand: response.data.hand?.cards ?? [],
        inlineError: null,
        terminalError: null,
      }));
      showStatusToast(ST4_COPY.reconnectedToast(response.data.reconnect_ms || elapsedMs));
    },
    [ensureClient, teardownClient, clearReconnectTimers, showStatusToast],
  );

  const beginReconnect = useCallback(
    (codeArg?: string, tokenArg?: string) => {
      if (sessionStoppedRef.current) {
        return;
      }
      const targetCode = codeArg ?? activeRoomCodeRef.current ?? roomCode;
      const token =
        tokenArg ??
        activeTokenRef.current ??
        (targetCode ? (readRoomToken(targetCode)?.token ?? null) : null);
      if (!targetCode || !token) {
        return;
      }
      activeRoomCodeRef.current = targetCode;
      activeTokenRef.current = token;

      if (disconnectedAtRef.current === null) {
        disconnectedAtRef.current = Date.now();
        retryAttemptRef.current = 0;
      }

      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      setView((prev) => ({
        ...prev,
        connectionStatus: isOfflineNow ? 'offline' : 'reconnecting',
      }));

      if (manualRetryTimerRef.current === null) {
        manualRetryTimerRef.current = window.setTimeout(() => {
          manualRetryTimerRef.current = null;
          setView((prev) => ({ ...prev, showManualRetry: true }));
        }, MANUAL_RETRY_DELAY_MS);
      }

      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }

      const attemptIdx = Math.min(retryAttemptRef.current, RECONNECT_BACKOFF_MS.length - 1);
      const delay = isOfflineNow ? 5000 : (RECONNECT_BACKOFF_MS[attemptIdx] ?? 300);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        void attemptReconnect(targetCode, token);
      }, delay);
    },
    [attemptReconnect, roomCode],
  );

  useEffect(() => {
    beginReconnectRef.current = beginReconnect;
  }, [beginReconnect]);

  // Auto-reconnexion au montage / changement de route si un room_token:{roomCode} existe.
  useEffect(() => {
    if (!roomCode) return;
    if (view.status !== 'prompt') return;
    if (initialRestoreForRef.current === roomCode) return;
    const stored = readRoomToken(roomCode);
    if (!stored) return;

    initialRestoreForRef.current = roomCode;
    sessionStoppedRef.current = false;
    activeRoomCodeRef.current = roomCode;
    activeTokenRef.current = stored.token;
    playerIdRef.current = stored.playerId;
    disconnectedAtRef.current = Date.now();
    retryAttemptRef.current = 0;

    if (manualRetryTimerRef.current === null) {
      manualRetryTimerRef.current = window.setTimeout(() => {
        manualRetryTimerRef.current = null;
        setView((prev) => ({ ...prev, showManualRetry: true }));
      }, MANUAL_RETRY_DELAY_MS);
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setView((prev) => ({
        ...prev,
        connectionStatus: 'offline',
        showManualRetry: true,
      }));
      return;
    }

    void attemptReconnect(roomCode, stored.token, true);
  }, [roomCode, view.status, attemptReconnect]);

  // Réaction immédiate aux événements navigateur offline / online (ST-4 / ST-5 < 100 ms).
  useEffect(() => {
    const handleOffline = () => {
      if (sessionStoppedRef.current) return;
      if (activeRoomCodeRef.current && activeTokenRef.current) {
        if (disconnectedAtRef.current === null) {
          disconnectedAtRef.current = Date.now();
        }
        setView((prev) => ({ ...prev, connectionStatus: 'offline' }));
        if (manualRetryTimerRef.current === null) {
          manualRetryTimerRef.current = window.setTimeout(() => {
            manualRetryTimerRef.current = null;
            setView((prev) => ({ ...prev, showManualRetry: true }));
          }, MANUAL_RETRY_DELAY_MS);
        }
      }
    };
    const handleOnline = () => {
      if (sessionStoppedRef.current) return;
      const targetCode = activeRoomCodeRef.current;
      const token = activeTokenRef.current;
      if (targetCode && token && view.connectionStatus !== 'connected') {
        if (retryTimerRef.current !== null) {
          window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
        void attemptReconnect(targetCode, token, true);
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [attemptReconnect, view.connectionStatus]);

  const handleManualRetry = useCallback(() => {
    const targetCode = activeRoomCodeRef.current ?? view.roomState?.roomCode ?? roomCode;
    const token =
      activeTokenRef.current ?? (targetCode ? (readRoomToken(targetCode)?.token ?? null) : null);
    if (!targetCode || !token) return;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    sessionStoppedRef.current = false;
    void attemptReconnect(targetCode, token, true);
  }, [attemptReconnect, roomCode, view.roomState?.roomCode]);

  const handleSubmitEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateLe99Pseudo(pseudoInput);
    if (!validation.ok) {
      setView((prev) => ({ ...prev, inlineError: validation.message }));
      return;
    }

    initialRestoreForRef.current = roomCode;
    sessionStoppedRef.current = false;
    clearReconnectTimers();
    resetSessionRefs();
    teardownClient();

    setBusy(true);
    setView((prev) => ({
      ...prev,
      status: 'connecting',
      connectionStatus: 'connected',
      showManualRetry: false,
      inlineError: null,
      terminalError: null,
    }));

    const client = ensureClient();
    const requestGen = sessionGenRef.current;
    const response =
      roomCode === null
        ? await client.createRoom(validation.pseudo, difficultyInput)
        : await client.joinRoom(roomCode, validation.pseudo);

    if (sessionGenRef.current !== requestGen) {
      return;
    }

    setBusy(false);

    if (!response.ok) {
      if (TERMINAL_ERROR_CODES.has(response.error.code)) {
        teardownClient();
        setView((prev) => ({
          ...prev,
          status: 'terminal_error',
          terminalError: mapTerminalError(response.error.code, response.error.message),
        }));
      } else {
        setView((prev) => ({
          ...prev,
          status: 'prompt',
          inlineError: response.error.message,
        }));
      }
      return;
    }

    sessionStoppedRef.current = false;
    activeRoomCodeRef.current = response.data.roomCode;
    activeTokenRef.current = response.data.reconnectToken;
    playerIdRef.current = response.data.playerId;
    disconnectedAtRef.current = null;
    retryAttemptRef.current = 0;
    clearReconnectTimers();

    saveLastGuestPseudo(validation.pseudo);
    saveRoomToken(response.data.roomCode, {
      token: response.data.reconnectToken,
      playerId: response.data.playerId,
      pseudo: response.data.pseudo,
    });

    setView((prev) => ({
      ...prev,
      status: 'active',
      connectionStatus: 'connected',
      showManualRetry: false,
      playerId: response.data.playerId,
      pseudo: response.data.pseudo,
      roomState: response.data.state,
      inlineError: null,
      terminalError: null,
    }));

    if (roomCode === null) {
      onRoomCreated?.(response.data.roomCode);
    }
  };

  const handleLeaveAndExit = async () => {
    sessionStoppedRef.current = true;
    clearReconnectTimers();
    const activeCode = view.roomState?.roomCode ?? activeRoomCodeRef.current;
    if (activeCode && clientRef.current?.isConnected()) {
      setBusy(true);
      await clientRef.current.leaveRoom(activeCode);
      clearRoomToken(activeCode);
      setBusy(false);
    } else if (activeCode) {
      clearRoomToken(activeCode);
    }
    resetSessionRefs();
    teardownClient();
    launchedRoundRef.current = 0;
    onExitHome();
  };

  const handleChangeDifficulty = async (difficulty: Le99Difficulty) => {
    const activeCode = view.roomState?.roomCode;
    if (!activeCode || !clientRef.current) return;
    setBusy(true);
    const res = await clientRef.current.setDifficulty(activeCode, difficulty);
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handleStartGame = async () => {
    const activeCode = view.roomState?.roomCode;
    if (!activeCode || !clientRef.current) return;
    setBusy(true);
    setView((prev) => ({ ...prev, inlineError: null }));
    const res = await clientRef.current.startGame(activeCode);
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handleRestartGame = async () => {
    const activeCode = view.roomState?.roomCode;
    if (!activeCode || !clientRef.current) return;
    setBusy(true);
    setView((prev) => ({ ...prev, inlineError: null, lastContested: null }));
    const res = await clientRef.current.restartGame(activeCode);
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handlePlayCard = async (cardId: string, jackChoice?: Le99JackChoice) => {
    const activeState = view.roomState;
    if (!activeState || !clientRef.current) return;
    setBusy(true);
    setView((prev) => ({ ...prev, inlineError: null }));
    const res = await clientRef.current.playCard({
      roomCode: activeState.roomCode,
      turnId: activeState.turnId,
      actionId: createActionId('play'),
      cardId,
      ...(jackChoice !== undefined ? { jackChoice } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handleContestScore = async () => {
    const activeCode = view.roomState?.roomCode;
    if (!activeCode || !clientRef.current) return;
    setBusy(true);
    const res = await clientRef.current.contestScore(activeCode, createActionId('contest'));
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handleHostSkip = async (targetPlayerId: string) => {
    const activeState = view.roomState;
    if (!activeState || !clientRef.current) return;
    setBusy(true);
    setView((prev) => ({ ...prev, inlineError: null }));
    const res = await clientRef.current.hostSkip({
      roomCode: activeState.roomCode,
      targetPlayerId,
      turnId: activeState.turnId,
      actionId: createActionId('skip'),
    });
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  const handleHostKick = async (targetPlayerId: string) => {
    const activeState = view.roomState;
    if (!activeState || !clientRef.current) return;
    setBusy(true);
    setView((prev) => ({ ...prev, inlineError: null }));
    const res = await clientRef.current.hostKick({
      roomCode: activeState.roomCode,
      targetPlayerId,
      actionId: createActionId('kick'),
    });
    setBusy(false);
    if (!res.ok) {
      setView((prev) => ({ ...prev, inlineError: res.error.message }));
    }
  };

  // Terminal error screen (ROOM_NOT_FOUND, ROOM_EXPIRED, ROOM_ALREADY_STARTED, ROOM_FULL...)
  if (view.status === 'terminal_error' && view.terminalError) {
    return (
      <section
        aria-labelledby="le99-terminal-title"
        className="cel-outline-drawer my-auto flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-ink-outline bg-diff-nico px-2.5 py-1 font-mono text-[12px] font-bold text-white uppercase">
            <QrCodeIcon size={15} />
            Salon QR
          </span>
          {roomCode ? (
            <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
              {roomCode}
            </span>
          ) : null}
        </div>

        <h1
          id="le99-terminal-title"
          className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
        >
          {view.terminalError.title}
        </h1>
        <p className="text-[15px] font-medium leading-[1.46] text-ink-muted">
          {view.terminalError.message}
        </p>

        <div className="flex flex-col gap-2.5">
          {view.terminalError.canCreateRoom && onRequestCreateNew ? (
            <button
              type="button"
              onClick={onRequestCreateNew}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
            >
              <QrCodeIcon size={18} />
              <span>Créer un salon QR</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onExitHome}
            className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            <ArrowLeftIcon size={16} />
            <span>Retour à la Taverne</span>
          </button>
        </div>
      </section>
    );
  }

  // Active playing or finished table view (full-screen GameShell)
  if (
    view.status === 'active' &&
    view.roomState &&
    view.playerId &&
    (view.roomState.phase === 'playing' || view.roomState.phase === 'finished')
  ) {
    return (
      <Le99TableView
        roomState={view.roomState}
        currentPlayerId={view.playerId}
        hand={view.hand}
        lastContested={view.lastContested}
        expiryWarning={view.expiryWarning}
        inlineError={view.inlineError}
        connectionStatus={view.connectionStatus}
        showManualRetry={view.showManualRetry}
        statusToast={view.statusToast}
        hostTransferNotice={view.hostTransferNotice}
        busy={busy}
        onRetryReconnect={handleManualRetry}
        onHostSkip={(targetPlayerId) => {
          void handleHostSkip(targetPlayerId);
        }}
        onHostKick={(targetPlayerId) => {
          void handleHostKick(targetPlayerId);
        }}
        onPlayCard={(cardId, choice) => {
          void handlePlayCard(cardId, choice);
        }}
        onContestScore={() => {
          void handleContestScore();
        }}
        onDismissContest={() => setView((prev) => ({ ...prev, lastContested: null }))}
        onRestart={() => {
          void handleRestartGame();
        }}
        onExit={() => {
          void handleLeaveAndExit();
        }}
      />
    );
  }

  // Waiting lobby view
  if (view.status === 'active' && view.roomState && view.playerId) {
    return (
      <Le99LobbyView
        roomState={view.roomState}
        currentPlayerId={view.playerId}
        inlineError={view.inlineError}
        connectionStatus={view.connectionStatus}
        showManualRetry={view.showManualRetry}
        statusToast={view.statusToast}
        hostTransferNotice={view.hostTransferNotice}
        busy={busy}
        onRetryReconnect={handleManualRetry}
        onChangeDifficulty={(diff) => {
          void handleChangeDifficulty(diff);
        }}
        onStartGame={() => {
          void handleStartGame();
        }}
        onLeave={() => {
          void handleLeaveAndExit();
        }}
      />
    );
  }

  // Initial pseudo prompt (create or join)
  const isCreate = roomCode === null;
  return (
    <section
      aria-labelledby="le99-entry-title"
      className="cel-outline-drawer my-auto flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-ink-outline bg-diff-souka px-2.5 py-1 font-mono text-[12px] font-bold text-white uppercase">
          <QrCodeIcon size={15} />
          Le 99 · Multi QR
        </span>
        {roomCode ? (
          <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
            {roomCode}
          </span>
        ) : null}
      </div>

      <h1
        id="le99-entry-title"
        className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
      >
        {isCreate ? 'Créer un salon QR' : `Rejoindre ${roomCode}`}
      </h1>

      <p className="text-[15px] font-medium leading-[1.46] text-ink-muted">
        {isCreate
          ? 'Choisis ton pseudo et la variante. Aucun compte requis.'
          : 'Entre ton pseudo (2 à 16 caractères) pour entrer en invité.'}
      </p>

      {view.connectionStatus !== 'connected' ? (
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex flex-col gap-2.5 rounded-[12px] bg-surface-slate-hi px-3 py-2.5 text-ink-light"
        >
          <span className="text-[14px] font-semibold leading-[1.35]">
            {ST4_COPY.selfReconnecting}
          </span>
          {view.showManualRetry ? (
            <button
              type="button"
              onClick={handleManualRetry}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-primary-amber px-3 font-display text-[14px] font-black text-ink-on-amber uppercase"
            >
              {ST4_COPY.retryNow}
            </button>
          ) : null}
        </div>
      ) : null}

      <form
        onSubmit={(event) => {
          void handleSubmitEntry(event);
        }}
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="le99-pseudo-input"
            className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase"
          >
            Pseudo
          </label>
          <input
            id="le99-pseudo-input"
            type="text"
            maxLength={16}
            autoComplete="nickname"
            value={pseudoInput}
            onChange={(event) => {
              setPseudoInput(event.target.value);
              if (view.inlineError) {
                setView((prev) => ({ ...prev, inlineError: null }));
              }
            }}
            placeholder="Ex. Sam"
            className="h-12 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 font-body text-[15px] font-semibold text-ink-light placeholder:text-ink-muted/60"
          />
        </div>

        {isCreate ? (
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
              Difficulté initiale
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['souka', 'india', 'nico'] as const).map((level) => {
                const active = difficultyInput === level;
                const styles: Record<Le99Difficulty, string> = {
                  souka: 'bg-diff-souka text-white',
                  india: 'bg-diff-india text-ink-on-amber',
                  nico: 'bg-diff-nico text-white',
                };
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDifficultyInput(level)}
                    className={`cel-press min-h-[48px] cursor-pointer rounded-[12px] border-[2.5px] font-display text-[14px] font-black uppercase shadow-[0_3px_0_#0e0b14] ${
                      styles[level]
                    } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-75'}`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {view.inlineError ? (
          <p
            role="alert"
            className="cel-outline-sm rounded-[12px] bg-diff-nico px-3 py-2 text-[14px] font-semibold text-white"
          >
            {view.inlineError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || view.status === 'connecting'}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-65"
        >
          <QrCodeIcon size={18} />
          <span>
            {busy || view.status === 'connecting'
              ? 'Connexion…'
              : isCreate
                ? 'Créer un salon QR'
                : 'Entrer dans le salon'}
          </span>
        </button>

        <button
          type="button"
          onClick={onExitHome}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <ArrowLeftIcon size={16} />
          <span>Retour à la Taverne</span>
        </button>
      </form>
    </section>
  );
}
