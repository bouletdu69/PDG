import { useEffect, useState } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  GREEN_LINE_CARDS,
  GREEN_LINE_MAX_PLAYERS,
  answerGreenLine,
  createGreenLineState,
  dealNextGreenLine,
  formatTabletopCardLabel,
  getGreenLineAnswers,
  getGreenLineStage,
  getGreenLineZone,
  getNextGreenLinePlayer,
  passGreenLineTurn,
  setGreenLinePlayerCount,
  type GreenLineAnswer,
  type GreenLineState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { CardsIcon } from '../../components/Icons.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PRIMARY_BTN } from './boardStyles.js';
import { AUTOBUS_LABELS, PAPER, autobusTone, choiceClass } from './CardGuessBoards.js';
import { CardTableFrame } from './CardTableFrame.js';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';
import {
  isValidGreenLineState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { useTapGuard } from './useTapGuard.js';

export interface GreenLineViewProps {
  game: GameEntry;
  initialDifficulty: DifficultyLevel;
  initialState?: GreenLineState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

const QUESTIONS: readonly string[] = [
  'Rouge ou noir ?',
  'Plus ou moins que la carte 1 ?',
  'Entre ou hors des cartes 1 et 2 ?',
  'As à 4, 5 à 9 ou bûche ?',
  'Quel symbole ?',
];
const ZONES = [
  { zone: 'drink', title: 'Boire', hint: 'raté, tu bois', first: 0, count: 4 },
  { zone: 'center', title: 'Milieu', hint: 'le symbole', first: 8, count: 2 },
  { zone: 'give', title: 'Distribuer', hint: 'juste, tu distribues', first: 4, count: 4 },
] as const;
const ZONE_TITLES = { drink: 'Ligne boire', give: 'Ligne distribuer', center: 'Milieu' } as const;

function getChoice(answer: GreenLineAnswer): { label: string; tone: string } {
  switch (answer) {
    case 'low':
      return { label: 'As à 4', tone: PAPER };
    case 'middle':
      return { label: '5 à 9', tone: PAPER };
    case 'log':
      return { label: 'Bûche', tone: PAPER };
    case 'outside':
      return { label: 'Hors', tone: PAPER };
    default:
      return { label: AUTOBUS_LABELS[answer], tone: autobusTone(answer) };
  }
}

export function GreenLineView({
  game,
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: GreenLineViewProps) {
  const [state, setState] = useState<GreenLineState>(
    () =>
      initialState ??
      readTabletopGameState('ligne-verte', isValidGreenLineState) ??
      createGreenLineState(
        initialDifficulty,
        Math.min(GREEN_LINE_MAX_PLAYERS, getDefaultPlayerCount(2)),
      ),
  );
  const playerLabel = usePlayerLabel();
  const guard = useTapGuard(state.moveCount);

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState('ligne-verte', state);
  }, [state, initialState]);

  const board = state.boards[state.turn];
  const answers = getGreenLineAnswers(state);
  const next = getNextGreenLinePlayer(state);
  const current = board && state.step === 'answer' ? board.revealed : null;
  const isAllDone = next === null;

  return (
    <CardTableFrame
      game={game}
      difficulty={state.difficulty}
      onDifficultyChange={(difficulty) => setState((prev) => ({ ...prev, difficulty }))}
      isFinished={state.phase === 'finished'}
      title={isAllDone ? 'Tout le monde a fini' : `À ${playerLabel(state.turn)} de jouer`}
      turn={state.turn}
      verdict={state.verdict}
      isBadNews={state.verdict?.includes(' boit ') ?? false}
      scores={state.scores}
      playerRange={{
        min: state.moveCount > 0 ? state.scores.length : game.minPlayers,
        max: GREEN_LINE_MAX_PLAYERS,
      }}
      onPlayerCountChange={(count) => setState((prev) => setGreenLinePlayerCount(prev, count))}
      onRestart={() => {
        setState(createGreenLineState(state.difficulty, state.scores.length));
        onRestart?.();
      }}
      onFinish={() => {
        setState((prev) => ({ ...prev, phase: 'finished' }));
        onFinishSummary?.({
          difficulty: state.difficulty,
          status: 'terminee',
          outcome: `${state.scores.reduce((sum, score) => sum + score.drunk + score.given, 0)} gorgées`,
          playerCount: state.scores.length,
        });
      }}
      onRequestExit={onRequestExit}
    >
      {ZONES.map(({ zone, title, hint, first, count }) => (
        <div key={zone} className="flex flex-col gap-1.5">
          <p className="text-center font-mono text-[12px] font-bold text-ink-light">
            <span className="text-primary-amber">{title}</span> · {hint}
          </p>
          <div className="flex justify-center gap-2">
            {board?.cards.slice(first, first + count).map((card, offset) => {
              const index = first + offset;
              const isUp = index < board.revealed;
              return (
                <PlayingCardView
                  key={card.id}
                  card={card}
                  faceDown={!isUp}
                  highlighted={index === current}
                  size="xs"
                  ariaLabel={`${title} ${offset + 1} : ${isUp ? formatTabletopCardLabel(card) : 'carte cachée'}`}
                />
              );
            })}
          </div>
        </div>
      ))}

      {current !== null && current < GREEN_LINE_CARDS ? (
        <>
          <p className="text-center font-display text-[16px] font-black text-primary-amber">
            {ZONE_TITLES[getGreenLineZone(current)]} : {QUESTIONS[getGreenLineStage(current)]}
          </p>
          <div
            className={`grid gap-2 ${
              answers.length === 4 ? 'grid-cols-4' : answers.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {answers.map((answer) => {
              const { label, tone } = getChoice(answer);
              return (
                <button
                  key={answer}
                  type="button"
                  aria-label={label}
                  onClick={() => guard(() => setState((prev) => answerGreenLine(prev, answer)))}
                  className={choiceClass(tone)}
                >
                  {answer === 'hearts' ||
                  answer === 'diamonds' ||
                  answer === 'spades' ||
                  answer === 'clubs' ? (
                    <TabletopSuitGlyph suit={answer} size={26} />
                  ) : (
                    <span>{label}</span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() =>
            guard(() => setState((prev) => (isAllDone ? dealNextGreenLine(prev) : passGreenLineTurn(prev))))
          }
          className={PRIMARY_BTN}
        >
          <CardsIcon size={18} />
          <span>{next === null ? 'Nouvelles lignes' : `Au tour de ${playerLabel(next)}`}</span>
        </button>
      )}
    </CardTableFrame>
  );
}
