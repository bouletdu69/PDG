import { useEffect, useRef } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  getE03Text,
  type LocalGameFinishSummary,
  type SupportedLocalGameSlug,
} from '@cdi/shared/games';
import type { GameSessionInput } from '@cdi/shared/session-client';
import { GameShell } from '../../components/GameShell.js';
import type { KeyValueStorage } from '../../lib/storage.js';
import {
  flushTelemetryBuffer,
  recordGameLaunch,
  recordLocalGameFinish,
} from '../../lib/telemetry.js';
import { ChiffouDoigtsView } from './ChiffouDoigtsView.js';
import { DuelsView } from './DuelsView.js';
import { FinitoView } from './FinitoView.js';
import { KinitoView } from './KinitoView.js';
import {
  clearActiveLocalGame,
  clearLocalGameState,
  readLocalGameFinishMeta,
  saveActiveLocalGame,
} from './localGamePersistence.js';
import { PrechoView } from './PrechoView.js';
import { getMyResult } from '../players/myResult.js';
import { useWakeLock } from './useWakeLock.js';
import { WizzWazzWouzzView } from './WizzWazzWouzzView.js';

export function recordLocalGameLaunch(
  game: Pick<GameEntry, 'slug' | 'zone'>,
  storage?: KeyValueStorage,
  now?: Date,
): void {
  recordGameLaunch(
    {
      gameSlug: game.slug,
      zone: game.zone,
      mode: 'jouable_local',
    },
    storage,
    now,
  );
}

export function createLocalClientSessionId(slug: SupportedLocalGameSlug): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `local:${slug}:${suffix}`.slice(0, 80);
}

export interface HandleLocalGameFinishOptions {
  readonly summary: LocalGameFinishSummary;
  readonly clientSessionId: string;
  readonly isAuthenticated: boolean;
  readonly onArchiveSession?: ((session: GameSessionInput) => Promise<unknown> | unknown) | undefined;
  readonly onGameFinished?: ((summary: LocalGameFinishSummary) => void) | undefined;
  readonly storage?: KeyValueStorage;
  readonly now?: Date;
}

/**
 * Traite une fin de partie locale (`E03-REQ-10`) :
 * - émet `local_game_finish` dans tous les cas (`terminee` et `abandonnee`)
 * - archive via `E02` (`onArchiveSession` / `offline-queue.ts`) uniquement si connecté ET `terminee`
 * - n'archive jamais `abandonnee` et ne bloque jamais les invités.
 */
export function processLocalGameFinish(options: HandleLocalGameFinishOptions): {
  readonly emittedTelemetry: true;
  readonly archivedAttempted: boolean;
  readonly sessionInput: GameSessionInput | null;
} {
  const now = options.now ?? new Date();
  recordLocalGameFinish(
    {
      gameSlug: options.summary.gameSlug,
      difficulty: options.summary.difficulty,
      duration_s: options.summary.duration_s,
    },
    options.storage,
    now,
  );
  options.onGameFinished?.(options.summary);

  let sessionInput: GameSessionInput | null = null;
  let archivedAttempted = false;
  if (
    options.isAuthenticated &&
    options.summary.status === 'terminee' &&
    options.onArchiveSession
  ) {
    sessionInput = {
      clientSessionId: options.clientSessionId,
      gameSlug: options.summary.gameSlug,
      mode: 'jouable_local',
      difficulty: options.summary.difficulty,
      status: 'terminee',
      outcome: options.summary.outcome.slice(0, 40) || 'terminee',
      duration_s: Math.max(0, Math.min(86400, Math.round(options.summary.duration_s))),
      playerCount: Math.max(1, Math.min(20, Math.round(options.summary.playerCount))),
        result: getMyResult(options.summary.winners, options.summary.playerCount),
      playedAt: now.toISOString(),
    };
    archivedAttempted = true;
    void options.onArchiveSession(sessionInput);
  }

  return {
    emittedTelemetry: true,
    archivedAttempted,
    sessionInput,
  };
}

export interface LocalGameHostProps {
  game: GameEntry;
  slug: SupportedLocalGameSlug;
  initialDifficulty: DifficultyLevel;
  startedAtMs?: number;
  isRestored?: boolean;
  isAuthenticated?: boolean;
  onArchiveSession?: (session: GameSessionInput) => Promise<unknown> | unknown;
  onExit: () => void;
  onGameFinished?: (summary: LocalGameFinishSummary) => void;
}

