import { useState } from 'react';
import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  clearWizzAnimals,
  createWizzState,
  finishWizzGame,
  getE03Text,
  recordWizzAnimal,
  resetWizzRound,
  setWizzDifficulty,
  type LocalGameFinishSummary,
  type WizzDifficulty,
  type WizzState,
} from '@cdi/shared/games';
import { AlertIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';

interface WizzWazzWouzzViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: WizzState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const WIZZ_LEVELS: readonly WizzDifficulty[] = ['souka', 'india', 'nico'];

const LEVEL_STYLES: Readonly<Record<WizzDifficulty, string>> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

const LEVEL_LABELS: Readonly<Record<WizzDifficulty, string>> = {
  souka: 'Souka (3g)',
  india: 'India (5/8/10)',
  nico: 'Nico (CS)',
};

const LEVEL_PENALTY_NOTES: Readonly<Record<WizzDifficulty, string>> = {
  souka: getE03Text('wizz-wazz-wouzz', 'soukaPenalty'),
  india: getE03Text('wizz-wazz-wouzz', 'indiaPenalty'),
  nico: getE03Text('wizz-wazz-wouzz', 'nicoPenalty'),
};

export function WizzWazzWouzzView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: WizzWazzWouzzViewProps) {
  const [state, setState] = usePersistedLocalGameState<WizzState>(
    'wizz-wazz-wouzz',
    initialState,
    () => createWizzState({ playerCount: 4, difficulty: initialDifficulty }),
  );
  const [animalInput, setAnimalInput] = useState('');

  const handleAnimalSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (animalInput.trim().length === 0) return;
    setState((prev) => recordWizzAnimal(prev, animalInput));
    setAnimalInput('');
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishWizzGame(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.roundNumber} manche${state.roundNumber > 1 ? 's' : ''}`,
      playerCount: state.playerCount,
    });
  };

  const handleRestart = () => {
    if (state.phase !== 'finished') return;
    setAnimalInput('');
    onRestart?.();
    setState(createWizzState({ playerCount: state.playerCount, difficulty: state.difficulty }));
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
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {state.citedAnimals.length} animaux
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
      {/* Difficulty switcher */}
      <div
        role="group"
        aria-label="Choisir la difficulté Wizz Wazz Wouzz"
        className="grid grid-cols-3 gap-2"
      >
        {WIZZ_LEVELS.map((level) => {
          const active = state.difficulty === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              onClick={() => setState((prev) => setWizzDifficulty(prev, level))}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-1.5 font-mono text-[12px] font-bold uppercase shadow-[0_3px_0_#0e0b14] ${
                LEVEL_STYLES[level]
              } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-80'}`}
            >
              {LEVEL_LABELS[level]}
            </button>
          );
        })}
      </div>

      {/* Cited animals: the only thing the phone tracks, the rest is oral */}
      <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[12px] font-bold text-ink-muted uppercase tabular-nums">
            Animaux cités ({state.citedAnimals.length})
          </p>
          {state.citedAnimals.length > 0 ? (
            <button
              type="button"
              onClick={() => setState((prev) => clearWizzAnimals(prev))}
              className="inline-flex min-h-[48px] cursor-pointer items-center rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 font-mono text-[12px] font-bold text-ink-light uppercase"
            >
              Vider
            </button>
          ) : null}
        </div>

        <form onSubmit={handleAnimalSubmit} className="flex gap-2">
          <input
            type="text"
            value={animalInput}
            onChange={(event) => setAnimalInput(event.target.value)}
            placeholder="Quel animal ?"
            aria-label="Noter un animal cité"
            className="h-12 flex-1 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 text-[15px] font-medium text-ink-light placeholder:text-ink-muted/70"
          />
          <button
            type="submit"
            className="cel-outline-sm cel-press inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-3.5 font-display text-[14px] font-black text-ink-light uppercase"
          >
            Noter
          </button>
        </form>

        {state.duplicateAnimalWarning ? (
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-diff-india px-3 py-2 text-[14px] font-bold text-ink-on-amber"
          >
            <AlertIcon size={16} className="shrink-0" />
            <span>{state.duplicateAnimalWarning}</span>
          </p>
        ) : null}

        {state.citedAnimals.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {state.citedAnimals.map((animal) => (
              <span
                key={animal}
                className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-1 font-mono text-[12px] font-bold text-ink-light"
              >
                {animal}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Offline oral guide card */}
      <div className="cel-outline-md flex flex-col gap-2 rounded-[14px] bg-surface-felt p-4 text-ink-light">
        <p className="font-display text-[14px] font-black text-primary-amber uppercase">
          Guide oral hors-ligne
        </p>
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[14px] font-medium leading-[1.4]">
          <li>{getE03Text('wizz-wazz-wouzz', 'wizzRule')}</li>
          <li>{getE03Text('wizz-wazz-wouzz', 'wazzRule')}</li>
          <li>{getE03Text('wizz-wazz-wouzz', 'wouzzRule')}</li>
        </ul>
        <p className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 py-1.5 font-mono text-[12px] font-bold text-ink-light">
          {LEVEL_PENALTY_NOTES[state.difficulty]}
        </p>
        <p className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-diff-india px-3 py-1.5 font-mono text-[12px] font-bold text-ink-on-amber uppercase">
          <AlertIcon size={14} className="shrink-0" />
          {getE03Text('wizz-wazz-wouzz', 'firstTurnRule')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setState((prev) => resetWizzRound(prev))}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <RefreshIcon size={16} />
          <span>Nouvelle manche</span>
        </button>

        <button
          type="button"
          onClick={handleFinish}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          Terminer
        </button>
      </div>
    </div>
  );
}
