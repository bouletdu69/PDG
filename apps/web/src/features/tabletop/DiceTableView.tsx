import { useEffect, useState } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  QUINTUPLO_COMBOS,
  acceptQuintuplo,
  announceQuintuplo,
  callQuintuploLiar,
  canRollDiceTable,
  createDiceTableState,
  evaluate421,
  finishDiceTable,
  formatQuintuploClaim,
  getDiceTimerMs,
  getJeuDuDeSips,
  getQuintuploSips,
  isClaimAtLeast,
  isDiceTableBetweenRounds,
  pickLastHand,
  readQuintuploHand,
  resetDiceTimer,
  rollDiceTable,
  setDiceTableBaseSips,
  setDiceTableDifficulty,
  setDiceTablePlayerCount,
  toggleDiceTimer,
  type DiceTableScore,
  type DiceTableSlug,
  type DiceTableState,
  type DieValue,
  type LocalGameFinishSummary,
  type QuintuploClaim,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import { DiceIcon, PauseIcon, PlayIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from '../local-games/DiceFace.js';
import { useDiceRoll } from '../local-games/diceRoll.js';
import { DiceTray } from '../local-games/DiceTray.js';
import { PlayerCountStepper } from '../local-games/PlayerCountStepper.js';
import {
  getDefaultPlayerCount,
  personalizeMessage,
  usePlayerLabel,
  usePlayerNames,
} from '../players/playerNames.js';
import { PRIMARY_BTN, SECONDARY_BTN } from './boardStyles.js';
import {
  isValidDiceTableState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { TabletopRulesDrawer } from './TabletopRulesDrawer.js';
import { useTapGuard } from './useTapGuard.js';

export interface DiceTableViewProps {
  game: GameEntry;
  slug: DiceTableSlug;
  initialDifficulty: DifficultyLevel;
  initialState?: DiceTableState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const TRAY =
  'cel-outline-md flex min-h-[150px] flex-col items-center justify-center gap-3 rounded-[18px] bg-surface-felt p-4 text-center text-ink-light';
const PANEL = 'cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3';
const CHIP =
  'cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] px-2 font-display text-[14px] font-extrabold disabled:cursor-not-allowed disabled:opacity-35';
const CHIP_ON = 'border-ink-light bg-primary-amber text-ink-on-amber';
const CHIP_OFF = 'border-ink-outline bg-surface-night text-ink-light';
const PANEL_TITLE = 'font-display text-[15px] font-black text-primary-amber';

function describeScore(score: DiceTableScore): string {
  return [
    `${score.drunk} bues`,
    score.given > 0 ? `${score.given} données` : '',
    score.shots > 0 ? `${score.shots} shot${score.shots > 1 ? 's' : ''}` : '',
    score.culSecs > 0 ? `${score.culSecs} cul sec` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function DiceScores({ state }: { state: DiceTableState }) {
  const playerLabel = usePlayerLabel();
  return (
    <ul
      data-roll-result
      aria-label="Gorgées de la partie"
      className="cel-outline-sm m-0 flex list-none flex-col gap-1 rounded-[14px] bg-surface-slate p-2.5 text-left"
    >
      {state.scores.map((score, index) => (
        <li key={index} className="flex items-center justify-between gap-2 px-1.5 py-0.5">
          <span className="truncate font-display text-[14px] font-extrabold text-ink-light">
            {playerLabel(index)}
          </span>
          <span className="shrink-0 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
            {describeScore(score)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DiceRow({ values, names }: { values: readonly DieValue[]; names?: readonly string[] }) {
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      {values.map((value, index) => (
        <div key={index} className="flex max-w-[76px] flex-col items-center gap-1.5">
          <DiceFace
            value={value}
            size={values.length > 6 ? 50 : 58}
            label={`${names?.[index] ?? `Dé ${index + 1}`} : ${value}`}
          />
          {names ? (
            <span className="max-w-full truncate text-[13px] font-bold">{names[index]}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

interface PartProps {
  state: DiceTableState;
  update: (change: (prev: DiceTableState) => DiceTableState) => void;
}

function Throws421({ state }: { state: DiceTableState }) {
  const playerLabel = usePlayerLabel();
  const { stage, queue } = state.round421;
  const isBetween = state.round421.throws.length === 0;
  const throws = isBetween ? (state.lastThrows ?? []) : state.round421.throws;
  if (throws.length === 0) return null;
  // Une fois la manche jugée, on garde les lancers affichés jusqu'au suivant.
  const waiting = isBetween && stage === 'main' ? [] : queue;
  return (
    <ul className="m-0 flex w-full list-none flex-col gap-1 p-0 text-[14px] font-bold">
      {throws.map((entry) => (
        <li key={entry.player} className="flex justify-between gap-2">
          <span className="truncate">{playerLabel(entry.player)}</span>
          <span className="shrink-0 text-primary-amber">{evaluate421(entry.values).label}</span>
        </li>
      ))}
      {waiting.map((player) => (
        <li key={`wait-${player}`} className="flex justify-between gap-2 opacity-70">
          <span className="truncate">{playerLabel(player)}</span>
          <span>doit lancer</span>
        </li>
      ))}
    </ul>
  );
}

function formatTimer(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function PenaltyPanel({ state, update }: PartProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasTimer = state.difficulty !== 'souka';
  const isRunning = hasTimer && state.startedAtMs !== null;
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const now = Math.max(nowMs, state.startedAtMs ?? 0);
  const sips = getJeuDuDeSips(state, state.baseSips, now);
  const timerMs = getDiceTimerMs(state, now);
  const act = (change: (prev: DiceTableState, at: number) => DiceTableState) => {
    const at = Date.now();
    setNowMs(at);
    update((prev) => change(prev, at));
  };
  return (
    <div className={PANEL}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[14px] font-extrabold text-ink-light">
          Pénalité : {sips} gorgées
        </span>
        <div role="group" aria-label="Gorgées de départ" className="flex gap-1.5">
          {([2, 3] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={state.baseSips === value}
              aria-label={`${value} gorgées de départ`}
              onClick={() => update((prev) => setDiceTableBaseSips(prev, value))}
              className={`${CHIP} min-w-[48px] ${state.baseSips === value ? CHIP_ON : CHIP_OFF}`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      {hasTimer ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span
              role="timer"
              aria-label="Chrono"
              className="font-mono text-[28px] leading-none font-bold text-primary-amber tabular-nums"
            >
              {formatTimer(timerMs)}
            </span>
            <span className="text-right text-[13px] font-semibold text-ink-muted tabular-nums">
              {state.difficulty === 'nico' ? 'Gorgées doublées' : '+1 gorgée'} toutes les 5 min
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => act(toggleDiceTimer)}
              className={`${CHIP} gap-1.5 ${isRunning ? CHIP_OFF : CHIP_ON}`}
            >
              {isRunning ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
              <span>{isRunning ? 'Pause' : timerMs > 0 ? 'Reprendre' : 'Démarrer'}</span>
            </button>
            <button
              type="button"
              disabled={timerMs === 0}
              onClick={() => act(resetDiceTimer)}
              className={`${CHIP} gap-1.5 ${CHIP_OFF}`}
            >
              <RefreshIcon size={16} />
              <span>Remettre à zéro</span>
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function PlayerPicker({
  title,
  players,
  selected,
  onPick,
}: {
  title: string;
  players: readonly number[];
  selected?: number | null;
  onPick: (player: number) => void;
}) {
  const playerLabel = usePlayerLabel();
  return (
    <>
      <p className={PANEL_TITLE}>{title}</p>
      <div className="grid grid-cols-3 gap-2">
        {players.map((player) => (
          <button
            key={player}
            type="button"
            aria-pressed={selected === undefined ? undefined : selected === player}
            onClick={() => onPick(player)}
            className={`${CHIP} ${selected === player ? CHIP_ON : CHIP_OFF}`}
          >
            <span className="truncate">{playerLabel(player)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function AnnouncePanel({ state, update }: PartProps) {
  const [rank, setRank] = useState<number | null>(null);
  const [face, setFace] = useState<DieValue | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const floor = state.quintuplo.claim;
  const combo = QUINTUPLO_COMBOS.find((entry) => entry.rank === rank);
  const claim: QuintuploClaim | null = rank && face ? { rank, face } : null;
  const others = state.scores.map((_, index) => index).filter((index) => index !== state.turn);
  const picked = others.length === 1 ? (others[0] ?? null) : target;

  return (
    <div className={PANEL}>
      <p className={PANEL_TITLE}>
        {floor ? `Annonce au moins : ${formatQuintuploClaim(floor)}` : 'Que veux-tu annoncer ?'}
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {QUINTUPLO_COMBOS.map((entry) => (
          <button
            key={entry.rank}
            type="button"
            aria-pressed={rank === entry.rank}
            disabled={!entry.faces.some((value) => isClaimAtLeast({ rank: entry.rank, face: value }, floor))}
            onClick={() => {
              setRank(entry.rank);
              setFace(null);
            }}
            className={`${CHIP} flex-col leading-tight ${rank === entry.rank ? CHIP_ON : CHIP_OFF}`}
          >
            <span>{entry.label}</span>
            <span className="font-mono text-[12px] opacity-80">
              {getQuintuploSips(state.difficulty, entry.rank)} g
            </span>
          </button>
        ))}
      </div>
      {combo ? (
        <>
          <p className="text-[14px] font-semibold text-ink-muted">
            {combo.rank === 6 ? 'Suite jusqu’à' : combo.rank === 3 ? 'La plus haute paire' : 'De'}
          </p>
          <div className="grid grid-cols-6 gap-1.5">
            {combo.faces.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={face === value}
                aria-label={`Annoncer ${value}`}
                disabled={!isClaimAtLeast({ rank: combo.rank, face: value }, floor)}
                onClick={() => setFace(value)}
                className={`${CHIP} ${face === value ? CHIP_ON : CHIP_OFF}`}
              >
                {value}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {others.length > 1 ? (
        <PlayerPicker title="À qui ?" players={others} selected={target} onPick={setTarget} />
      ) : null}
      <button
        type="button"
        disabled={!claim || picked === null}
        onClick={() => {
          if (claim && picked !== null) update((prev) => announceQuintuplo(prev, claim, picked));
        }}
        className={PRIMARY_BTN}
      >
        Annoncer
      </button>
    </div>
  );
}

function QuintuploTray({ state }: { state: DiceTableState }) {
  const { step } = state.quintuplo;
  if (step === 'reveal') {
    return (
      <>
        <DiceRow values={state.dice} />
        <p className="text-[15px] font-bold">
          Sous le gobelet : {formatQuintuploClaim(readQuintuploHand(state.dice))}
        </p>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {Array.from({ length: 5 }, (_, index) => (
          <DiceFace key={index} value={1} hidden size={48} label={`Dé ${index + 1} caché`} />
        ))}
      </div>
      <p className="text-[15px] font-semibold">
        {step === 'roll' ? 'Secoue le gobelet, sans montrer les dés.' : 'Les dés restent sous le gobelet.'}
      </p>
    </>
  );
}

function getTurnTitle(state: DiceTableState, label: (index: number) => string): string {
  if (state.slug === 'jeu-des-des') return 'Tout le monde lance';
  if (state.awaitingLastHand) return 'Dernier à lever la main';
  const { step, target } = state.quintuplo;
  if (state.slug === 'le-quintuplo' && step === 'announce') return `À ${label(state.turn)} d’annoncer`;
  if (state.slug === 'le-quintuplo' && step === 'respond' && target !== null) {
    return `À ${label(target)} de répondre`;
  }
  return `À ${label(state.turn)} de lancer`;
}

export function DiceTableView({
  game,
  slug,
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: DiceTableViewProps) {
  const [state, setState] = useState<DiceTableState>(
    () =>
      initialState ??
      readTabletopGameState<DiceTableState>(slug, (value): value is DiceTableState =>
        isValidDiceTableState(slug, value),
      ) ??
      createDiceTableState(
        slug,
        initialDifficulty,
        Math.min(game.maxPlayers, getDefaultPlayerCount(3)),
      ),
  );
  const names = usePlayerNames();
  const playerLabel = usePlayerLabel();
  const isRolling = useDiceRoll(state.rollCount > 0 ? state.rollCount : null);
  const { step, claim, target, pot } = state.quintuplo;
  const guard = useTapGuard(state.rollCount + (step === 'respond' ? 0.5 : 0));

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState(slug, state);
  }, [slug, state, initialState]);

  const restart = () => {
    setState({
      ...createDiceTableState(slug, state.difficulty, state.scores.length),
      baseSips: state.baseSips,
    });
    onRestart?.();
  };

  const finish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishDiceTable(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.rollCount} lancer${state.rollCount > 1 ? 's' : ''}`,
      playerCount: state.scores.length,
    });
  };

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[18px] bg-surface-slate p-5 text-center">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-ink-light">Partie terminée</h2>
        </div>
        <DiceScores state={state} />
        <button type="button" onClick={restart} className={PRIMARY_BTN}>
          <RefreshIcon size={18} />
          <span>Rejouer</span>
        </button>
        <button type="button" onClick={onRequestExit} className={SECONDARY_BTN}>
          Retour à la fiche
        </button>
      </div>
    );
  }

  const isQuintuplo = slug === 'le-quintuplo';
  const canEdit = isDiceTableBetweenRounds(state);
  const hasScores = state.scores.some(
    (score) => score.drunk + score.given + score.shots + score.culSecs > 0,
  );

  return (
    <div className="flex flex-col gap-3">
      <TabletopRulesDrawer
        game={game}
        selectedDifficulty={state.difficulty}
        onDifficultyChange={(next) => setState((prev) => setDiceTableDifficulty(prev, next))}
      />

      <p
        data-roll-result
        className="text-center font-display text-[19px] font-black text-ink-light"
      >
        {getTurnTitle(state, playerLabel)}
      </p>

      <DiceTray rolling={isRolling} className={TRAY}>
        {isQuintuplo ? (
          <QuintuploTray state={state} />
        ) : state.dice.length > 0 ? (
          <DiceRow
            values={state.dice}
            {...(slug === 'jeu-des-des' ? { names: state.dice.map((_, i) => playerLabel(i)) } : {})}
          />
        ) : (
          <p className="text-[15px] font-semibold">
            {slug === 'jeu-des-des' ? 'Un dé par joueur, tous en même temps.' : 'Prêt à lancer.'}
          </p>
        )}
        {slug === '421' ? <Throws421 state={state} /> : null}
      </DiceTray>

      <p
        data-roll-result
        role="status"
        aria-live="polite"
        className={
          state.verdict
            ? 'cel-outline-sm rounded-[12px] bg-surface-paper px-3 py-2.5 text-center text-[16px] font-extrabold text-ink-paper'
            : 'sr-only'
        }
      >
        {state.verdict ? personalizeMessage(state.verdict, names) : ''}
      </p>

      {isQuintuplo && step === 'announce' ? (
        <>
          <HoldToReveal
            hiddenLabel={`${playerLabel(state.turn)} seul : maintenir pour voir`}
            revealedLabel="Relâche pour cacher"
          >
            {(revealed) =>
              revealed ? (
                <div className={TRAY}>
                  <DiceRow values={state.dice} />
                  <p className="text-[15px] font-bold">
                    {formatQuintuploClaim(readQuintuploHand(state.dice))}
                  </p>
                </div>
              ) : null
            }
          </HoldToReveal>
          <AnnouncePanel key={state.rollCount} state={state} update={setState} />
        </>
      ) : null}

      {isQuintuplo && step === 'respond' && claim && target !== null ? (
        <div className={PANEL}>
          <p className="text-center text-[15px] font-bold text-ink-light">
            {playerLabel(state.turn)} annonce
          </p>
          <p className="text-center font-display text-[20px] font-black text-primary-amber">
            {formatQuintuploClaim(claim)}
          </p>
          <p className="text-center text-[14px] font-semibold text-ink-muted">
            En jeu : {pot} gorgée{pot > 1 ? 's' : ''}
          </p>
          <button
            type="button"
            onClick={() => guard(() => setState((prev) => callQuintuploLiar(prev)))}
            className={PRIMARY_BTN}
          >
            Menteur !
          </button>
          <button
            type="button"
            onClick={() => guard(() => setState((prev) => acceptQuintuplo(prev)))}
            className={SECONDARY_BTN}
          >
            Je le crois, je relance
          </button>
        </div>
      ) : null}

      {state.awaitingLastHand ? (
        <div data-roll-result className={PANEL}>
          <PlayerPicker
            title="Qui a levé la main en dernier ?"
            players={state.scores.map((_, index) => index)}
            onPick={(player) => setState((prev) => pickLastHand(prev, player))}
          />
        </div>
      ) : null}

      {canRollDiceTable(state) ? (
        <button
          type="button"
          onClick={() => guard(() => setState((prev) => rollDiceTable(prev)))}
          className={PRIMARY_BTN}
        >
          <DiceIcon size={20} />
          <span>
            {slug !== 'le-jeu-du-de'
              ? 'Lancer les dés'
              : state.rollCount > 0
                ? 'Relancer le dé'
                : 'Lancer le dé'}
          </span>
        </button>
      ) : null}

      {slug === 'le-jeu-du-de' ? <PenaltyPanel state={state} update={setState} /> : null}
      {canEdit ? (
        <PlayerCountStepper
          value={state.scores.length}
          min={hasScores ? state.scores.length : game.minPlayers}
          max={game.maxPlayers}
          onChange={(count) => setState((prev) => setDiceTablePlayerCount(prev, count))}
        />
      ) : null}
      {slug === 'le-jeu-du-de' ? null : <DiceScores state={state} />}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={restart} className={SECONDARY_BTN}>
          <RefreshIcon size={16} />
          <span>Recommencer</span>
        </button>
        <button type="button" onClick={finish} className={SECONDARY_BTN}>
          <TrophyIcon size={16} />
          <span>Terminer</span>
        </button>
      </div>
    </div>
  );
}
