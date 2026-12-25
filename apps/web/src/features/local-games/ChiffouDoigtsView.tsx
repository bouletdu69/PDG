import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  CHIFFOU_LOSER_SIPS,
  createChiffouState,
  finishChiffouGame,
  getChiffouDiceCount,
  getE03Text,
  rollChiffouDice,
  setChiffouDifficulty,
  type ChiffouDifficulty,
  type ChiffouState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { useDiceRoll } from './diceRoll.js';
import { DiceTray } from './DiceTray.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';

interface ChiffouDoigtsViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: ChiffouState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const LEVELS: ReadonlyArray<{ level: ChiffouDifficulty; label: string; style: string }> = [
  { level: 'souka', label: 'Souka (5g)', style: 'bg-diff-souka text-white' },
  { level: 'india', label: 'India (1 dé)', style: 'bg-diff-india text-ink-on-amber' },
  { level: 'nico', label: 'Nico (2 dés)', style: 'bg-diff-nico text-white' },
];

export function ChiffouDoigtsView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: ChiffouDoigtsViewProps) {
  const [state, setState] = usePersistedLocalGameState<ChiffouState>(
    'chiffou-doigts',
    initialState,
    () => createChiffouState(initialDifficulty),
  );
  const isRolling = useDiceRoll(state.roll);
  const diceCount = getChiffouDiceCount(state.difficulty);

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishChiffouGame(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.rollCount} lancer${state.rollCount > 1 ? 's' : ''}`,
      playerCount: state.playerCount,
    });
  };

  const handleRestart = () => {
    if (state.phase !== 'finished') return;
    onRestart?.();
    setState(createChiffouState(state.difficulty));
  };

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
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
      <div role="group" aria-label="Choisir la difficulté" className="grid grid-cols-3 gap-2">
        {LEVELS.map(({ level, label, style }) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              onClick={() => setState((prev) => setChiffouDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] ${style} ${
                active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-80'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <DiceTray rolling={isRolling} className="cel-outline-md flex min-h-[176px] flex-col items-center justify-center gap-3 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
        {state.roll ? (
          <>
            <div className="flex items-center justify-center gap-3">
              {state.roll.dice.map((value, index) => (
                <DiceFace key={index} value={value} accent label={`Dé ${index + 1} : ${value}`} />
              ))}
            </div>
            <p className="font-display text-[17px] font-black text-primary-amber">
              Le prochain qui sort distribue {state.roll.total} gorgée
              {state.roll.total > 1 ? 's' : ''}
            </p>
          </>
        ) : (
          <p className="text-[15px] font-semibold">
            {getE03Text('chiffou-doigts', diceCount === 0 ? 'intro' : 'diceNote')}
          </p>
        )}
      </DiceTray>

      <p aria-live="polite" className="sr-only">
        {state.roll && !isRolling ? `Gorgées à distribuer : ${state.roll.total}` : ''}
      </p>

      {diceCount > 0 ? (
        <button
          type="button"
          onClick={() => setState((prev) => rollChiffouDice(prev))}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <DiceIcon size={20} />
          <span>{diceCount === 1 ? 'Lancer le dé' : 'Lancer les 2 dés'}</span>
        </button>
      ) : null}

      <ul className="cel-outline-sm m-0 flex list-none flex-col gap-1.5 rounded-[14px] bg-surface-slate p-3.5 text-[14px] font-semibold text-ink-light">
        <li>{getE03Text('chiffou-doigts', 'twoFingers')}</li>
        <li>Le dernier perdant boit {CHIFFOU_LOSER_SIPS} gorgées.</li>
      </ul>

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
