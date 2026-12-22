import { useState } from 'react';
import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  clearWizzAnimals,
  createWizzState,
  finishWizzGame,
  getAnonymousPlayerLabel,
  getE03Text,
  getWizzPenalty,
  isWizzFirstTurn,
  playWazz,
  playWizz,
  playWouzz,
  recordWizzAnimal,
  recordWizzFault,
  resetWizzRound,
  setWizzDifficulty,
  setWizzPlayerCount,
  type LocalGameFinishSummary,
  type WizzDifficulty,
  type WizzFaultKind,
  type WizzState,
} from '@cdi/shared/games';
import { AlertIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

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
  const [choosingWouzzTarget, setChoosingWouzzTarget] = useState(false);

  const firstTurn = isWizzFirstTurn(state);
  const currentLabel = getAnonymousPlayerLabel(state.currentPlayerIndex);

  const handleAnimalSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (animalInput.trim().length === 0) return;
    setState((prev) => recordWizzAnimal(prev, animalInput));
    setAnimalInput('');
  };

  const handleFault = (kind: WizzFaultKind) => {
    setChoosingWouzzTarget(false);
    setState((prev) => recordWizzFault(prev, kind));
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setChoosingWouzzTarget(false);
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
    setChoosingWouzzTarget(false);
    onRestart?.();
    setState(createWizzState({ playerCount: state.playerCount, difficulty: state.difficulty }));
  };

  if (state.phase === 'finished') {
    const totalFaults = state.playerStats.reduce((sum, entry) => sum + entry.faults, 0);
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
          <p className="font-mono text-[13px] font-bold text-ink-light tabular-nums">
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {totalFaults} faute
            {totalFaults > 1 ? 's' : ''} · {state.citedAnimals.length} animaux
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
                  {entry.sips}g{entry.culSec > 0 ? ` · ${entry.culSec}CS` : ''} ({entry.faults}f)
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

      <PlayerCountStepper
        value={state.playerCount}
        min={3}
        max={20}
        onChange={(count) => setState((prev) => setWizzPlayerCount(prev, count))}
      />

      {/* Active turn & direction banner */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase tabular-nums">
            Manche {state.roundNumber} · Tour {state.turnCount + 1}
          </p>
          <p className="font-display text-[16px] font-black text-ink-light">
            {currentLabel}
            {state.awaitingAnimalForIndex !== null ? ' · Animal !' : ''}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 py-1.5 font-mono text-[12px] font-bold text-primary-amber uppercase">
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={state.direction === 'ccw' ? '-scale-x-100' : ''}
          >
            <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
          {state.direction === 'cw' ? 'Horaire' : 'Anti-horaire'}
        </span>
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
        {firstTurn ? (
          <p className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-diff-india px-3 py-1.5 font-mono text-[12px] font-bold text-ink-on-amber uppercase">
            <AlertIcon size={14} className="shrink-0" />
            {getE03Text('wizz-wazz-wouzz', 'firstTurnRule')}
          </p>
        ) : null}
        {state.lastPenaltyEvent ? (
          <p
            aria-live="polite"
            className="rounded-[10px] border-2 border-ink-outline bg-diff-nico px-3 py-2 font-display text-[14px] font-black text-white uppercase"
          >
            {getAnonymousPlayerLabel(state.lastPenaltyEvent.playerIndex)} —{' '}
            {state.lastPenaltyEvent.penalty.label}
          </p>
        ) : null}
      </div>

      {/* Main oral action buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            setChoosingWouzzTarget(false);
            setState((prev) => playWizz(prev));
          }}
          className="cel-outline-md cel-press inline-flex min-h-[54px] cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-2 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          Wizz
        </button>

        <button
          type="button"
          disabled={firstTurn}
          onClick={() => {
            setChoosingWouzzTarget(false);
            setState((prev) => playWazz(prev));
          }}
          className="cel-outline-md cel-press inline-flex min-h-[54px] cursor-pointer items-center justify-center rounded-[14px] bg-diff-souka px-2 font-display text-[16px] font-black tracking-[0.02em] text-white uppercase disabled:cursor-not-allowed disabled:opacity-45"
        >
          Wazz
        </button>

        <button
          type="button"
          disabled={firstTurn}
          onClick={() => setChoosingWouzzTarget((prev) => !prev)}
          className="cel-outline-md cel-press inline-flex min-h-[54px] cursor-pointer items-center justify-center rounded-[14px] bg-diff-india px-2 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-45"
        >
          Wouzz
        </button>
      </div>

      {choosingWouzzTarget && !firstTurn ? (
        <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
          <p className="font-display text-[14px] font-extrabold text-primary-amber uppercase">
            Qui doit citer un animal ?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: state.playerCount }, (_, idx) => idx)
              .filter((idx) => idx !== state.currentPlayerIndex)
              .map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setChoosingWouzzTarget(false);
                    setState((prev) => playWouzz(prev, idx));
                  }}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-black text-ink-light uppercase"
                >
                  {getAnonymousPlayerLabel(idx)}
                </button>
              ))}
          </div>
        </div>
      ) : null}

      {/* Fault recording buttons (exact penalties per difficulty) */}
      <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
        <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">
          Signaler une faute ({currentLabel})
        </p>
        {state.difficulty === 'india' ? (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleFault('animal')}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-2 font-mono text-[12px] font-bold text-white uppercase tabular-nums"
            >
              Animal · 5g
            </button>
            <button
              type="button"
              onClick={() => handleFault('wazz_or_slow')}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-2 font-mono text-[12px] font-bold text-white uppercase tabular-nums"
            >
              Wazz/lent · 8g
            </button>
            <button
              type="button"
              onClick={() => handleFault('wizz')}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-2 font-mono text-[12px] font-bold text-white uppercase tabular-nums"
            >
              Wizz · 10g
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleFault('generic')}
            className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-3 font-display text-[14px] font-black text-white uppercase"
          >
            Faute · {getWizzPenalty(state.difficulty, 'generic').label}
          </button>
        )}
      </div>

      {/* Optional animal tracker (non-blocking duplicate detection) */}
      <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[12px] font-bold text-ink-muted uppercase tabular-nums">
            Animaux cités ({state.citedAnimals.length})
          </p>
          {state.citedAnimals.length > 0 ? (
            <button
              type="button"
              onClick={() => setState((prev) => clearWizzAnimals(prev))}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 font-mono text-[12px] font-bold text-ink-light uppercase"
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
            placeholder="Animal (optionnel)"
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

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setChoosingWouzzTarget(false);
            setState((prev) => resetWizzRound(prev));
          }}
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
