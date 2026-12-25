import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  createFinitoState,
  distributeFinitoKinito,
  finishFinitoGame,
  formatKinitoScoreLabel,
  getE03Text,
  getFinitoCurrentPlayerIndex,
  nextFinitoRound,
  rollFinitoTurn,
  setFinitoDifficulty,
  setFinitoPlayerCount,
  type FinitoDifficulty,
  type FinitoState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { AlertIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { useDiceRoll } from './diceRoll.js';
import { DiceTray } from './DiceTray.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

interface FinitoViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: FinitoState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const FINITO_LEVELS: readonly FinitoDifficulty[] = ['souka', 'india', 'nico'];

const LEVEL_STYLES: Readonly<Record<FinitoDifficulty, string>> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

const LEVEL_LABELS: Readonly<Record<FinitoDifficulty, string>> = {
  souka: 'Souka',
  india: 'India (+51)',
  nico: 'Nico (+Kinito)',
};

export function FinitoView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: FinitoViewProps) {
  const playerLabel = usePlayerLabel();
  const [state, setState] = usePersistedLocalGameState<FinitoState>(
    'finito',
    initialState,
    () => createFinitoState({ playerCount: getDefaultPlayerCount(3), difficulty: initialDifficulty }),
  );

  const isRolling = useDiceRoll(state.lastRoll);
  const currentPlayerIndex = getFinitoCurrentPlayerIndex(state);
  const currentPlayerLabel =
    currentPlayerIndex !== null ? playerLabel(currentPlayerIndex) : null;
  const canAdjustPlayers =
    state.phase === 'rolling' && Object.keys(state.roundRolls).length === 0;
  const isDuelContext =
    state.phase === 'duel' ||
    ((state.phase === 'kinito_distribution' || state.phase === 'round_over') &&
      state.returnPhaseAfterKinito === 'duel');
  const activeRollMap = isDuelContext ? state.duelRolls : state.roundRolls;
  const activeParticipants = isDuelContext ? state.duelParticipants : state.turnQueue;

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishFinitoGame(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.roundNumber} manche${state.roundNumber > 1 ? 's' : ''}`,
      playerCount: state.playerCount,
    });
  };

  const handleRestart = () => {
    if (state.phase !== 'finished') return;
    onRestart?.();
    setState(createFinitoState({ playerCount: state.playerCount, difficulty: state.difficulty }));
  };

  if (state.phase === 'finished') {
    const totalCulSec = state.playerStats.reduce((sum, entry) => sum + entry.culSec, 0);
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
          <p className="font-mono text-[13px] font-bold text-ink-light tabular-nums">
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {totalCulSec} cul sec ·{' '}
            {state.collectiveFiftyOneCount} × 51
          </p>
        </div>

        <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {state.playerStats.map((entry, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 py-2 text-[14px]"
              >
                <span className="font-display font-extrabold text-ink-light">
                  {playerLabel(idx)}
                </span>
                <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  {entry.sips} gorg. · {entry.culSec} CS
                </span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <RefreshIcon size={18} />
          <span>{getE03Text('host', 'replay')}</span>
        </button>

        <button
          type="button"
          onClick={onRequestExit}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          {getE03Text('host', 'backToCard')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Difficulty switcher */}
      <div role="group" aria-label="Choisir la difficulté Finito" className="grid grid-cols-3 gap-2">
        {FINITO_LEVELS.map((level) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              onClick={() => setState((prev) => setFinitoDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] ${
                LEVEL_STYLES[level]
              } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-80'}`}
            >
              {LEVEL_LABELS[level]}
            </button>
          );
        })}
      </div>

      {canAdjustPlayers ? (
        <PlayerCountStepper
          value={state.playerCount}
          onChange={(count) => setState((prev) => setFinitoPlayerCount(prev, count))}
        />
      ) : null}

      {/* Status header */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase tabular-nums">
            Manche {state.roundNumber} {isDuelContext ? '· DUEL D’ÉGALITÉ' : ''}
          </p>
          <p data-roll-result className="font-display text-[16px] font-black text-ink-light">
            {state.phase === 'round_over' && state.loserIndex !== null
              ? `${playerLabel(state.loserIndex)} perd la manche`
              : state.phase === 'kinito_distribution' && state.pendingKinitoFromIndex !== null
                ? `${playerLabel(state.pendingKinitoFromIndex)} distribue un Kinito`
                : currentPlayerLabel
                  ? `Tour de ${currentPlayerLabel}`
                  : 'En cours'}
          </p>
        </div>

        <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-1 font-mono text-[12px] font-bold text-ink-muted tabular-nums">
          {state.playerCount} joueurs
        </span>
      </div>

      {/* Felt tray */}
      <DiceTray rolling={isRolling} className="cel-outline-md flex min-h-[176px] flex-col items-center justify-center gap-3 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
        {state.lastRoll ? (
          <>
            <div className="flex items-center gap-4">
              <DiceFace
                value={state.lastRoll.roll.die1}
                accent={state.lastRoll.triggeredKinito || state.lastRoll.triggeredFiftyOne}
              />
              <DiceFace
                value={state.lastRoll.roll.die2}
                accent={state.lastRoll.triggeredKinito || state.lastRoll.triggeredFiftyOne}
              />
            </div>

            <p className="font-mono text-[16px] font-bold text-primary-amber tabular-nums">
              {playerLabel(state.lastRoll.playerIndex)} :{' '}
              {formatKinitoScoreLabel(state.lastRoll.roll.score)}
            </p>

            {state.lastRoll.triggeredFiftyOne ? (
              <div
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-diff-india px-3 py-1.5 font-mono text-[12px] font-bold text-ink-on-amber uppercase tabular-nums"
              >
                <AlertIcon size={15} />
                51 ! Toute la table boit {state.playerCount} gorgées
              </div>
            ) : null}

            {state.phase === 'round_over' && state.loserIndex !== null ? (
              <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-diff-nico px-4 py-2.5 text-white">
                <p className="font-display text-[17px] font-black uppercase">
                  {playerLabel(state.loserIndex)} — Cul sec !
                </p>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-[15px] font-semibold text-ink-light">
            {getE03Text('finito', 'intro')} Prêt ?
          </p>
        )}
      </DiceTray>

      {/* Phase controls */}
      {state.phase === 'kinito_distribution' && state.pendingKinitoFromIndex !== null ? (
        <div data-roll-result className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
          <p className="font-display text-[15px] font-black text-primary-amber uppercase">
            Kinito ({state.pendingKinitoScore}) ! Choisis la cible
          </p>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: state.playerCount }, (_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setState((prev) => distributeFinitoKinito(prev, idx))}
                className={`cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] px-3 font-display text-[14px] font-black uppercase ${
                  idx === state.pendingKinitoFromIndex
                    ? 'bg-surface-night text-ink-muted'
                    : 'bg-diff-nico text-white'
                }`}
              >
                {playerLabel(idx)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {state.phase === 'rolling' || state.phase === 'duel' ? (
        <button
          type="button"
          onClick={() => setState((prev) => rollFinitoTurn(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <DiceIcon size={20} />
          <span>
            {state.phase === 'duel'
              ? `Duel · Lancer (${currentPlayerLabel ?? ''})`
              : `Lancer (${currentPlayerLabel ?? ''})`}
          </span>
        </button>
      ) : null}

      {state.phase === 'round_over' ? (
        <button
          data-roll-result
          type="button"
          onClick={() => setState((prev) => nextFinitoRound(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          Manche suivante
        </button>
      ) : null}

      <button
        type="button"
        onClick={handleFinish}
        className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
      >
        Terminer la partie
      </button>

      {/* Active round scores */}
      <div data-roll-result className="cel-outline-sm flex flex-col gap-1.5 rounded-[14px] bg-surface-slate p-3">
        <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
          {isDuelContext
            ? state.phase === 'round_over'
              ? 'Scores du duel'
              : 'Participants au duel'
            : 'Scores de la manche'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {activeParticipants.map((playerIndex) => {
            const roll = activeRollMap[playerIndex];
            const stats = state.playerStats[playerIndex];
            const isActive = playerIndex === currentPlayerIndex;
            return (
              <div
                key={playerIndex}
                className={`flex items-center justify-between rounded-[10px] border-2 px-2.5 py-1.5 text-[13px] ${
                  isActive
                    ? 'border-primary-amber bg-surface-slate-hi'
                    : 'border-ink-outline bg-surface-night'
                }`}
              >
                <span className="font-display font-bold text-ink-light">
                  {playerLabel(playerIndex)}
                </span>
                <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  {roll ? roll.score : '—'}
                  {stats && stats.culSec > 0 ? ` · ${stats.culSec}CS` : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
