import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  createPrechoState,
  finishPrechoGame,
  getE03Text,
  getPrechoDiceCount,
  rollPrechoTurn,
  setPrechoDifficulty,
  setPrechoPlayerCount,
  triggerPrechoWeirdFigure,
  type LocalGameFinishSummary,
  type PrechoDifficulty,
  type PrechoState,
  type PrechoTurnResult,
} from '@cdi/shared/games';
import { AlertIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { CapsuleBadge } from './CapsuleBadge.js';
import { DiceFace } from './DiceFace.js';
import { useDiceRoll } from './diceRoll.js';
import { DiceTray } from './DiceTray.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { getDefaultPlayerCount, usePlayerLabel, type PlayerLabeler } from '../players/playerNames.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

interface PrechoViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: PrechoState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const PRECHO_LEVELS: readonly PrechoDifficulty[] = ['souka', 'india', 'nico'];

const LEVEL_STYLES: Readonly<Record<PrechoDifficulty, string>> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

const LEVEL_LABELS: Readonly<Record<PrechoDifficulty, string>> = {
  souka: 'Souka · 0 dé',
  india: 'India · 1 dé',
  nico: 'Nico · 2 dés',
};

function describeResult(
  result: PrechoTurnResult,
  playerLabel: PlayerLabeler,
): { title: string; detail: string; tone: string } {
  const actor = playerLabel(result.playerIndex);
  switch (result.kind) {
    case 'give':
      return {
        title: `${actor} donne ${result.sips} gorgée${result.sips > 1 ? 's' : ''}`,
        detail: '2 capsules à l’endroit.',
        tone: 'bg-diff-souka text-white',
      };
    case 'drink':
      return {
        title: `${actor} boit ${result.sips} gorgée${result.sips > 1 ? 's' : ''}`,
        detail: '2 capsules à l’envers.',
        tone: 'bg-diff-nico text-white',
      };
    case 'become_precho':
      return {
        title: `${actor} devient le Précho !`,
        detail: '1 endroit / 1 envers · aucune gorgée.',
        tone: 'bg-primary-amber text-ink-on-amber',
      };
    case 'exit_precho':
      return {
        title: `${actor} sort du rôle de Précho !`,
        detail: '1 endroit / 1 envers réussi.',
        tone: 'bg-diff-souka text-white',
      };
    case 'precho_unchanged':
      return {
        title: `${actor} : Précho inchangé`,
        detail:
          result.prechoPlayerIndexAfter !== null
            ? `${playerLabel(result.prechoPlayerIndexAfter)} reste le Précho · aucune gorgée.`
            : 'Aucune gorgée.',
        tone: 'bg-surface-slate-hi text-ink-light',
      };
    case 'weird_figure':
      return {
        title: 'Figure bizarre !',
        detail: 'La table décide de la sentence.',
        tone: 'bg-diff-india text-ink-on-amber',
      };
  }
}

export function PrechoView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: PrechoViewProps) {
  const playerLabel = usePlayerLabel();
  const [state, setState] = usePersistedLocalGameState<PrechoState>(
    'precho',
    initialState,
    () => createPrechoState({ playerCount: getDefaultPlayerCount(3), difficulty: initialDifficulty }),
  );

  const isRolling = useDiceRoll(
    state.lastResult?.kind === 'weird_figure' ? null : state.lastResult,
  );
  const diceCount = getPrechoDiceCount(state.difficulty);
  const currentPlayerLabel = playerLabel(state.currentPlayerIndex);
  const prechoLabel =
    state.prechoPlayerIndex !== null ? playerLabel(state.prechoPlayerIndex) : null;
  const lastBanner = state.lastResult ? describeResult(state.lastResult, playerLabel) : null;

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishPrechoGame(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.turnNumber} lancer${state.turnNumber > 1 ? 's' : ''}`,
      playerCount: state.playerCount,
    });
  };

  const handleRestart = () => {
    if (state.phase !== 'finished') return;
    onRestart?.();
    setState(createPrechoState({ playerCount: state.playerCount, difficulty: state.difficulty }));
  };

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
          <p className="font-mono text-[13px] font-bold text-ink-light tabular-nums">
            {state.turnNumber} lancer{state.turnNumber > 1 ? 's' : ''} · {state.totalSipsGiven}{' '}
            donnée{state.totalSipsGiven > 1 ? 's' : ''} · {state.totalSipsDrunk} bue
            {state.totalSipsDrunk > 1 ? 's' : ''}
          </p>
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
      {/* Variant selector */}
      <div role="group" aria-label="Choisir la difficulté Précho" className="grid grid-cols-3 gap-2">
        {PRECHO_LEVELS.map((level) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              onClick={() => setState((prev) => setPrechoDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] ${
                LEVEL_STYLES[level]
              } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-80'}`}
            >
              {LEVEL_LABELS[level]}
            </button>
          );
        })}
      </div>

      {/* Player count stepper */}
      <PlayerCountStepper
        value={state.playerCount}
        onChange={(count) => setState((prev) => setPrechoPlayerCount(prev, count))}
      />

      {/* Current player & Précho status */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold text-ink-muted uppercase tabular-nums">
            Lancer #{state.turnNumber + 1}
          </p>
          <p className="font-display text-[16px] font-black text-ink-light">
            Tour de {currentPlayerLabel}
          </p>
        </div>

        <div
          data-roll-result
          aria-live="polite"
          className={`rounded-[10px] border-2 border-ink-outline px-2.5 py-1 text-right ${
            prechoLabel ? 'bg-primary-amber text-ink-on-amber' : 'bg-surface-night text-ink-muted'
          }`}
        >
          <p className="font-mono text-[12px] font-bold uppercase">Précho</p>
          <p className="font-display text-[14px] font-black">
            {prechoLabel ?? 'Aucun'}
          </p>
        </div>
      </div>

      {/* Felt tray: 2 capsules + 0/1/2 dice */}
      <DiceTray rolling={isRolling} className="cel-outline-md flex min-h-[196px] flex-col items-center justify-center gap-4 rounded-[14px] bg-surface-felt p-4">
        {state.lastResult && state.lastResult.kind !== 'weird_figure' ? (
          <>
            <div className="flex items-center justify-center gap-6">
              <CapsuleBadge face={state.lastResult.capsules[0]} index={0} />
              <CapsuleBadge face={state.lastResult.capsules[1]} index={1} />
            </div>

            {state.lastResult.dice.length > 0 ? (
              <div className="flex items-center justify-center gap-3">
                {state.lastResult.dice.map((die, idx) => (
                  <DiceFace key={idx} value={die} size={54} accent />
                ))}
              </div>
            ) : (
              <p className="font-mono text-[12px] font-bold text-ink-light uppercase">
                {state.lastResult.sips > 0
                  ? 'Mode sans dé (1 gorgée fixe)'
                  : 'Mode sans dé (aucune gorgée)'}
              </p>
            )}
          </>
        ) : state.lastResult?.kind === 'weird_figure' ? (
          <div className="flex flex-col items-center gap-2 text-center text-ink-light">
            <AlertIcon size={36} className="text-primary-amber" />
            <p className="font-display text-[18px] font-black text-primary-amber uppercase">
              Sentence libre
            </p>
            <p className="text-[14px] font-medium text-ink-light">
              {getE03Text('precho', 'weirdFigure')}
            </p>
          </div>
        ) : (
          <p className="text-center text-[15px] font-semibold text-ink-light">
            Prêt à lancer 2 capsules{diceCount > 0 ? ` et ${diceCount} dé${diceCount > 1 ? 's' : ''}` : ''}.
          </p>
        )}

        {lastBanner ? (
          <div
            aria-live="polite"
            className={`w-full rounded-[12px] border-[2.5px] border-ink-outline px-3.5 py-2.5 text-center ${lastBanner.tone}`}
          >
            <p className="font-display text-[16px] font-black uppercase">{lastBanner.title}</p>
            <p className="text-[14px] font-semibold">{lastBanner.detail}</p>
          </div>
        ) : null}
      </DiceTray>

      {/* Primary action */}
      <button
        type="button"
        onClick={() => setState((prev) => rollPrechoTurn(prev))}
        className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
      >
        <DiceIcon size={20} />
        <span>
          Lancer ({diceCount} dé{diceCount > 1 ? 's' : ''})
        </span>
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setState((prev) => triggerPrechoWeirdFigure(prev))}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <AlertIcon size={16} />
          <span>Figure bizarre</span>
        </button>

        <button
          type="button"
          onClick={handleFinish}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate px-3 font-display text-[13px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          Terminer
        </button>
      </div>

      {/* Recent history */}
      {state.history.length > 0 ? (
        <div data-roll-result className="cel-outline-sm flex flex-col gap-1.5 rounded-[14px] bg-surface-slate p-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">Historique</p>
            <p className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
              {state.totalSipsGiven} don. · {state.totalSipsDrunk} bue
              {state.totalSipsDrunk > 1 ? 's' : ''}
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {state.history.slice(0, 4).map((entry) => (
              <li
                key={entry.turnNumber}
                className="flex items-center justify-between rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1.5 font-mono text-[12px] text-ink-light tabular-nums"
              >
                <span>
                  #{entry.turnNumber} {playerLabel(entry.playerIndex)}
                </span>
                <span className="text-primary-amber">
                  {entry.kind === 'give'
                    ? `+${entry.sips} donnée${entry.sips > 1 ? 's' : ''}`
                    : entry.kind === 'drink'
                      ? `${entry.sips} bue${entry.sips > 1 ? 's' : ''}`
                      : entry.kind === 'become_precho'
                        ? 'Devient Précho'
                        : entry.kind === 'exit_precho'
                          ? 'Sort Précho'
                          : entry.kind === 'weird_figure'
                            ? 'Figure bizarre'
                            : 'Inchangé'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