export function resolveExitAbandonSummary(
  slug: SupportedLocalGameSlug,
  fallbackDifficulty: DifficultyLevel,
  fallbackPlayerCount: number,
  storage?: KeyValueStorage,
): Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'> | null {
  const meta = readLocalGameFinishMeta(slug, storage);
  if (meta?.finished) {
    return null;
  }
  return {
    difficulty: meta?.difficulty ?? fallbackDifficulty,
    status: 'abandonnee',
    outcome: 'abandonnee',
    playerCount: meta?.playerCount ?? fallbackPlayerCount,
  };
}

export function LocalGameHost({
  game,
  slug,
  initialDifficulty,
  startedAtMs,
  isRestored = false,
  isAuthenticated = false,
  onArchiveSession,
  onExit,
  onGameFinished,
}: LocalGameHostProps) {
  const launchedRef = useRef(false);
  const finishedRef = useRef<boolean>(
    isRestored ? Boolean(readLocalGameFinishMeta(slug)?.finished) : false,
  );
  const startedAtRef = useRef<number>(startedAtMs ?? Date.now());
  const clientSessionIdRef = useRef<string>(createLocalClientSessionId(slug));

  // E03-REQ-07: maintenir l'écran éveillé pendant la manche si supporté.
  useWakeLock(true);

  // E03-REQ-07 / E03-REQ-09 / OKR-1: persister le jeu actif et enregistrer `game_launch` au montage (sauf restauration).
  useEffect(() => {
    const activeDifficulty = isRestored
      ? (readLocalGameFinishMeta(slug)?.difficulty ?? initialDifficulty)
      : initialDifficulty;
    saveActiveLocalGame({
      slug,
      difficulty: activeDifficulty,
      startedAtMs: startedAtRef.current,
    });
    if (launchedRef.current) return;
    launchedRef.current = true;
    if (isRestored) return;
    finishedRef.current = false;
    recordLocalGameLaunch(game);
    void flushTelemetryBuffer();
  }, [game, slug, initialDifficulty, isRestored]);

  const handleRestartMatch = () => {
    if (!finishedRef.current) return;
    finishedRef.current = false;
    const nowMs = Date.now();
    startedAtRef.current = nowMs;
    clientSessionIdRef.current = createLocalClientSessionId(slug);
    saveActiveLocalGame({
      slug,
      difficulty: initialDifficulty,
      startedAtMs: nowMs,
    });
    recordLocalGameLaunch(game);
    void flushTelemetryBuffer();
  };

  const handleFinishSummary = (
    partial: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>,
  ) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const duration_s = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
    const summary: LocalGameFinishSummary = {
      ...partial,
      gameSlug: slug,
      duration_s,
    };
    processLocalGameFinish({
      summary,
      clientSessionId: clientSessionIdRef.current,
      isAuthenticated,
      onArchiveSession,
      onGameFinished,
    });
    void flushTelemetryBuffer();
  };

  const handleExit = () => {
    if (!finishedRef.current) {
      const abandonSummary = resolveExitAbandonSummary(slug, initialDifficulty, game.minPlayers);
      if (abandonSummary) {
        handleFinishSummary(abandonSummary);
      } else {
        finishedRef.current = true;
      }
    }
    clearActiveLocalGame();
    clearLocalGameState(slug);
    onExit();
  };

  return (
    <GameShell
      sharedPhone
      title={game.name}
      subtitle={getE03Text('host', 'subtitle')}
      exitConfirmTitle={getE03Text('host', 'exitTitle')}
      exitConfirmDescription={getE03Text('host', 'exitDescription')}
      onExit={handleExit}
    >
      {slug === 'kinito' ? (
        <KinitoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      ) : slug === 'precho' ? (
        <PrechoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      ) : slug === 'finito' ? (
        <FinitoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      ) : slug === 'jeu-des-duels' ? (
        <DuelsView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      ) : slug === 'chiffou-doigts' ? (
        <ChiffouDoigtsView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      ) : (
        <WizzWazzWouzzView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={handleExit}
        />
      )}
    </GameShell>
  );
}
