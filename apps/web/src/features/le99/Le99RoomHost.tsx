import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LE99_GAME_SLUG,
  validateLe99Pseudo,
  type Le99Difficulty,
  type Le99JackChoice,
} from '@cdi/shared/le99-client';
import { ArrowLeftIcon, QrCodeIcon } from '../../components/Icons.js';
import { flushTelemetryBuffer, recordGameLaunch } from '../../lib/telemetry.js';
import { Le99LobbyView } from './Le99LobbyView.js';
import { createLe99RoomClient, type Le99RoomClient } from './roomClient.js';
import {
  clearRoomToken,
  readLastGuestPseudo,
  saveLastGuestPseudo,
  saveRoomToken,
} from './roomStorage.js';
import {
  createActionId,
  createInitialLe99ViewState,
  mapTerminalError,
  TERMINAL_ERROR_CODES,
  type Le99ClientViewState,
} from './roomStore.js';
import { Le99TableView } from './Le99TableView.js';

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

  useEffect(() => {
    viewStatusRef.current = view.status;
  }, [view.status]);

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

  const teardownClient = useCallback(() => {
    sessionGenRef.current += 1;
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, []);

  // Reset when switching between create / another room code.
  useEffect(() => {
    if (view.status === 'connecting') {
      teardownClient();
      launchedRoundRef.current = 0;
      setBusy(false);
      setView(createInitialLe99ViewState(defaultPseudo));
      return;
    }
    if (view.status === 'active' && roomCode !== null && view.roomState?.roomCode !== roomCode) {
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
    setView((prev) => ({
      ...prev,
      inlineError: null,
      terminalError: null,
      ...(prev.status === 'terminal_error' ? { status: 'prompt' } : {}),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, teardownClient]);

  useEffect(() => {
    return () => {
      teardownClient();
    };
  }, [teardownClient]);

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
      onRoomExpired: (expired) => {
        clearRoomToken(expired.roomCode);
        teardownClient();
        setView((prev) => ({
          ...prev,
          status: 'terminal_error',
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
        if (viewStatusRef.current !== 'active') {
          teardownClient();
        }
        setView((prev) => ({
          ...prev,
          inlineError: 'Connexion temps réel impossible pour le moment.',
          ...(prev.status === 'connecting' ? { status: 'prompt' } : {}),
        }));
        setBusy(false);
      },
    });
    clientRef.current = client;
    return client;
  }, [teardownClient]);

  const handleSubmitEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateLe99Pseudo(pseudoInput);
    if (!validation.ok) {
      setView((prev) => ({ ...prev, inlineError: validation.message }));
      return;
    }

    setBusy(true);
    setView((prev) => ({ ...prev, status: 'connecting', inlineError: null, terminalError: null }));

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

    saveLastGuestPseudo(validation.pseudo);
    saveRoomToken(response.data.roomCode, {
      token: response.data.reconnectToken,
      playerId: response.data.playerId,
      pseudo: response.data.pseudo,
    });

    setView((prev) => ({
      ...prev,
      status: 'active',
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
    const activeCode = view.roomState?.roomCode;
    if (activeCode && clientRef.current) {
      setBusy(true);
      await clientRef.current.leaveRoom(activeCode);
      clearRoomToken(activeCode);
      setBusy(false);
    }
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
        busy={busy}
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
        busy={busy}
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
