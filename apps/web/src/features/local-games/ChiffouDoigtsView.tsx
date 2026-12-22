import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  createChiffouState,
  finishChiffouGame,
  getAnonymousPlayerLabel,
  getChiffouDiceSpec,
  getE03Text,
  markChiffouExactGuess,
  nextChiffouRound,
  rollChiffouPenaltyDie,
  rollChiffouTierDie,
  setChiffouDifficulty,
  setChiffouPlayerCount,
  type ChiffouDifficulty,
  type ChiffouState,
  type ChiffouVariantSlug,
  type DieValue,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { AlertIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

interface ChiffouDoigtsViewProps {
  variantSlug: ChiffouVariantSlug;
  initialDifficulty: DifficultyLevel;
  initialState?: ChiffouState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const CLASSIC_LEVELS: readonly ChiffouDifficulty[] = ['souka', 'india', 'nico'];
const V2_LEVELS: readonly ChiffouDifficulty[] = ['india', 'nico'];

const LEVEL_STYLES: Readonly<Record<ChiffouDifficulty, string>> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

function getLevelLabel(variantSlug: ChiffouVariantSlug, level: ChiffouDifficulty): string {
  if (variantSlug === 'chifoudoigt-v2') {
    return level === 'nico' ? 'Nico (2d6)' : 'India (1d6)';
  }
  if (level === 'souka') return 'Souka (5g)';
  if (level === 'india') return 'India (5×d6)';
  return 'Nico (5×d12)';
}

function DieTwelveBadge({ value }: { value: number }) {
  return (
    <svg
      width={68}
      height={68}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`Dé 12 faces : ${value}`}
      className="shrink-0 drop-shadow-[0_4px_0_#0e0b14]"
    >
      <polygon
        points="32,3 50,9 61,24 61,40 50,55 32,61 14,55 3,40 3,24 14,9"
        fill="#FFB800"
        stroke="#0E0B14"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <text
        x="32"
        y="39"
        textAnchor="middle"
        fill="#161002"
        fontSize="24"
        fontWeight="900"
        fontFamily="JetBrains Mono, ui-monospace, monospace"
      >
        {value}
      </text>
    </svg>
  );
}

function renderChiffouDice(dice: readonly number[], dieSides: 6 | 12 | null) {
  if (!dieSides) {
    return null;
  }
  const safeDice = dice.filter(
    (val) => Number.isInteger(val) && val >= 1 && val <= dieSides,
  );
  if (safeDice.length === 0) {
    return null;
  }
  if (dieSides === 12) {
    return (
      <div className="flex items-center justify-center gap-3">
        {safeDice.map((val, idx) => (
          <DieTwelveBadge key={idx} value={val} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center gap-3">
      {safeDice.map((val, idx) => (
        <DiceFace key={idx} value={val as DieValue} accent label={`Dé 6 faces : ${val}`} />
      ))}
    </div>
  );
}

export function ChiffouDoigtsView({
  variantSlug,
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: ChiffouDoigtsViewProps) {
  const [state, setState] = usePersistedLocalGameState<ChiffouState>(
    variantSlug,
    initialState,
    () =>
      createChiffouState({
        variantSlug,
        playerCount: 4,
        difficulty: initialDifficulty,
      }),
  );

  const levels = variantSlug === 'chifoudoigt-v2' ? V2_LEVELS : CLASSIC_LEVELS;
  const spec = getChiffouDiceSpec(variantSlug, state.difficulty);
  const canAdjustPlayers =
    state.phase === 'playing' && state.eliminatedPlayerIndices.length === 0;

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishChiffouGame(prev));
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
    setState(
      createChiffouState({
        variantSlug,
        playerCount: state.playerCount,
        difficulty: state.difficulty,
      }),
    );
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
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {state.playerCount}{' '}
            joueurs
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
                  {getAnonymousPlayerLabel(idx)}
                </span>
                <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  {variantSlug === 'chifoudoigt-v2'
                    ? `${entry.sipsGiven} don. · ${entry.losses} déf.`
                    : `${entry.sipsDrunk} gorg. · ${entry.losses} déf.`}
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
        aria-label={`Choisir la difficulté ${variantSlug}`}
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` }}
      >
        {levels.map((level) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              disabled={state.phase !== 'playing'}
              aria-pressed={active}
              onClick={() => setState((prev) => setChiffouDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] disabled:cursor-not-allowed disabled:opacity-45 ${
                LEVEL_STYLES[level]
              } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-80'}`}
            >
              {getLevelLabel(variantSlug, level)}
            </button>
          );
        })}
      </div>

      {canAdjustPlayers ? (
        <PlayerCountStepper
          value={state.playerCount}
          min={3}
          max={16}
          onChange={(count) => setState((prev) => setChiffouPlayerCount(prev, count))}
        />
      ) : null}

      {/* Status header */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase tabular-nums">
            Manche {state.roundNumber} · {state.activePlayerIndices.length} restant
            {state.activePlayerIndices.length > 1 ? 's' : ''}
          </p>
          <p className="font-display text-[16px] font-black text-ink-light">
            {state.phase === 'awaiting_penalty_roll' && state.loserIndex !== null
              ? `${getAnonymousPlayerLabel(state.loserIndex)} lance le dé`
              : state.phase === 'round_over' && state.loserIndex !== null
                ? `${getAnonymousPlayerLabel(state.loserIndex)} perd la manche`
                : `Annonce max : ${state.maxPossibleFingers} doigts`}
          </p>
        </div>

        <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-1 font-mono text-[12px] font-bold text-primary-amber uppercase tabular-nums">
          {spec.diceCount === 0
            ? '5g fixe'
            : variantSlug === 'chifoudoigt-v2'
              ? `${spec.diceCount}d${spec.dieSides}`
              : `5×d${spec.dieSides}`}
        </span>
      </div>

      {/* 2 doigts reminder */}
      {state.twoFingersRuleActive ? (
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex items-center gap-2 rounded-[12px] bg-diff-india px-3.5 py-2.5 text-ink-on-amber"
        >
          <AlertIcon size={18} className="shrink-0" />
          <p className="font-display text-[14px] font-black uppercase">
            {getE03Text('chiffou-doigts', 'twoFingers')}
          </p>
        </div>
      ) : null}

      {/* Felt tray */}
      <div className="cel-outline-md flex min-h-[176px] flex-col items-center justify-center gap-3 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
        {variantSlug === 'chifoudoigt-v2' && state.tierRoll ? (
          <>
            {renderChiffouDice(state.tierRoll.dice, spec.dieSides)}
            <p className="font-mono text-[16px] font-bold text-primary-amber tabular-nums">
              Palier {state.activePlayerIndices.length} joueurs : {state.tierRoll.sips} gorgée
              {state.tierRoll.sips > 1 ? 's' : ''} à distribuer
            </p>
          </>
        ) : state.finalRoll && state.phase === 'round_over' ? (
          <>
            {state.finalRoll.dice.length > 0
              ? renderChiffouDice(state.finalRoll.dice, spec.dieSides)
              : null}
            <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-diff-nico px-4 py-2.5 text-white">
              <p className="font-display text-[17px] font-black uppercase tabular-nums">
                {state.loserIndex !== null ? getAnonymousPlayerLabel(state.loserIndex) : ''} boit{' '}
                {state.finalRoll.sips} gorgées
              </p>
              {spec.diceCount > 0 ? (
                <p className="font-mono text-[12px] font-bold tabular-nums">
                  5 × {state.finalRoll.total} = {state.finalRoll.sips}
                </p>
              ) : null}
            </div>
          </>
        ) : state.phase === 'round_over' && variantSlug === 'chifoudoigt-v2' ? (
          <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-4 py-3 text-ink-light">
            <p className="font-display text-[17px] font-black text-primary-amber uppercase">
              Dernier joueur :{' '}
              {state.loserIndex !== null ? getAnonymousPlayerLabel(state.loserIndex) : ''}
            </p>
          </div>
        ) : (
          <>
            <p className="text-[15px] font-semibold text-ink-light">
              {getE03Text(variantSlug, 'intro')}
            </p>
            <p className="font-mono text-[12px] font-bold text-ink-light/90">
              {getE03Text(
                variantSlug,
                state.difficulty === 'souka'
                  ? 'soukaNote'
                  : state.difficulty === 'nico'
                    ? 'nicoNote'
                    : 'indiaNote',
              )}
            </p>
          </>
        )}
      </div>

      {/* V2 tier die roll button */}
      {variantSlug === 'chifoudoigt-v2' && state.phase === 'playing' ? (
        <button
          type="button"
          onClick={() => setState((prev) => rollChiffouTierDie(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <DiceIcon size={20} />
          <span>
            {state.tierRoll
              ? `Relancer le palier (${spec.diceCount}d${spec.dieSides})`
              : `Lancer le dé du palier (${spec.diceCount}d${spec.dieSides})`}
          </span>
        </button>
      ) : null}

      {/* Classic final penalty roll */}
      {state.phase === 'awaiting_penalty_roll' ? (
        <button
          type="button"
          onClick={() => setState((prev) => rollChiffouPenaltyDie(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-diff-nico px-4 font-display text-[16px] font-black tracking-[0.02em] text-white uppercase"
        >
          <DiceIcon size={20} />
          <span>Lancer le dé pénalité (5×d{spec.dieSides})</span>
        </button>
      ) : null}

      {/* Active players elimination grid */}
      {state.phase === 'playing' ? (
        <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
          <p className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Compte exact ? Tape le joueur qui sort
          </p>
          <div className="grid grid-cols-2 gap-2">
            {state.activePlayerIndices.map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setState((prev) => markChiffouExactGuess(prev, idx))}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-black text-ink-light uppercase"
              >
                {getAnonymousPlayerLabel(idx)} sort
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {state.phase === 'round_over' ? (
        <button
          type="button"
          onClick={() => setState((prev) => nextChiffouRound(prev))}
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
    </div>
  );
}
