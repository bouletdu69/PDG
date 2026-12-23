import { useEffect, useState } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  createDiceTabletopState,
  evaluate421,
  evaluateJeuDuDe,
  evaluateQuintuplo,
  evaluateSimultaneousDice,
  finishDiceTabletop,
  getTabletopPreset,
  rollTabletopDice,
  setDiceTabletopDifficulty,
  setTabletopCupHidden,
  setTabletopDiceCount,
  toggleTabletopDieLock,
  type DiceTabletopState,
  type LocalGameFinishSummary,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import {
  CupIcon,
  DiceIcon,
  EyeIcon,
  MinusIcon,
  PlusIcon,
  RefreshIcon,
  TrophyIcon,
} from '../../components/Icons.js';
import { DiceFace } from '../local-games/DiceFace.js';
import { useDiceRoll } from '../local-games/diceRoll.js';
import { DiceTray } from '../local-games/DiceTray.js';
import { getDefaultPlayerCount, usePlayerNames } from '../players/playerNames.js';
import {
  isValidDiceTabletopState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { TabletopRulesDrawer } from './TabletopRulesDrawer.js';

export interface TabletopDiceViewProps {
  game: GameEntry;
  slug: TabletopGameSlug;
  initialDifficulty: DifficultyLevel;
  initialState?: DiceTabletopState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TabletopDiceView({
  game,
  slug,
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: TabletopDiceViewProps) {
  const [state, setState] = useState<DiceTabletopState>(() => {
    if (initialState) return initialState;
    const restored = readTabletopGameState<DiceTabletopState>(
      slug,
      (val): val is DiceTabletopState => isValidDiceTabletopState(slug, val),
    );
    if (restored) return restored;
    const fresh = createDiceTabletopState(slug, initialDifficulty);
    const freshPreset = getTabletopPreset(slug, initialDifficulty);
    return freshPreset.kind === 'dice' && freshPreset.simultaneousPlayers
      ? setTabletopDiceCount(fresh, getDefaultPlayerCount(fresh.diceCount))
      : fresh;
  });
  const isRolling = useDiceRoll(state.hasRolled ? state.rollCount : null);
  const playerNames = usePlayerNames();
  const shortLabel = (index: number) => playerNames[index] ?? `J${index + 1}`;
  const [tableRevealed, setTableRevealed] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState(slug, state);
  }, [slug, state, initialState]);

  const preset = getTabletopPreset(slug, state.difficulty);
  const showTimer = preset.kind === 'dice' && preset.showTimer;

  useEffect(() => {
    if (!showTimer || !timerRunning || state.phase === 'finished') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [showTimer, timerRunning, state.phase]);

  if (preset.kind !== 'dice') {
    return null;
  }

  const total = state.values.reduce<number>((sum, val) => sum + val, 0);
  const diceSize = state.diceCount >= 7 ? 52 : state.diceCount >= 5 ? 58 : 66;
  const escalationTier = Math.floor(elapsedSeconds / 300);
  const isMasked = state.cupHidden && state.hasRolled && !tableRevealed;

  const handleRoll = () => {
    setTableRevealed(false);
    setState((prev) => rollTabletopDice(prev));
  };

  const handleReset = () => {
    setTableRevealed(false);
    setElapsedSeconds(0);
    setTimerRunning(false);
    const fresh = createDiceTabletopState(slug, state.difficulty);
    setState(
      preset.simultaneousPlayers ? setTabletopDiceCount(fresh, state.diceCount) : fresh,
    );
    onRestart?.();
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setTimerRunning(false);
    setState((prev) => finishDiceTabletop(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.rollCount} lancer${state.rollCount > 1 ? 's' : ''}`,
      playerCount: preset.simultaneousPlayers ? state.diceCount : game.minPlayers,
    });
  };

  const renderEvaluationBanner = () => {
    if (!state.hasRolled) {
      return (
        <div className="cel-outline-sm rounded-[14px] bg-surface-slate p-3.5 text-center">
          <p className="text-[14px] font-semibold text-ink-muted">
            Prêt à lancer {state.diceCount} dé{state.diceCount > 1 ? 's' : ''}.
          </p>
        </div>
      );
    }
    if (isMasked) {
      return (
        <div className="cel-outline-sm rounded-[14px] bg-surface-slate p-3.5 text-center">
          <p className="font-display text-[15px] font-black text-primary-amber uppercase">
            Gobelet fermé
          </p>
          <p className="mt-0.5 text-[14px] font-medium text-ink-muted">
            Maintiens pour regarder en secret ou soulève pour la table.
          </p>
        </div>
      );
    }

    switch (preset.evaluator) {
      case 'quintuplo': {
        const res = evaluateQuintuplo(state.values, state.difficulty);
        return (
          <div className="cel-outline-sm rounded-[14px] bg-surface-paper p-3.5 text-center text-ink-paper">
            <p className="font-display text-[19px] font-black uppercase">{res.label}</p>
            <p className="mt-0.5 font-mono text-[13px] font-bold text-ink-paper-soft tabular-nums">
              {res.sipsLabel} · Total {total}
            </p>
          </div>
        );
      }
      case '421': {
        const res = evaluate421(state.values, state.difficulty);
        return (
          <div className="cel-outline-sm rounded-[14px] bg-surface-paper p-3.5 text-center text-ink-paper">
            <p className="font-display text-[20px] font-black uppercase">{res.label}</p>
            <p className="mt-0.5 font-mono text-[13px] font-bold text-ink-paper-soft tabular-nums">
              {res.sipsLabel} · Total {total}
            </p>
          </div>
        );
      }
      case 'jeu_du_de': {
        const first = state.values[0] ?? 1;
        const action = state.diceCount === 1 ? evaluateJeuDuDe(first) : `Somme : ${total}`;
        const tierLabel =
          state.difficulty === 'india' && escalationTier > 0
            ? ` · Palier +${escalationTier} gorgée${escalationTier > 1 ? 's' : ''}`
            : state.difficulty === 'nico' && escalationTier > 0
              ? ` · Palier ×${2 ** escalationTier}`
              : '';
        return (
          <div className="cel-outline-sm rounded-[14px] bg-surface-paper p-3.5 text-center text-ink-paper">
            <p className="font-display text-[18px] font-black uppercase">{action}</p>
            <p className="mt-0.5 font-mono text-[12px] font-bold text-ink-paper-soft tabular-nums">
              Face {first}
              {tierLabel}
            </p>
          </div>
        );
      }
      case 'simultaneous_players': {
        const res = evaluateSimultaneousDice(state.values);
        const minLabels = res.minIndices.map((i) => shortLabel(i)).join(', ');
        const maxLabels = res.maxIndices.map((i) => shortLabel(i)).join(', ');
        return (
          <div className="cel-outline-sm rounded-[14px] bg-surface-paper p-3.5 text-center text-ink-paper">
            <p className="font-display text-[18px] font-black uppercase tabular-nums">
              {res.allSame
                ? `Tous à ${res.min} !`
                : `Écart : ${res.diff} gorgée${res.diff > 1 ? 's' : ''}`}
            </p>
            <p className="mt-0.5 text-[14px] font-semibold text-ink-paper-soft tabular-nums">
              {res.allSame
                ? state.difficulty === 'nico'
                  ? `${res.min * res.min} gorgées (carré).`
                  : 'Cul sec général !'
                : `Plus bas (${res.min}) : ${minLabels} · Plus haut (${res.max}) : ${maxLabels}`}
            </p>
            {res.hasOneAndSix && state.difficulty !== 'souka' ? (
              <p className="mt-1 rounded-[8px] border-2 border-ink-outline bg-diff-nico px-2 py-1 font-mono text-[12px] font-bold text-white">
                {state.difficulty === 'nico'
                  ? `1 contre ${res.sixCount}×6 : le 1 boit ${res.sixCount} shot${res.sixCount > 1 ? 's' : ''} !`
                  : '1 contre 6 : le 1 boit 1 shot !'}
              </p>
            ) : null}
          </div>
        );
      }
    }
  };

  const renderDiceGrid = (revealed: boolean) => {
    const evalSim =
      preset.evaluator === 'simultaneous_players' && state.hasRolled && revealed
        ? evaluateSimultaneousDice(state.values)
        : null;

    return (
      <div className="flex flex-wrap items-center justify-center gap-3 py-2">
        {state.values.map((value, index) => {
          const isLocked = Boolean(state.locked[index]);
          const isMinPlayer = evalSim ? evalSim.minIndices.includes(index) && !evalSim.allSame : false;
          const isMaxPlayer = evalSim ? evalSim.maxIndices.includes(index) && !evalSim.allSame : false;
          const canToggleLock = preset.allowLock && state.hasRolled && revealed;
          const badge = preset.simultaneousPlayers ? shortLabel(index) : null;

          const card = (
            <div className="flex flex-col items-center gap-1">
              <div
                data-roll-ring={isLocked ? undefined : ''}
                className={`rounded-[16px] p-1 ${
                  isLocked
                    ? 'bg-primary-amber/25 ring-2 ring-primary-amber'
                    : isMinPlayer
                      ? 'bg-diff-nico/25 ring-2 ring-diff-nico'
                      : isMaxPlayer
                        ? 'bg-diff-souka/25 ring-2 ring-diff-souka'
                        : ''
                }`}
              >
                <DiceFace
                  value={value}
                  size={diceSize}
                  hidden={!revealed}
                  accent={isLocked}
                  still={isLocked}
                  label={
                    revealed
                      ? `${badge ? `${badge} ` : ''}Dé ${index + 1} : ${value}${isLocked ? ' (gardé)' : ''}`
                      : `Dé ${index + 1} masqué`
                  }
                />
              </div>
              {badge ? (
                <span className="font-mono text-[12px] font-bold text-ink-light tabular-nums">
                  {badge}
                </span>
              ) : isLocked ? (
                <span className="font-mono text-[12px] font-bold text-primary-amber uppercase">
                  Gardé
                </span>
              ) : canToggleLock ? (
                <span className="font-mono text-[12px] font-bold text-ink-muted">Garder</span>
              ) : null}
            </div>
          );

          if (canToggleLock) {
            return (
              <button
                key={`die-${index}`}
                type="button"
                aria-pressed={isLocked}
                disabled={isRolling}
                onClick={() => setState((prev) => toggleTabletopDieLock(prev, index))}
                className="cel-press cursor-pointer border-0 bg-transparent p-0"
              >
                {card}
              </button>
            );
          }
          return <div key={`die-${index}`}>{card}</div>;
        })}
      </div>
    );
  };

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[18px] bg-surface-slate p-5 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full border-[3px] border-ink-outline bg-primary-amber text-ink-on-amber">
            <TrophyIcon size={28} />
          </span>
          <h2 className="font-display text-[22px] font-black text-ink-light uppercase">
            Partie terminée
          </h2>
          <p className="text-[15px] font-semibold text-ink-muted tabular-nums">
            {state.rollCount} lancer{state.rollCount > 1 ? 's' : ''} effectué
            {state.rollCount > 1 ? 's' : ''}.
          </p>
          <div className="mt-1 flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Rejouer</span>
            </button>
            <button
              type="button"
              onClick={onRequestExit}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold text-ink-light uppercase"
            >
              Retour à la fiche
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <TabletopRulesDrawer
        game={game}
        selectedDifficulty={state.difficulty}
        onDifficultyChange={(next) =>
          setState((prev) => setDiceTabletopDifficulty(prev, next))
        }
      />

      {/* Dice count & hidden cup controls */}
      <div className="cel-outline-sm flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] font-bold text-ink-muted uppercase">
            {preset.simultaneousPlayers ? 'Joueurs' : 'Dés'}
          </span>
          <button
            type="button"
            aria-label={preset.simultaneousPlayers ? 'Retirer un joueur' : 'Retirer un dé'}
            disabled={state.diceCount <= preset.minCount}
            onClick={() => {
              setTableRevealed(false);
              setState((prev) => setTabletopDiceCount(prev, prev.diceCount - 1));
            }}
            className="cel-outline-sm cel-press grid h-11 w-11 cursor-pointer place-items-center rounded-[10px] bg-surface-slate-hi text-ink-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MinusIcon size={16} />
          </button>
          <span className="min-w-[2ch] text-center font-display text-[18px] font-black text-primary-amber tabular-nums">
            {state.diceCount}
          </span>
          <button
            type="button"
            aria-label={preset.simultaneousPlayers ? 'Ajouter un joueur' : 'Ajouter un dé'}
            disabled={state.diceCount >= preset.maxCount}
            onClick={() => {
              setTableRevealed(false);
              setState((prev) => setTabletopDiceCount(prev, prev.diceCount + 1));
            }}
            className="cel-outline-sm cel-press grid h-11 w-11 cursor-pointer place-items-center rounded-[10px] bg-surface-slate-hi text-ink-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon size={16} />
          </button>
        </div>

        <button
          type="button"
          aria-pressed={state.cupHidden}
          onClick={() => {
            setTableRevealed(false);
            setState((prev) => setTabletopCupHidden(prev, !prev.cupHidden));
          }}
          className={`cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] px-3 font-display text-[12px] font-extrabold uppercase ${
            state.cupHidden
              ? 'bg-primary-amber text-ink-on-amber'
              : 'bg-surface-night text-ink-muted'
          }`}
        >
          <CupIcon size={15} />
          <span>{state.cupHidden ? 'Gobelet actif' : 'Visible'}</span>
        </button>
      </div>

      {/* 5-min escalation stopwatch for Le jeu du dé */}
      {showTimer ? (
        <div className="cel-outline-sm flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-surface-night px-3.5 py-2.5">
          <div>
            <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">
              Chrono 5 min
            </p>
            <p className="font-display text-[20px] font-black text-primary-amber tabular-nums">
              {formatTimer(elapsedSeconds)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimerRunning((prev) => !prev)}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] bg-surface-slate-hi px-3 font-display text-[12px] font-black text-ink-light uppercase"
            >
              {timerRunning ? 'Pause' : 'Démarrer'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSeconds(0);
              }}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] bg-surface-slate px-3 font-display text-[12px] font-extrabold text-ink-muted uppercase"
            >
              RAZ
            </button>
          </div>
        </div>
      ) : null}

      {/* Main felt dice tray */}
      <DiceTray rolling={isRolling} className="cel-outline-md rounded-[18px] bg-surface-felt p-4">
        {isMasked ? (
          <HoldToReveal
            hiddenLabel="Maintenir pour voir les dés"
            revealedLabel="Relâche pour cacher"
          >
            {(revealed) => renderDiceGrid(revealed)}
          </HoldToReveal>
        ) : (
          renderDiceGrid(state.hasRolled)
        )}

        {isMasked ? (
          <button
            type="button"
            onClick={() => setTableRevealed(true)}
            className="cel-outline-sm cel-press mt-2.5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-night px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
          >
            <EyeIcon size={16} />
            <span>Soulever pour la table</span>
          </button>
        ) : null}

        {preset.allowLock && state.hasRolled && !isMasked ? (
          <p className="mt-1 text-center text-[13px] font-medium text-ink-light/85">
            Touche un dé pour le garder avant de relancer les autres.
          </p>
        ) : null}
      </DiceTray>

      <div data-roll-result>{renderEvaluationBanner()}</div>

      {/* Primary actions */}
      <button
        type="button"
        onClick={handleRoll}
        className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[17px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
      >
        <DiceIcon size={20} />
        <span>
          {state.locked.some(Boolean) && state.hasRolled
            ? 'Relancer les dés libres'
            : state.hasRolled
              ? 'Relancer les dés'
              : 'Lancer les dés'}
        </span>
      </button>

      {/* Roll history */}
      {state.history.length > 0 && !isMasked ? (
        <div data-roll-result className="cel-outline-sm rounded-[14px] bg-surface-slate p-3">
          <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">
            Derniers lancers
          </p>
          <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
            {state.history.slice(0, 5).map((entry, idx) => (
              <li
                key={`hist-${state.rollCount - idx}`}
                className="flex items-center justify-between gap-2 rounded-[8px] bg-surface-night px-2.5 py-1.5 font-mono text-[12px] font-bold tabular-nums"
              >
                <span className="text-ink-light">{entry.values.join(' · ')}</span>
                <span className="text-primary-amber">Total {entry.total}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleReset}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <RefreshIcon size={16} />
          <span>Réinitialiser</span>
        </button>
        <button
          type="button"
          onClick={handleFinish}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <TrophyIcon size={16} />
          <span>Terminer</span>
        </button>
      </div>
    </div>
  );
}
