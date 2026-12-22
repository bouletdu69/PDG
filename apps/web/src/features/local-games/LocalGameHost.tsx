import { useEffect, useRef } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import type { LocalGameFinishSummary, SupportedLocalGameSlug } from '@cdi/shared/games';
import { GameShell } from '../../components/GameShell.js';
import type { KeyValueStorage } from '../../lib/storage.js';
import { flushTelemetryBuffer, recordGameLaunch } from '../../lib/telemetry.js';
import { FinitoView } from './FinitoView.js';
import { KinitoView } from './KinitoView.js';
import { PrechoView } from './PrechoView.js';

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

export interface LocalGameHostProps {
  game: GameEntry;
  slug: SupportedLocalGameSlug;
  initialDifficulty: DifficultyLevel;
  onExit: () => void;
  /**
   * Point de branchement préparé pour `3.2` (`sessionStorage`, `WakeLock`,
   * télémétrie `local_game_finish` et archivage `E02` via `session.ts`).
   */
  onGameFinished?: (summary: LocalGameFinishSummary) => void;
}

export function LocalGameHost({
  game,
  slug,
  initialDifficulty,
  onExit,
  onGameFinished,
}: LocalGameHostProps) {
  const launchedRef = useRef(false);
  const finishedRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());

  // E03-REQ-09 / OKR-1: enregistrer `game_launch` (mode `jouable_local`) au démarrage de la partie locale.
  useEffect(() => {
    if (launchedRef.current) return;
    launchedRef.current = true;
    finishedRef.current = false;
    startedAtRef.current = Date.now();
    recordLocalGameLaunch(game);
    void flushTelemetryBuffer();
  }, [game]);

  const handleRestartMatch = () => {
    if (!finishedRef.current) return;
    finishedRef.current = false;
    startedAtRef.current = Date.now();
    recordLocalGameLaunch(game);
    void flushTelemetryBuffer();
  };

  const handleFinishSummary = (
    partial: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>,
  ) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const duration_s = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
    onGameFinished?.({
      ...partial,
      gameSlug: slug,
      duration_s,
    });
  };

  return (
    <GameShell
      title={game.name}
      subtitle="Mode 1 tel · Hors-ligne"
      exitConfirmTitle="Quitter la partie en cours ?"
      exitConfirmDescription="Ta manche locale ne sera pas sauvegardée."
      onExit={onExit}
    >
      {slug === 'kinito' ? (
        <KinitoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={onExit}
        />
      ) : slug === 'precho' ? (
        <PrechoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={onExit}
        />
      ) : (
        <FinitoView
          initialDifficulty={initialDifficulty}
          onFinishSummary={handleFinishSummary}
          onRestart={handleRestartMatch}
          onRequestExit={onExit}
        />
      )}
    </GameShell>
  );
}
