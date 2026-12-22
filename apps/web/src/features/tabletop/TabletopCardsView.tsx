import { useEffect, useState } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  STANDARD52_RANK_ORDER,
  STANDARD_SUITS,
  STANDARD_SUIT_LABELS,
  clearPile,
  clearSecretHandToDiscard,
  createCardTabletopState,
  dealDuelPair,
  discardFromSecretHand,
  discardSlotCard,
  drawHorseCard,
  drawSecretDealerCard,
  drawTarotTrump,
  drawToFreeTable,
  drawToPile,
  drawToSecretHand,
  finishCardTabletop,
  flipBoardSlot,
  formatTabletopCardLabel,
  getRemainingRankCounts,
  getTabletopPreset,
  getTarotPotTotal,
  redealBoard,
  resetHorsesRace,
  resetTarotPot,
  reshuffleFullDeck,
  revealDuelPair,
  revealHorseMilestone,
  revealSecretDealerCard,
  setCardTabletopDifficulty,
  stepBackHorse,
  type CardTabletopState,
  type LocalGameFinishSummary,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import {
  CardsIcon,
  EyeIcon,
  MinusIcon,
  RefreshIcon,
  TrashIcon,
  TrophyIcon,
} from '../../components/Icons.js';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';
import {
  isValidCardTabletopState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { TabletopRulesDrawer } from './TabletopRulesDrawer.js';

export interface TabletopCardsViewProps {
  game: GameEntry;
  slug: TabletopGameSlug;
  initialDifficulty: DifficultyLevel;
  initialState?: CardTabletopState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

export function TabletopCardsView({
  game,
  slug,
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: TabletopCardsViewProps) {
  const [state, setState] = useState<CardTabletopState>(() => {
    if (initialState) return initialState;
    const restored = readTabletopGameState<CardTabletopState>(
      slug,
      (val): val is CardTabletopState => isValidCardTabletopState(slug, val),
    );
    return restored ?? createCardTabletopState(slug, initialDifficulty);
  });

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState(slug, state);
  }, [slug, state, initialState]);

  const preset = getTabletopPreset(slug, state.difficulty);
  if (preset.kind !== 'cards') {
    return null;
  }

  const handleRestart = () => {
    setState(reshuffleFullDeck(createCardTabletopState(slug, state.difficulty)));
    onRestart?.();
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishCardTabletop(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.actionCount} action${state.actionCount > 1 ? 's' : ''}`,
      playerCount: game.minPlayers,
    });
  };

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[18px] bg-surface-slate p-5 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full border-[3px] border-ink-outline bg-primary-amber text-ink-on-amber">
            <TrophyIcon size={28} />
          </span>
          <h2 className="font-display text-[22px] font-black text-ink-light uppercase">
            Partie terminée
          </h2>
          <p className="text-[15px] font-semibold text-ink-muted tabular-nums">
            {state.actionCount} action{state.actionCount > 1 ? 's' : ''} jouée
            {state.actionCount > 1 ? 's' : ''}.
          </p>
          <div className="mt-1 flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={handleRestart}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Rejouer</span>
            </button>
            <button
              type="button"
              onClick={onRequestExit}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold text-ink-light uppercase"
            >
              Retour à la fiche
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderSecretHandPanel = () => {
    if (!preset.allowSecretHand) return null;
    const dealSize = preset.defaultHandSize ?? 3;
    return (
      <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-[13px] font-black text-primary-amber uppercase tabular-nums">
            Main secrète ({state.secretHand.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setState((prev) => drawToSecretHand(prev, 1))}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] bg-surface-slate-hi px-2.5 font-display text-[12px] font-extrabold text-ink-light uppercase"
            >
              +1 carte
            </button>
            <button
              type="button"
              onClick={() => setState((prev) => drawToSecretHand(prev, dealSize))}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center rounded-[10px] bg-primary-amber px-2.5 font-display text-[12px] font-black text-ink-on-amber uppercase"
            >
              +{dealSize}
            </button>
          </div>
        </div>

        {state.secretHand.length > 0 ? (
          <>
            <HoldToReveal
              hiddenLabel="Maintenir pour voir la main"
              revealedLabel="Relâche pour cacher"
            >
              {(revealed) => (
                <div className="flex flex-wrap justify-center gap-2 py-1">
                  {state.secretHand.map((card) => (
                    <div key={card.id} className="flex flex-col items-center gap-1">
                      <PlayingCardView
                        card={card}
                        faceDown={!revealed}
                        size="sm"
                      />
                      {revealed ? (
                        <button
                          type="button"
                          aria-label={`Défausser ${formatTabletopCardLabel(card)}`}
                          onClick={() => setState((prev) => discardFromSecretHand(prev, card.id))}
                          className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] bg-surface-night px-2 font-mono text-[11px] font-bold text-ink-muted uppercase"
                        >
                          Jeter
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </HoldToReveal>
            <button
              type="button"
              onClick={() => setState((prev) => clearSecretHandToDiscard(prev))}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-surface-night px-3 font-display text-[12px] font-extrabold text-ink-muted uppercase"
            >
              <TrashIcon size={15} />
              <span>Défausser toute la main</span>
            </button>
          </>
        ) : (
          <p className="text-center text-[13px] font-medium text-ink-muted">
            Appuie sur +{dealSize} pour distribuer une main privée à regarder en maintenant appuyé.
          </p>
        )}
      </div>
    );
  };

  const renderBoard = () => {
    switch (state.layout) {
      case 'flower': {
        const ring = state.slots.filter((s) => s.group !== 'centre');
        const center = state.slots.find((s) => s.group === 'centre');
        return (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              {ring.map((slot) => (
                <div key={slot.id} className="flex flex-col items-center gap-1">
                  <PlayingCardView
                    card={slot.card}
                    faceDown={!slot.faceUp}
                    size="sm"
                    ariaLabel={
                      slot.faceUp
                        ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                        : `Retourner ${slot.label}`
                    }
                    onClick={() => setState((prev) => flipBoardSlot(prev, slot.id))}
                  />
                  <span className="text-center font-mono text-[11px] font-bold leading-tight text-ink-light/90">
                    {slot.label}
                  </span>
                </div>
              ))}
            </div>
            {center ? (
              <div className="flex flex-col items-center gap-1.5 rounded-[14px] border-2 border-primary-amber/60 bg-surface-night/45 p-3">
                <PlayingCardView
                  card={center.card}
                  faceDown={!center.faceUp}
                  highlighted={center.faceUp}
                  size="md"
                  ariaLabel={
                    center.faceUp
                      ? `${center.label} : ${formatTabletopCardLabel(center.card)}`
                      : `Retourner ${center.label}`
                  }
                  onClick={() => setState((prev) => flipBoardSlot(prev, center.id))}
                />
                <span className="font-mono text-[12px] font-bold text-primary-amber">
                  {center.label}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setState((prev) => redealBoard(prev))}
              className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Nouvelle fleur</span>
            </button>
          </div>
        );
      }

      case 'autobus': {
        const revealedSum = state.slots
          .filter((s) => s.faceUp)
          .reduce((sum, s) => sum + s.card.numericValue, 0);
        return (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {state.slots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex flex-col items-center gap-1.5 rounded-[12px] bg-surface-night/35 p-2"
                >
                  <PlayingCardView
                    card={slot.card}
                    faceDown={!slot.faceUp}
                    size="md"
                    ariaLabel={
                      slot.faceUp
                        ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                        : `Retourner ${slot.label}`
                    }
                    onClick={() => setState((prev) => flipBoardSlot(prev, slot.id))}
                  />
                  <span className="text-center font-mono text-[11px] font-bold leading-tight text-ink-light">
                    {slot.label}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-center font-mono text-[12px] font-bold text-primary-amber tabular-nums">
              Somme retournée : {revealedSum}
            </p>
            <button
              type="button"
              onClick={() => setState((prev) => redealBoard(prev))}
              className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Recommencer au palier 1</span>
            </button>
          </div>
        );
      }

      case 'ligne_verte': {
        const giveRow = state.slots.filter((s) => s.group === 'distribuer');
        const midRow = state.slots.filter((s) => s.group === 'centre');
        const drinkRow = state.slots.filter((s) => s.group === 'boire');
        const renderGroup = (title: string, items: typeof state.slots, toneClass: string) => (
          <div className="flex flex-col gap-1.5">
            <span className={`font-mono text-[12px] font-bold uppercase ${toneClass}`}>
              {title}
            </span>
            <div className="flex flex-wrap justify-center gap-2">
              {items.map((slot) => (
                <PlayingCardView
                  key={slot.id}
                  card={slot.card}
                  faceDown={!slot.faceUp}
                  size="xs"
                  ariaLabel={
                    slot.faceUp
                      ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                      : `Retourner ${slot.label}`
                  }
                  onClick={() => setState((prev) => flipBoardSlot(prev, slot.id))}
                />
              ))}
            </div>
          </div>
        );
        return (
          <div className="flex flex-col gap-3">
            {renderGroup('Distribuer (4)', giveRow, 'text-primary-amber')}
            {renderGroup('Centre · Symbole (2)', midRow, 'text-ink-light')}
            {renderGroup('Boire (4)', drinkRow, 'text-ink-light')}
            <button
              type="button"
              onClick={() => setState((prev) => redealBoard(prev))}
              className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Nouvelle donne</span>
            </button>
          </div>
        );
      }

      case 'pyramid': {
        const floors = [4, 3, 2, 1];
        return (
          <div className="flex flex-col gap-2.5">
            {floors.map((floor) => {
              const rowSlots = state.slots.filter((s) => s.row === floor);
              return (
                <div key={`floor-${floor}`} className="flex flex-col items-center gap-1">
                  <span className="font-mono text-[11px] font-bold text-ink-light/85 uppercase">
                    Étage {floor}
                  </span>
                  <div className="flex items-center justify-center gap-1.5">
                    {rowSlots.map((slot) => (
                      <PlayingCardView
                        key={slot.id}
                        card={slot.card}
                        faceDown={!slot.faceUp}
                        alert={Boolean(preset.flagHeads && slot.faceUp && slot.card.isHead)}
                        size="xs"
                        ariaLabel={
                          slot.faceUp
                            ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                            : `Retourner ${slot.label}`
                        }
                        onClick={() => setState((prev) => flipBoardSlot(prev, slot.id))}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setState((prev) => redealBoard(prev))}
              className="cel-outline-md cel-press mt-1 inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={18} />
              <span>Nouvelle pyramide</span>
            </button>
          </div>
        );
      }

      case 'horses': {
        const horses = state.horses;
        if (!horses) return null;
        return (
          <div className="flex flex-col gap-3">
            {/* 4 Valet tracks */}
            <div className="flex flex-col gap-2">
              {STANDARD_SUITS.map((suit) => {
                const pos = horses.positions[suit];
                const isWinner = horses.winnerSuit === suit;
                const isRed = suit === 'hearts' || suit === 'diamonds';
                return (
                  <div
                    key={suit}
                    className={`flex items-center gap-2 rounded-[12px] border-2 p-2 ${
                      isWinner
                        ? 'border-primary-amber bg-primary-amber/20'
                        : 'border-ink-outline bg-surface-night/70'
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink-outline bg-surface-paper ${
                        isRed ? 'text-[#A31927]' : 'text-ink-paper'
                      }`}
                      aria-label={`Valet de ${STANDARD_SUIT_LABELS[suit]}`}
                    >
                      <TabletopSuitGlyph suit={suit} size={16} />
                    </span>
                    <div className="grid flex-1 grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <div
                          key={step}
                          className={`h-5 rounded-[5px] border border-ink-outline ${
                            pos >= step ? 'bg-primary-amber' : 'bg-surface-slate'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="w-[2.4ch] text-right font-mono text-[12px] font-bold text-ink-light tabular-nums">
                      {pos}/5
                    </span>
                    {state.difficulty === 'nico' ? (
                      <button
                        type="button"
                        aria-label={`Reculer Valet de ${STANDARD_SUIT_LABELS[suit]}`}
                        disabled={pos <= 0}
                        onClick={() => setState((prev) => stepBackHorse(prev, suit))}
                        className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[8px] bg-surface-slate-hi text-ink-light disabled:opacity-40"
                      >
                        <MinusIcon size={14} />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* 5 milestone cards */}
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[12px] font-bold text-ink-light uppercase">
                Paliers cachés (1 à 5)
              </span>
              <div className="flex flex-wrap justify-center gap-1.5">
                {horses.milestones.map((m) => (
                  <div key={m.step} className="flex flex-col items-center gap-0.5">
                    <PlayingCardView
                      card={m.card}
                      faceDown={!m.revealed}
                      size="xs"
                      ariaLabel={
                        m.revealed
                          ? `Palier ${m.step} : ${formatTabletopCardLabel(m.card)}`
                          : `Révéler le palier ${m.step}`
                      }
                      onClick={() => setState((prev) => revealHorseMilestone(prev, m.step))}
                    />
                    <span className="font-mono text-[11px] font-bold text-ink-light/85 tabular-nums">
                      P{m.step}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {horses.lastDrawnCard ? (
              <div className="flex items-center justify-center gap-3 rounded-[12px] bg-surface-night/55 p-2">
                <PlayingCardView card={horses.lastDrawnCard} size="sm" />
                <p className="font-display text-[14px] font-black text-primary-amber">
                  {formatTabletopCardLabel(horses.lastDrawnCard)}
                </p>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() =>
                setState((prev) =>
                  horses.winnerSuit ? resetHorsesRace(prev) : drawHorseCard(prev),
                )
              }
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              {horses.winnerSuit ? <RefreshIcon size={18} /> : <CardsIcon size={18} />}
              <span>{horses.winnerSuit ? 'Nouvelle course' : 'Tirer une carte'}</span>
            </button>
          </div>
        );
      }

      case 'duel': {
        const duel = state.duel;
        if (!duel) return null;
        const aVal = duel.cardA?.numericValue ?? 0;
        const bVal = duel.cardB?.numericValue ?? 0;
        const isTie = duel.revealed && aVal === bVal;
        return (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-around gap-3 py-2">
              <div className="flex flex-col items-center gap-1.5">
                <span className="font-mono text-[12px] font-bold text-ink-light uppercase">
                  Joueur 1
                </span>
                <PlayingCardView
                  card={duel.cardA}
                  faceDown={!duel.revealed}
                  highlighted={duel.revealed && aVal > bVal}
                  alert={isTie}
                  size="lg"
                />
              </div>
              <span className="font-display text-[20px] font-black text-primary-amber">VS</span>
              <div className="flex flex-col items-center gap-1.5">
                <span className="font-mono text-[12px] font-bold text-ink-light uppercase">
                  Joueur 2
                </span>
                <PlayingCardView
                  card={duel.cardB}
                  faceDown={!duel.revealed}
                  highlighted={duel.revealed && bVal > aVal}
                  alert={isTie}
                  size="lg"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setState((prev) =>
                  duel.revealed ? dealDuelPair(prev) : revealDuelPair(prev),
                )
              }
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              {duel.revealed ? <CardsIcon size={18} /> : <EyeIcon size={18} />}
              <span>{duel.revealed ? 'Nouveau duel' : 'Retourner les 2 cartes'}</span>
            </button>
          </div>
        );
      }

      case 'pile': {
        const pile = state.piles[0] ?? [];
        const topCard = pile[pile.length - 1] ?? null;
        const prevCard = pile.length >= 2 ? pile[pile.length - 2] ?? null : null;
        return (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-center gap-4 py-2">
              {prevCard ? (
                <div className="flex flex-col items-center gap-1 opacity-75">
                  <PlayingCardView card={prevCard} size="sm" />
                  <span className="font-mono text-[11px] font-bold text-ink-light uppercase">
                    Précédente
                  </span>
                </div>
              ) : null}
              <div className="flex flex-col items-center gap-1">
                <PlayingCardView
                  card={topCard}
                  highlighted={Boolean(prevCard && topCard && prevCard.rank === topCard.rank)}
                  alert={Boolean(preset.highlightDoubleFace && topCard?.rank === 'A')}
                  size="lg"
                />
                <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  Pile : {pile.length} · Série : {state.streak}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setState((prev) => drawToPile(prev, 0))}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              <CardsIcon size={18} />
              <span>Piocher sur la pile</span>
            </button>
            <button
              type="button"
              onClick={() => setState((prev) => clearPile(prev, 0))}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
            >
              <TrashIcon size={16} />
              <span>Vider la pile &amp; repartir</span>
            </button>
          </div>
        );
      }

      case 'three_piles': {
        return (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              {state.piles.map((pile, index) => {
                const topCard = pile[pile.length - 1] ?? null;
                return (
                  <div
                    key={`pile-${index}`}
                    className="flex flex-col items-center gap-1.5 rounded-[12px] bg-surface-night/45 p-2"
                  >
                    <span className="font-mono text-[11px] font-bold text-primary-amber uppercase tabular-nums">
                      Pile {index + 1} ({pile.length})
                    </span>
                    <PlayingCardView
                      card={topCard}
                      size="sm"
                      ariaLabel={`Piocher sur la pile ${index + 1}`}
                      onClick={() => setState((prev) => drawToPile(prev, index))}
                    />
                    <button
                      type="button"
                      onClick={() => setState((prev) => drawToPile(prev, index))}
                      className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-primary-amber px-2 font-display text-[12px] font-black text-ink-on-amber uppercase"
                    >
                      Piocher
                    </button>
                    <button
                      type="button"
                      onClick={() => setState((prev) => clearPile(prev, index))}
                      className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[10px] bg-surface-slate-hi px-2 font-display text-[11px] font-extrabold text-ink-light uppercase"
                    >
                      Vider
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="text-center font-mono text-[12px] font-bold text-ink-light tabular-nums">
              Série en cours : {state.streak}
            </p>
          </div>
        );
      }

      case 'secret_draw': {
        const secret = state.secretCard;
        const rankCounts = preset.showRankTracker ? getRemainingRankCounts(state) : null;
        return (
          <div className="flex flex-col gap-3">
            {secret?.card && !secret.revealed ? (
              <HoldToReveal
                hiddenLabel="Maintenir (croupier)"
                revealedLabel="Relâche pour cacher"
              >
                {(revealed) => (
                  <div className="flex justify-center py-2">
                    <PlayingCardView card={secret.card} faceDown={!revealed} size="lg" />
                  </div>
                )}
              </HoldToReveal>
            ) : (
              <div className="flex justify-center py-2">
                <PlayingCardView card={secret?.card ?? null} faceDown={!secret?.revealed} size="lg" />
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setState((prev) =>
                  secret?.card && !secret.revealed
                    ? revealSecretDealerCard(prev)
                    : drawSecretDealerCard(prev),
                )
              }
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              {secret?.card && !secret.revealed ? <EyeIcon size={18} /> : <CardsIcon size={18} />}
              <span>
                {secret?.card && !secret.revealed
                  ? 'Révéler à la table'
                  : 'Carte secrète suivante'}
              </span>
            </button>

            {rankCounts ? (
              <div className="rounded-[12px] border-2 border-ink-outline bg-surface-night/75 p-2.5">
                <p className="font-mono text-[11px] font-bold text-ink-muted uppercase">
                  Restantes par valeur (0 = fermeture ×2)
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {STANDARD52_RANK_ORDER.map((rank) => {
                    const count = rankCounts[rank] ?? 0;
                    return (
                      <span
                        key={rank}
                        className={`rounded-[6px] border border-ink-outline px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          count === 0
                            ? 'bg-diff-nico text-white'
                            : 'bg-surface-slate text-ink-light'
                        }`}
                      >
                        {rank}:{count}
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        );
      }

      case 'free': {
        return (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setState((prev) => drawToFreeTable(prev, true))}
                className="cel-outline-md cel-press inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-primary-amber px-3 font-display text-[13px] font-black text-ink-on-amber uppercase"
              >
                <CardsIcon size={16} />
                <span>Poser visible</span>
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => drawToFreeTable(prev, false))}
                className="cel-outline-sm cel-press inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
              >
                <span>Poser cachée</span>
              </button>
            </div>

            {state.slots.length > 0 ? (
              <div className="flex flex-wrap justify-center gap-2 py-1">
                {state.slots.map((slot) => (
                  <div key={slot.id} className="flex flex-col items-center gap-1">
                    <PlayingCardView
                      card={slot.card}
                      faceDown={!slot.faceUp}
                      size="sm"
                      ariaLabel={
                        slot.faceUp
                          ? `Recacher ${formatTabletopCardLabel(slot.card)}`
                          : 'Retourner la carte'
                      }
                      onClick={() => setState((prev) => flipBoardSlot(prev, slot.id))}
                    />
                    <button
                      type="button"
                      onClick={() => setState((prev) => discardSlotCard(prev, slot.id))}
                      className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] bg-surface-night px-2 font-mono text-[11px] font-bold text-ink-muted uppercase"
                    >
                      Jeter
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-3 text-center text-[14px] font-medium text-ink-muted">
                Table vide · pose une carte visible/cachée ou distribue une main privée ci-dessous.
              </p>
            )}
          </div>
        );
      }

      case 'tarot': {
        const potTotal = getTarotPotTotal(state);
        return (
          <div className="flex flex-col gap-3">
            <div className="cel-outline-sm rounded-[14px] bg-surface-night/75 p-3 text-center">
              <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">
                Pot d’atouts ({state.tarotPot.length})
              </p>
              <p className="mt-0.5 font-display text-[26px] font-black text-primary-amber tabular-nums">
                {potTotal} gorgée{potTotal > 1 ? 's' : ''}
              </p>
            </div>

            {state.tarotPot.length > 0 ? (
              <div className="flex flex-wrap justify-center gap-2 py-1">
                {state.tarotPot.map((card) => (
                  <PlayingCardView key={card.id} card={card} size="md" />
                ))}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setState((prev) => drawTarotTrump(prev))}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              <CardsIcon size={18} />
              <span>Retourner un atout</span>
            </button>

            <button
              type="button"
              disabled={state.tarotPot.length === 0}
              onClick={() => setState((prev) => resetTarotPot(prev))}
              className="cel-outline-sm cel-press inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase disabled:opacity-50"
            >
              <TrashIcon size={16} />
              <span>Vider le pot d’atouts</span>
            </button>
          </div>
        );
      }
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <TabletopRulesDrawer
        game={game}
        selectedDifficulty={state.difficulty}
        onDifficultyChange={(next) =>
          setState((prev) => setCardTabletopDifficulty(prev, next))
        }
      />

      {/* Compact deck status HUD */}
      <div className="cel-outline-sm flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3 py-2">
        <div className="flex items-center gap-3 font-mono text-[12px] font-bold tabular-nums">
          <span className="text-primary-amber">Pioche : {state.drawPile.length}</span>
          <span className="text-ink-muted">Défausse : {state.discardPile.length}</span>
        </div>
        <button
          type="button"
          onClick={() => setState((prev) => reshuffleFullDeck(prev))}
          className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-surface-slate-hi px-3 font-display text-[12px] font-extrabold text-ink-light uppercase"
        >
          <RefreshIcon size={14} />
          <span>Mélanger</span>
        </button>
      </div>

      {/* Main felt card board */}
      <div className="cel-outline-md rounded-[18px] bg-surface-felt p-3.5">{renderBoard()}</div>

      {/* Status message */}
      {state.lastMessage ? (
        <p
          role="status"
          aria-live="polite"
          className="cel-outline-sm rounded-[12px] bg-surface-paper px-3.5 py-2.5 text-center text-[14px] font-bold leading-[1.38] text-ink-paper"
        >
          {state.lastMessage}
        </p>
      ) : null}

      {renderSecretHandPanel()}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleRestart}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <RefreshIcon size={16} />
          <span>Nouvelle donne</span>
        </button>
        <button
          type="button"
          onClick={handleFinish}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <TrophyIcon size={16} />
          <span>Terminer</span>
        </button>
      </div>
    </div>
  );
}
