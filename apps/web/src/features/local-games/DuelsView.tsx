import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  challengeDuelsTarget,
  createDuelsState,
  finishDuelsGame,
  getE03Text,
  getValidDuelsTargets,
  nextDuelsRound,
  rollDuelsTurn,
  setDuelsDifficulty,
  setDuelsPlayerCount,
  toggleDuelsPlayerDrinking,
  type DuelsDifficulty,
  type DuelsState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { AlertIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { useDiceRoll } from './diceRoll.js';
import { DiceTray } from './DiceTray.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

interface DuelsViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: DuelsState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const DUELS_LEVELS: readonly DuelsDifficulty[] = ['souka', 'india', 'nico'];

const LEVEL_STYLES: Readonly<Record<DuelsDifficulty, string>> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

const LEVEL_LABELS: Readonly<Record<DuelsDifficulty, string>> = {
  souka: 'Souka',
  india: 'India (×2)',
  nico: 'Nico (3 nuls)',
};

const LEVEL_NOTES: Readonly<Record<DuelsDifficulty, string>> = {
  souka: getE03Text('jeu-des-duels', 'soukaNote'),
  india: getE03Text('jeu-des-duels', 'indiaNote'),
  nico: getE03Text('jeu-des-duels', 'nicoNote'),
};

export function DuelsView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: DuelsViewProps) {
  const playerLabel = usePlayerLabel();
  const [state, setState] = usePersistedLocalGameState<DuelsState>(
    'jeu-des-duels',
    initialState,
    () => createDuelsState({ playerCount: getDefaultPlayerCount(3), difficulty: initialDifficulty }),
  );

  const isRolling = useDiceRoll(state.lastRoll);

  const activeLabel = playerLabel(state.activePlayerIndex);
  const canAdjustPlayers = state.phase === 'rolling' && state.potSips === 0;
  const validTargets = getValidDuelsTargets(state);
  const onlyOtherIsDrinking =
    state.phase === 'choosing_target' && state.playerCount === 2 && validTargets.length === 0;
  const otherTwoPlayerIndex = state.activePlayerIndex === 0 ? 1 : 0;

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishDuelsGame(prev));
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
    setState(createDuelsState({ playerCount: state.playerCount, difficulty: state.difficulty }));
  };

  if (state.phase === 'finished') {
    const totalCulSec = state.playerStats.reduce((sum, entry) => sum + entry.culSec, 0);
    const totalSips = state.playerStats.reduce((sum, entry) => sum + entry.sips, 0);
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
          <p className="font-mono text-[13px] font-bold text-ink-light tabular-nums">
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {totalSips} gorg. ·{' '}
            {totalCulSec} CS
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
      <div
        role="group"
        aria-label="Choisir la difficulté Jeu des duels"
        className="grid grid-cols-3 gap-2"
      >
        {DUELS_LEVELS.map((level) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              disabled={!canAdjustPlayers}
              aria-pressed={active}
              onClick={() => setState((prev) => setDuelsDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] disabled:cursor-not-allowed disabled:opacity-45 ${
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
          onChange={(count) => setState((prev) => setDuelsPlayerCount(prev, count))}
        />
      ) : null}

      {/* Status header */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase tabular-nums">
            Manche {state.roundNumber} · Duel {state.duelChainCount}
          </p>
          <p data-roll-result className="font-display text-[16px] font-black text-ink-light">
            {state.phase === 'round_over' && state.loserIndex !== null
              ? `${playerLabel(state.loserIndex)} perd le duel`
              : state.phase === 'choosing_target'
                ? `${activeLabel} choisit sa cible`
                : state.phase === 'challenging'
                  ? `Défi pour ${activeLabel}`
                  : `Tour de ${activeLabel}`}
          </p>
        </div>

        <div className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 text-right">
          <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">Cumul</p>
          <p data-roll-result className="font-mono text-[16px] font-bold text-primary-amber tabular-nums">
            {state.potSips}g
          </p>
        </div>
      </div>

      {/* Felt tray */}
      <DiceTray rolling={isRolling} className="cel-outline-md flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
        {state.lastRoll ? (
          <>
            <div className="flex items-center gap-4">
              <DiceFace value={state.lastRoll.die1} accent={state.lastRoll.isValid} />
              <DiceFace value={state.lastRoll.die2} accent={state.lastRoll.isValid} />
            </div>
            <p className="font-mono text-[16px] font-bold text-primary-amber tabular-nums">
              {state.lastRoll.label}
              {state.lastRoll.addedSips > 0 ? ` · +${state.lastRoll.addedSips}g` : ''}
            </p>
          </>
        ) : (
          <p className="text-[15px] font-semibold text-ink-light">
            {getE03Text('jeu-des-duels', 'intro')}
          </p>
        )}

        {state.barRoll && (state.phase === 'choosing_target' || state.phase === 'challenging') ? (
          <p className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 py-1 font-mono text-[12px] font-bold text-ink-light uppercase tabular-nums">
            À égaler ou battre : {state.barRoll.label}
          </p>
        ) : null}

        {state.difficulty === 'nico' && state.phase !== 'round_over' ? (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-surface-slate-hi px-3 py-1 font-mono text-[12px] font-bold text-ink-light tabular-nums"
          >
            <AlertIcon size={14} className="text-diff-india" />
            Jets nuls consécutifs : {state.consecutiveNullRolls} / 3
          </span>
        ) : null}

        {state.lastOutcome?.kind === 'triple_null_cul_sec' ? (
          <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-diff-nico px-4 py-2.5 text-white">
            <p className="font-display text-[16px] font-black uppercase">
              {state.loserIndex !== null ? `${playerLabel(state.loserIndex)} — ` : ''}
              {getE03Text('jeu-des-duels', 'tripleNull')}
              {state.lastOutcome.sips > 0
                ? ` (+${state.lastOutcome.sips} gorgée${state.lastOutcome.sips > 1 ? 's' : ''})`
                : ''}
            </p>
          </div>
        ) : state.lastOutcome?.kind === 'duel_lost' && state.loserIndex !== null ? (
          <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-diff-nico px-4 py-2.5 text-white">
            <p className="font-display text-[16px] font-black uppercase">
              {playerLabel(state.loserIndex)} boit {state.lastOutcome.sips} gorgée
              {state.lastOutcome.sips > 1 ? 's' : ''}
            </p>
          </div>
        ) : null}

        <p className="text-[14px] font-medium text-ink-light/90">{LEVEL_NOTES[state.difficulty]}</p>
      </DiceTray>

      {/* Phase controls */}
      {state.phase === 'rolling' || state.phase === 'challenging' ? (
        <button
          type="button"
          onClick={() => setState((prev) => rollDuelsTurn(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <DiceIcon size={20} />
          <span>
            {state.phase === 'challenging'
              ? `Relever le défi (${activeLabel})`
              : `Lancer 2 dés (${activeLabel})`}
          </span>
        </button>
      ) : null}

      {state.phase === 'choosing_target' ? (
        <div data-roll-result className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
          <p className="font-display text-[15px] font-black text-primary-amber uppercase">
            Choisis un joueur à défier
          </p>
          <p className="text-[14px] font-medium text-ink-muted">
            {getE03Text('jeu-des-duels', 'drinkingRule')}
          </p>

          {validTargets.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {validTargets.map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setState((prev) => challengeDuelsTarget(prev, idx))}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-diff-india px-3 font-display text-[14px] font-black text-ink-on-amber uppercase"
                >
                  Défier {playerLabel(idx)}
                </button>
              ))}
            </div>
          ) : onlyOtherIsDrinking ? (
            <button
              type="button"
              onClick={() =>
                setState((prev) =>
                  challengeDuelsTarget(prev, otherTwoPlayerIndex, { allowDrinkingOverride: true }),
                )
              }
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-diff-india px-3 font-display text-[14px] font-black text-ink-on-amber uppercase"
            >
              {getE03Text('jeu-des-duels', 'overrideTwoPlayers')}
            </button>
          ) : (
            <p className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 py-2 text-[14px] font-semibold text-ink-light">
              Tous les autres joueurs boivent encore. Libère un siège ci-dessous.
            </p>
          )}
        </div>
      ) : null}

      {state.phase === 'round_over' ? (
        <button
          data-roll-result
          type="button"
          onClick={() => setState((prev) => nextDuelsRound(prev))}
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

      {/* Scoreboard & drinking status toggle */}
      <div data-roll-result className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3">
        <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
          Table (tape un siège pour basculer « boit »)
        </p>
        <div className="grid grid-cols-2 gap-2">
          {state.playerStats.map((entry, idx) => {
            const isDrinking = state.drinkingPlayerIndices.includes(idx);
            const isActive = idx === state.activePlayerIndex;
            return (
              <button
                key={idx}
                type="button"
                aria-pressed={isDrinking}
                onClick={() => setState((prev) => toggleDuelsPlayerDrinking(prev, idx))}
                className={`cel-press flex min-h-[48px] cursor-pointer items-center justify-between gap-1.5 rounded-[10px] border-2 px-2.5 py-1.5 text-left ${
                  isDrinking
                    ? 'border-diff-nico bg-surface-slate-hi'
                    : isActive
                      ? 'border-primary-amber bg-surface-slate-hi'
                      : 'border-ink-outline bg-surface-night'
                }`}
              >
                <span className="truncate font-display text-[13px] font-bold text-ink-light">
                  {playerLabel(idx)}
                  {isDrinking ? ' · boit' : ''}
                </span>
                <span className="shrink-0 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  {entry.sips}g{entry.culSec > 0 ? ` · ${entry.culSec}CS` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
