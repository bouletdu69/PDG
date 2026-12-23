import { useEffect, useState } from 'react';
import type { GameEntry } from '@cdi/shared/catalog';
import {
  RATO_MAX_PLAYERS,
  canPlayRatoCards,
  canSetRatoPlayerCount,
  createRatoState,
  formatTabletopCardLabel,
  getRatoChooser,
  getRatoPot,
  nextRatoRound,
  pickRatoTieWinner,
  playRatoCards,
  setRatoPlayerCount,
  sumRatoCards,
  type LocalGameFinishSummary,
  type RatoState,
} from '@cdi/shared/games';
import { CardsIcon, CheckIcon, EyeIcon } from '../../components/Icons.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PRIMARY_BTN, SECONDARY_BTN } from './boardStyles.js';
import { CardTableFrame } from './CardTableFrame.js';
import { PlayingCardView } from './PlayingCardView.js';
import {
  isValidRatoState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { useTapGuard } from './useTapGuard.js';

export interface RatoViewProps {
  game: GameEntry;
  initialState?: RatoState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

interface HandPickerProps {
  state: RatoState;
  chooser: number;
  onPlay: (cardIds: readonly string[]) => void;
}

/** Main ouverte par son propriétaire : elle se referme dès qu'il a joué. */
function HandPicker({ state, chooser, onPlay }: HandPickerProps) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const hand = state.hands[chooser] ?? [];
  const total = sumRatoCards(hand.filter((card) => picked.includes(card.id)));
  const pot = getRatoPot(state);
  const isTooHigh = !canPlayRatoCards(state, picked);
  return (
    <>
      <div className="flex justify-center gap-2.5">
        {hand.map((card) => {
          const isPicked = picked.includes(card.id);
          return (
            <PlayingCardView
              key={card.id}
              card={card}
              size="md"
              highlighted={isPicked}
              ariaLabel={`${formatTabletopCardLabel(card)}${isPicked ? ', choisie' : ''}`}
              onClick={() =>
                setPicked((prev) =>
                  isPicked ? prev.filter((id) => id !== card.id) : [...prev, card.id],
                )
              }
            />
          );
        })}
      </div>
      <p className="text-center font-mono text-[12px] font-bold text-ink-light">
        V = 11 · C = 12 · D = 13 · R = 14
      </p>
      <p
        aria-live="polite"
        className={`text-center text-[15px] font-extrabold ${isTooHigh ? 'text-ink-light' : 'text-primary-amber'}`}
      >
        {picked.length === 0
          ? 'Touche les cartes que tu poses.'
          : isTooHigh
            ? `${total} : trop haut, il faut ${pot} au maximum.`
            : `${total} sur ${pot}`}
      </p>
      <button
        type="button"
        disabled={picked.length === 0 || isTooHigh}
        onClick={() => onPlay(picked)}
        className={PRIMARY_BTN}
      >
        <CheckIcon size={18} />
        <span>Poser</span>
      </button>
      <button type="button" onClick={() => onPlay([])} className={SECONDARY_BTN}>
        Je ne joue pas
      </button>
    </>
  );
}

function RevealedPlays({ state }: { state: RatoState }) {
  const playerLabel = usePlayerLabel();
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {state.plays.map((cards, player) => (
        <li
          key={player}
          className={`flex items-center justify-between gap-2 rounded-[12px] px-2.5 py-2 ${
            player === state.winner ? 'bg-diff-souka' : 'bg-surface-night/60'
          }`}
        >
          <span className="min-w-0 truncate font-display text-[15px] font-extrabold text-ink-light">
            {playerLabel(player)}
          </span>
          {cards.length > 0 ? (
            <span className="flex shrink-0 items-center gap-1.5">
              {cards.map((card) => (
                <span
                  key={card.id}
                  role="img"
                  aria-label={formatTabletopCardLabel(card)}
                  className={`grid h-9 min-w-9 place-items-center rounded-[8px] border-2 border-ink-outline bg-surface-paper px-1 font-display text-[15px] font-black ${
                    card.isRed ? 'text-[#A31927]' : 'text-ink-paper'
                  }`}
                >
                  {card.rank}
                </span>
              ))}
              <span className="min-w-7 text-right font-mono text-[15px] font-bold text-primary-amber tabular-nums">
                {sumRatoCards(cards)}
              </span>
            </span>
          ) : (
            <span className="text-[14px] font-bold text-ink-light">ne joue pas</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function RatoView({
  game,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: RatoViewProps) {
  const [state, setState] = useState<RatoState>(
    () =>
      initialState ??
      readTabletopGameState('le-rato', isValidRatoState) ??
      createRatoState(Math.min(RATO_MAX_PLAYERS, getDefaultPlayerCount(3))),
  );
  // Jamais enregistré : après un rechargement, la main est de nouveau cachée.
  const [openMove, setOpenMove] = useState<number | null>(null);
  const playerLabel = usePlayerLabel();
  const isOpen = openMove === state.moveCount;
  const guard = useTapGuard(state.moveCount * 2 + (isOpen ? 1 : 0));

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState('le-rato', state);
  }, [state, initialState]);

  const chooser = getRatoChooser(state);
  const pot = getRatoPot(state);
  const count = state.scores.length;

  return (
    <CardTableFrame
      game={game}
      difficulty="unique"
      onDifficultyChange={() => {}}
      isFinished={state.phase === 'finished'}
      title={
        chooser !== null
          ? isOpen
            ? `${playerLabel(chooser)}, choisis en secret`
            : `Passe le téléphone à ${playerLabel(chooser)}`
          : state.step === 'tie'
            ? 'Égalité !'
            : 'Résultat'
      }
      turn={chooser ?? state.winner}
      verdict={state.verdict}
      scores={state.scores}
      playerRange={
        !isOpen && canSetRatoPlayerCount(state, count)
          ? { min: state.moveCount === 0 ? game.minPlayers : count, max: RATO_MAX_PLAYERS }
          : null
      }
      onPlayerCountChange={(next) => setState((prev) => setRatoPlayerCount(prev, next))}
      onRestart={() => {
        setOpenMove(null);
        setState(createRatoState(count));
        onRestart?.();
      }}
      onFinish={() => {
        setState((prev) => ({ ...prev, phase: 'finished' }));
        onFinishSummary?.({
          difficulty: 'unique',
          status: 'terminee',
          outcome: `${state.scores.reduce((sum, score) => sum + score.given, 0)} gorgées données`,
          playerCount: count,
        });
      }}
      onRequestExit={onRequestExit}
    >
      <div className="flex items-center justify-center gap-3">
        <div className="flex flex-wrap justify-center gap-1.5">
          {state.trumps.map((card) => (
            <PlayingCardView key={card.id} card={card} size="xs" />
          ))}
        </div>
        <p className="font-display text-[20px] font-black text-primary-amber">
          {pot} gorgée{pot > 1 ? 's' : ''} en jeu
        </p>
      </div>

      {chooser === null ? (
        <RevealedPlays state={state} />
      ) : isOpen ? (
        <HandPicker
          key={state.moveCount}
          state={state}
          chooser={chooser}
          onPlay={(cardIds) => guard(() => setState((prev) => playRatoCards(prev, cardIds)))}
        />
      ) : (
        <button
          type="button"
          onClick={() => guard(() => setOpenMove(state.moveCount))}
          className={PRIMARY_BTN}
        >
          <EyeIcon size={18} />
          <span>Je suis {playerLabel(chooser)}, voir mes cartes</span>
        </button>
      )}

      {state.step === 'tie' ? (
        <div className="flex flex-col gap-2">
          <p className="text-center font-display text-[15px] font-black text-primary-amber">
            Qui a gagné le chifoudoigt ?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {state.tied.map((player) => (
              <button
                key={player}
                type="button"
                onClick={() => guard(() => setState((prev) => pickRatoTieWinner(prev, player)))}
                className={SECONDARY_BTN}
              >
                {playerLabel(player)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {state.step === 'reveal' ? (
        <button
          type="button"
          onClick={() => guard(() => setState((prev) => nextRatoRound(prev)))}
          className={PRIMARY_BTN}
        >
          <CardsIcon size={18} />
          <span>Manche suivante</span>
        </button>
      ) : null}
    </CardTableFrame>
  );
}
