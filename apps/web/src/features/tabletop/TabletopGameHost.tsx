import { useEffect, useRef } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  isDiceTableSlug,
  type LocalGameFinishSummary,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import type { GameSessionInput } from '@cdi/shared/session-client';
import { GameShell } from '../../components/GameShell.js';
import { flushTelemetryBuffer, recordGameLaunch, recordLocalGameFinish } from '../../lib/telemetry.js';
import { useWakeLock } from '../local-games/useWakeLock.js';
import { DiceTableView } from './DiceTableView.js';
import { DrunkPyramidView } from './DrunkPyramidView.js';
import { GreenLineView } from './GreenLineView.js';
import { RatoView } from './RatoView.js';
import { TabletopCardsView } from './TabletopCardsView.js';
import {
  clearActiveTabletopGame,
  clearTabletopGameState,
  saveActiveTabletopGame,
} from './tabletopPersistence.js';

export interface TabletopGameHostProps {
  game: GameEntry;
  slug: TabletopGameSlug;
  initialDifficulty: DifficultyLevel;
  startedAtMs?: number;
  isRestored?: boolean;
  isAuthenticated?: boolean;
  onArchiveSession?: (session: GameSessionInput) => Promise<unknown> | unknown;
  onExit: () => void;
}

function createTabletopClientSessionId(slug: TabletopGameSlug): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `tabletop:${slug}:${suffix}`.slice(0, 80);
}

export function TabletopGameHost({
  game,
  slug,
  initialDifficulty,
  startedAtMs,
  isRestored = false,
  isAuthenticated = false,
  onArchiveSession,
  onExit,
}: TabletopGameHostProps) {
  const launchedRef = useRef(false);
  const finishedRef = useRef(false);
  const startedAtRef = useRef<number>(startedAtMs ?? Date.now());
  const clientSessionIdRef = useRef<string>(createTabletopClientSessionId(slug));

  useWakeLock(true);

  useEffect(() => {
    saveActiveTabletopGame({
      slug,
      difficulty: initialDifficulty,
      startedAtMs: startedAtRef.current,
    });
    if (launchedRef.current) return;
    launchedRef.current = true;
    if (isRestored) return;
    finishedRef.current = false;
    recordGameLaunch({
      gameSlug: game.slug,
      zone: game.zone,
      mode: 'jouable_local',
    });
    void flushTelemetryBuffer();
  }, [game, slug, initialDifficulty, isRestored]);

  const handleRestart = () => {
    finishedRef.current = false;
    const nowMs = Date.now();
    startedAtRef.current = nowMs;
    clientSessionIdRef.current = createTabletopClientSessionId(slug);
    saveActiveTabletopGame({
      slug,
      difficulty: initialDifficulty,
      startedAtMs: nowMs,
    });
    recordGameLaunch({
      gameSlug: game.slug,
      zone: game.zone,
      mode: 'jouable_local',
    });
    void flushTelemetryBuffer();
  };

  const handleFinishSummary = (
    partial: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>,
  ) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const now = new Date();
    const duration_s = Math.max(0, Math.round((now.getTime() - startedAtRef.current) / 1000));
    recordLocalGameFinish(
      {
        gameSlug: slug,
        difficulty: partial.difficulty,
        duration_s,
      },
      undefined,
      now,
    );
    if (isAuthenticated && partial.status === 'terminee' && onArchiveSession) {
      const sessionInput: GameSessionInput = {
        clientSessionId: clientSessionIdRef.current,
        gameSlug: slug,
        mode: 'jouable_local',
        difficulty: partial.difficulty,
        status: 'terminee',
        outcome: partial.outcome.slice(0, 40) || 'terminee',
        duration_s: Math.max(0, Math.min(86400, duration_s)),
        playerCount: Math.max(1, Math.min(20, Math.round(partial.playerCount))),
        playedAt: now.toISOString(),
      };
      void onArchiveSession(sessionInput);
    }
    void flushTelemetryBuffer();
  };

  const handleExit = () => {
    if (!finishedRef.current) {
      handleFinishSummary({
        difficulty: initialDifficulty,
        status: 'abandonnee',
        outcome: 'abandonnee',
        playerCount: game.minPlayers,
      });
    }
    clearActiveTabletopGame();
    clearTabletopGameState(slug);
    onExit();
  };

  return (
    <GameShell
      sharedPhone
      title={game.name}
      subtitle="Dés & Cartes · Hors-ligne"
      exitConfirmTitle="Quitter la partie en cours ?"
      exitConfirmDescription="Ta manche sur la table sera fermée."
      onExit={handleExit}
    >
      {isDiceTableSlug(slug) ? (
        <DiceTableView
          game={game}
          slug={slug}
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestart}
          onRequestExit={handleExit}
        />
      ) : slug === 'ligne-verte' ? (
        <GreenLineView
          game={game}
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestart}
          onRequestExit={handleExit}
        />
      ) : slug === 'pyramide-de-l-ivresse' ? (
        <DrunkPyramidView
          game={game}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestart}
          onRequestExit={handleExit}
        />
      ) : slug === 'le-rato' ? (
        <RatoView
          game={game}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestart}
          onRequestExit={handleExit}
        />
      ) : (
        <TabletopCardsView
          game={game}
          slug={slug}
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestart}
          onRequestExit={handleExit}
        />
      )}
    </GameShell>
  );
}
