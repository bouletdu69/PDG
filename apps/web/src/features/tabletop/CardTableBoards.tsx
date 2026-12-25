import {
  HORSE_BACK_SIPS,
  HORSE_MAX_BET,
  HORSE_MAX_PLAYERS,
  HORSE_MIN_PLAYERS,
  HORSE_FINISH_STEP,
  STANDARD_SUITS,
  STANDARD_SUIT_LABELS,
  answerHorseBack,
  climbDesert,
  dealNewHorseCards,
  drawHorseCard,
  formatTabletopCardLabel,
  getDesertChoices,
  getHorseBackers,
  getHorseBets,
  getHorseResults,
  getPileEnds,
  getPileStreakGoal,
  needsNewHorseCards,
  passPileTurn,
  playDoubleFace,
  playThreePilesCall,
  redealBoard,
  resetHorsesRace,
  setHorseBet,
  setHorsePlayerCount,
  startHorseRace,
  type StandardSuit,
  type TabletopCard,
} from '@cdi/shared/games';
import { CardsIcon, MinusIcon, PlusIcon, RefreshIcon } from '../../components/Icons.js';
import { getPlayerLabel, usePlayerLabel, usePlayerNames } from '../players/playerNames.js';
import { PlayerCountStepper } from '../local-games/PlayerCountStepper.js';
import { PRIMARY_BTN, SECONDARY_BTN, type BoardProps } from './boardStyles.js';
import { autobusTone, choiceClass } from './CardGuessBoards.js';
import { useNextPlayerLabel } from './CardPlayers.js';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';
import { useTapGuard } from './useTapGuard.js';

const STEP_BTN =
  'cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-surface-slate-hi text-ink-light disabled:cursor-not-allowed disabled:opacity-40';

function suitInk(suit: string): string {
  return suit === 'hearts' || suit === 'diamonds' ? 'text-[#A31927]' : 'text-ink-paper';
}

/* -------------------------- Traversée du désert -------------------------- */

export function DesertBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  const nextPlayer = useNextPlayerLabel(state);
  const choices = getDesertChoices(state);
  return (
    <div className="flex flex-col gap-2">
      {[4, 3, 2, 1].map((floor) => (
        <div key={floor} className="flex items-center justify-center gap-1.5">
          {state.slots
            .filter((slot) => slot.row === floor)
            .map((slot) => {
              const canPlay = choices.includes(slot.id);
              return (
                <PlayingCardView
                  key={slot.id}
                  card={slot.card}
                  faceDown={!slot.faceUp}
                  alert={slot.faceUp && slot.card.isHead}
                  highlighted={canPlay}
                  size="xs"
                  ariaLabel={
                    slot.faceUp
                      ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                      : canPlay
                        ? `Retourner une carte, étage ${floor}`
                        : `Carte cachée, étage ${floor}`
                  }
                  {...(canPlay
                    ? { onClick: () => guard(() => update((prev) => climbDesert(prev, slot.id))) }
                    : {})}
                />
              );
            })}
        </div>
      ))}
      {choices.length === 0 ? (
        <button
          type="button"
          onClick={() => guard(() => update((prev) => redealBoard(prev)))}
          className={`${PRIMARY_BTN} mt-1`}
        >
          <RefreshIcon size={18} />
          <span>Au tour de {nextPlayer}</span>
        </button>
      ) : null}
    </div>
  );
}

/* ---------------------- Plus ou moins --------------------- */

/** Même place qu'une carte `xs`, pour que les boutons ne bougent pas. */
function EmptySpot() {
  return (
    <div
      aria-hidden="true"
      className="h-[82px] w-[60px] shrink-0 rounded-[11px] border-[2.5px] border-dashed border-ink-light/30"
    />
  );
}

export function ThreePilesBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  const nextPlayer = useNextPlayerLabel(state);
  const goal = getPileStreakGoal(state.difficulty);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-1">
        {state.piles.map((pile, index) => {
          const { center, top, bottom } = getPileEnds(pile);
          const renderCalls = (side: 'top' | 'bottom') => (
            <div className="grid w-full grid-cols-2 gap-1">
              {(['higher', 'lower'] as const).map((call) => (
                <button
                  key={call}
                  type="button"
                  aria-label={`${call === 'higher' ? 'Plus' : 'Moins'} en ${side === 'top' ? 'haut' : 'bas'} sur la pile ${index + 1}`}
                  disabled={!center}
                  onClick={() =>
                    guard(() => update((prev) => playThreePilesCall(prev, index, side, call)))
                  }
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[10px] bg-surface-paper font-display text-[24px] leading-none font-black text-ink-paper disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {call === 'higher' ? '+' : '−'}
                </button>
              ))}
            </div>
          );
          return (
            <div
              key={`pile-${index}`}
              className="flex flex-col items-center gap-1.5 rounded-[12px] bg-surface-night/45 p-1"
            >
              {renderCalls('top')}
              {top ? <PlayingCardView card={top} size="xs" /> : <EmptySpot />}
              <PlayingCardView card={center} size="xs" highlighted />
              {bottom ? <PlayingCardView card={bottom} size="xs" /> : <EmptySpot />}
              {renderCalls('bottom')}
              <span className="font-mono text-[12px] font-bold text-ink-light tabular-nums">
                {pile.length} carte{pile.length > 1 ? 's' : ''}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-center font-mono text-[12px] font-bold text-primary-amber tabular-nums">
        Série : {state.streak}/{goal}
      </p>
      <button
        type="button"
        disabled={state.streak < goal}
        onClick={() => guard(() => update(passPileTurn))}
        className={SECONDARY_BTN}
      >
        Passer à {nextPlayer}
      </button>
    </div>
  );
}

/* ------------------------------ Double face ------------------------------ */

export function DoubleFaceBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center">
        <PlayingCardView card={state.piles[0]?.[state.piles[0].length - 1] ?? null} size="lg" />
      </div>
      {state.difficulty === 'india' ? (
        <p className="text-center font-display text-[15px] font-black text-ink-light tabular-nums">
          Banque : {state.streak * 2} gorgées
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {(['red', 'black'] as const).map((call) => (
          <button
            key={call}
            type="button"
            onClick={() => guard(() => update((prev) => playDoubleFace(prev, call)))}
            className={choiceClass(autobusTone(call))}
          >
            {call === 'red' ? 'Rouge' : 'Noir'}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------- Jeu des chevaux ---------------------------- */

function MiniCard({ card, label }: { card: TabletopCard | null; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={`flex h-10 w-11 items-center justify-center gap-0.5 rounded-[8px] border-2 border-ink-outline font-display text-[14px] font-black ${
        card ? `bg-surface-paper ${suitInk(card.suit)}` : 'bg-surface-slate-hi text-primary-amber'
      }`}
    >
      {card ? (
        <>
          {card.rank}
          <TabletopSuitGlyph suit={card.suit} size={12} />
        </>
      ) : (
        '?'
      )}
    </span>
  );
}

function HorseBetsPanel({ state, update }: BoardProps) {
  const playerLabel = usePlayerLabel();
  const { bets } = getHorseBets(state);
  const ready = bets.every((bet) => bet.suit);
  return (
    <div className="flex flex-col gap-2.5">
      <PlayerCountStepper
        value={bets.length}
        min={HORSE_MIN_PLAYERS}
        max={HORSE_MAX_PLAYERS}
        onChange={(count) => update((prev) => setHorsePlayerCount(prev, count))}
      />
      {bets.map((bet, index) => {
        const player = playerLabel(index);
        const setSips = (sips: number) =>
          update((prev) => setHorseBet(prev, index, { ...bet, sips }));
        return (
          <div
            key={index}
            role="group"
            aria-label={`Mise : ${player}`}
            className="flex flex-col gap-2 rounded-[12px] bg-surface-night/60 p-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[15px] font-black text-ink-light">{player}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Baisser la mise"
                  disabled={bet.sips <= 1}
                  onClick={() => setSips(bet.sips - 1)}
                  className={STEP_BTN}
                >
                  <MinusIcon size={16} />
                </button>
                <span className="min-w-[3ch] text-center font-mono text-[16px] font-bold text-primary-amber tabular-nums">
                  {bet.sips}
                </span>
                <button
                  type="button"
                  aria-label="Monter la mise"
                  disabled={bet.sips >= HORSE_MAX_BET}
                  onClick={() => setSips(bet.sips + 1)}
                  className={STEP_BTN}
                >
                  <PlusIcon size={16} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {STANDARD_SUITS.map((suit) => (
                <button
                  key={suit}
                  type="button"
                  aria-pressed={bet.suit === suit}
                  aria-label={`Valet de ${STANDARD_SUIT_LABELS[suit]}`}
                  onClick={() => update((prev) => setHorseBet(prev, index, { ...bet, suit }))}
                  className={`cel-press grid min-h-[44px] cursor-pointer place-items-center rounded-[10px] border-[3px] bg-surface-paper ${suitInk(suit)} ${
                    bet.suit === suit ? 'border-primary-amber' : 'border-ink-outline opacity-60'
                  }`}
                >
                  <TabletopSuitGlyph suit={suit} size={20} />
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <button
        type="button"
        disabled={!ready}
        onClick={() => update(startHorseRace)}
        className={PRIMARY_BTN}
      >
        Lancer la course
      </button>
    </div>
  );
}

export function HorsesBoard({ state, update }: BoardProps) {
  const names = usePlayerNames();
  const guard = useTapGuard(state.actionCount);
  const horses = state.horses;
  if (!horses) return null;
  const { bets, locked } = getHorseBets(state);
  if (!locked) return <HorseBetsPanel state={state} update={update} />;

  const results = getHorseResults(state);
  const adjacent = horses.adjacent ?? [];
  const hasAdjacent = adjacent.length > 0;
  const backChoice = horses.pendingBacks?.[0];
  const choosers = backChoice
    ? getHorseBackers(state, backChoice.suit).map((player) => getPlayerLabel(names, player))
    : [];
  const needsCards = needsNewHorseCards(state);
  const labelSpan = hasAdjacent ? 'col-span-2' : '';
  const backers = (suit: StandardSuit) =>
    bets.flatMap((bet, index) => (bet.suit === suit ? [`${names[index] ?? `J${index + 1}`}:${bet.sips}`] : []));

  return (
    <div className="flex flex-col gap-3">
      <div className={`grid gap-1.5 ${hasAdjacent ? 'grid-cols-6' : 'grid-cols-5'}`}>
        {Array.from({ length: HORSE_FINISH_STEP + 1 }, (_, i) => HORSE_FINISH_STEP - i).map(
          (step) => {
            const milestone = horses.milestones.find((entry) => entry.step === step);
            const between = adjacent.find((entry) => entry.step === step - 1);
            return (
              <div key={step} className="contents">
                {hasAdjacent && milestone ? (
                  // Entre deux paliers : décalée d'une demi-ligne vers le bas.
                  <div className="flex translate-y-[25px] items-center justify-center">
                    {between ? (
                      <MiniCard
                        card={between.revealed ? between.card : null}
                        label={`Carte adjacente ${between.step} : ${
                          between.revealed ? formatTabletopCardLabel(between.card) : 'cachée'
                        }`}
                      />
                    ) : null}
                  </div>
                ) : null}
                <div className={`flex items-center justify-center ${milestone ? '' : labelSpan}`}>
                  {milestone ? (
                    <MiniCard
                      card={milestone.revealed ? milestone.card : null}
                      label={
                        milestone.revealed
                          ? `Palier ${step} : ${formatTabletopCardLabel(milestone.card)}`
                          : `Palier ${step} : carte cachée`
                      }
                    />
                  ) : (
                    <span
                      className={`font-mono text-[12px] font-bold ${
                        step === 0 ? 'text-ink-light' : 'text-primary-amber'
                      }`}
                    >
                      {step === 0 ? 'Départ' : 'Arrivée'}
                    </span>
                  )}
                </div>
                {STANDARD_SUITS.map((suit) => (
                  <div
                    key={suit}
                    className={`flex h-11 items-center justify-center rounded-[8px] ${
                      step === HORSE_FINISH_STEP
                        ? 'border-2 border-dashed border-primary-amber bg-surface-night/70'
                        : 'bg-surface-night/45'
                    }`}
                  >
                    {horses.positions[suit] === step ? (
                      <span
                        role="img"
                        aria-label={`Valet de ${STANDARD_SUIT_LABELS[suit]}, ${step === 0 ? 'départ' : step === HORSE_FINISH_STEP ? 'arrivée' : `palier ${step}`}`}
                        className={`flex h-10 w-11 items-center justify-center gap-0.5 rounded-[8px] border-[3px] bg-surface-paper font-display text-[16px] font-black ${suitInk(suit)} ${
                          horses.winnerSuit === suit ? 'border-primary-amber' : 'border-ink-outline'
                        }`}
                      >
                        V
                        <TabletopSuitGlyph suit={suit} size={14} />
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            );
          },
        )}
        <span
          className={`self-center text-center font-mono text-[12px] font-bold text-ink-light ${labelSpan}`}
        >
          Mises
        </span>
        {STANDARD_SUITS.map((suit) => (
          <span
            key={suit}
            className="min-w-0 text-center font-mono text-[12px] font-bold text-primary-amber tabular-nums"
          >
            {backers(suit).map((entry, index) => (
              <span key={index} className="block truncate">
                {entry}
              </span>
            ))}
          </span>
        ))}
      </div>

      {results.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-1 rounded-[12px] bg-surface-night/60 p-3">
          {results.map((result) => (
            <li
              key={result.player}
              className={`text-[15px] font-bold ${result.won ? 'text-primary-amber' : 'text-ink-light'}`}
            >
              {getPlayerLabel(names, result.player - 1)} {result.won ? 'distribue' : 'boit'} {result.sips} gorgée
              {result.sips > 1 ? 's' : ''}
            </li>
          ))}
        </ul>
      ) : null}

      {backChoice ? (
        <div
          role="group"
          aria-label="Faire reculer un valet"
          className="flex flex-col gap-2 rounded-[12px] bg-surface-night/60 p-3"
        >
          <p className="text-center text-[15px] font-bold text-ink-light">
            {choosers.join(', ')} :{' '}
            {choosers.length > 1
              ? `buvez ${HORSE_BACK_SIPS} gorgées chacun pour faire reculer un valet ?`
              : `bois ${HORSE_BACK_SIPS} gorgées pour faire reculer un valet ?`}
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {STANDARD_SUITS.filter((suit) => suit !== backChoice.suit).map((suit) => (
              <button
                key={suit}
                type="button"
                aria-label={`Reculer Valet de ${STANDARD_SUIT_LABELS[suit]}`}
                disabled={horses.positions[suit] <= 0}
                onClick={() => guard(() => update((prev) => answerHorseBack(prev, suit)))}
                className={`cel-press flex min-h-[48px] cursor-pointer items-center justify-center gap-1 rounded-[10px] border-[3px] border-ink-outline bg-surface-paper font-display text-[16px] font-black disabled:cursor-not-allowed disabled:opacity-40 ${suitInk(suit)}`}
              >
                V
                <TabletopSuitGlyph suit={suit} size={18} />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => guard(() => update((prev) => answerHorseBack(prev, null)))}
            className={SECONDARY_BTN}
          >
            Non, personne
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            guard(() =>
              update((prev) =>
                prev.horses?.winnerSuit
                  ? resetHorsesRace(prev)
                  : needsNewHorseCards(prev)
                    ? dealNewHorseCards(prev)
                    : drawHorseCard(prev),
              ),
            )
          }
          className={PRIMARY_BTN}
        >
          {horses.winnerSuit ? <RefreshIcon size={18} /> : <CardsIcon size={18} />}
          <span>
            {horses.winnerSuit
              ? 'Nouvelle course'
              : needsCards
                ? 'Nouveau tirage'
                : 'Retourner une carte'}
          </span>
        </button>
      )}
    </div>
  );
}
