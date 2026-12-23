import { useEffect, useState } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import {
  clearPile,
  clearSecretHandToDiscard,
  CARD_MAX_PLAYERS,
  HORSE_MAX_PLAYERS,
  createCardTabletopState,
  discardFromSecretHand,
  discardSlotCard,
  drawTarotTrump,
  drawToFreeTable,
  drawToPile,
  drawToSecretHand,
  finishCardTabletop,
  flipBoardSlot,
  formatTabletopCardLabel,
  getTabletopPreset,
  getTarotPotTotal,
  hasCardPlayers,
  playDuelRound,
  redealBoard,
  resetTarotPot,
  reshuffleFullDeck,
  setCardTabletopDifficulty,
  setCardPlayerCount,
  setHorsePlayerCount,
  type CardTabletopState,
  type LocalGameFinishSummary,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import {
  CardsIcon,
  RefreshIcon,
  TrashIcon,
  TrophyIcon,
} from '../../components/Icons.js';
import {
  getDefaultPlayerCount,
  getPlayerLabel,
  personalizeMessage,
  usePlayerNames,
} from '../players/playerNames.js';
import { AutobusBoard, DealerBoard, PileCallsBoard } from './CardGuessBoards.js';
import { DesertBoard, HorsesBoard, ThreePilesBoard } from './CardTableBoards.js';
import { CardPlayersPanel, CardScores, CardTurnTitle } from './CardPlayers.js';
import { FlowerBoard } from './FlowerBoard.js';
import { PlayingCardView } from './PlayingCardView.js';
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

/** Les jeux qui suivent les joueurs partent d'emblée des noms saisis. */
function createNamedCardState(
  slug: TabletopGameSlug,
  difficulty: DifficultyLevel,
  maxPlayers: number,
) {
  const fresh = createCardTabletopState(slug, difficulty);
  if (hasCardPlayers(slug)) {
    return setCardPlayerCount(
      fresh,
      Math.min(CARD_MAX_PLAYERS, maxPlayers, getDefaultPlayerCount(2)),
    );
  }
  return slug === 'jeu-des-chevaux'
    ? setHorsePlayerCount(fresh, Math.min(HORSE_MAX_PLAYERS, getDefaultPlayerCount(4)))
    : fresh;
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
    return restored ?? createNamedCardState(slug, initialDifficulty, game.maxPlayers);
  });

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState(slug, state);
  }, [slug, state, initialState]);

  const allNames = usePlayerNames();
  // Un duel n'oppose que 2 joueurs : au-delà, on ne sait pas qui tient les cartes.
  const names = state.layout === 'duel' && allNames.length !== 2 ? [] : allNames;

  const preset = getTabletopPreset(slug, state.difficulty);
  if (preset.kind !== 'cards') {
    return null;
  }
  const hasPlayers = hasCardPlayers(slug);
  // La fleur affiche elle-même son tour et ses scores.
  const showPlayers = hasPlayers && state.layout !== 'flower';

  const handleRestart = () => {
    const fresh = createNamedCardState(slug, state.difficulty, game.maxPlayers);
    setState(
      state.players ? setCardPlayerCount(fresh, state.players.scores.length) : fresh,
    );
    onRestart?.();
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishCardTabletop(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.actionCount} action${state.actionCount > 1 ? 's' : ''}`,
      playerCount: state.players?.scores.length ?? game.minPlayers,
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
          {hasPlayers ? <CardScores state={state} /> : null}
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
      case 'flower':
        return <FlowerBoard state={state} update={setState} />;

      case 'autobus':
        return <AutobusBoard state={state} update={setState} />;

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
        if (slug === 'traversee-du-desert') {
          return <DesertBoard state={state} update={setState} />;
        }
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

      case 'horses':
        return <HorsesBoard state={state} update={setState} />;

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
                  {getPlayerLabel(names, 0)}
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
                  {getPlayerLabel(names, 1)}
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
              onClick={() => setState((prev) => playDuelRound(prev))}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              <CardsIcon size={18} />
              <span>Jouer</span>
            </button>
          </div>
        );
      }

      case 'pile': {
        if (slug === 'plu-ou-moin') {
          return <PileCallsBoard state={state} update={setState} />;
        }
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

      case 'three_piles':
        return <ThreePilesBoard state={state} update={setState} />;

      case 'secret_draw':
        return <DealerBoard state={state} update={setState} />;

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
      {state.layout === 'flower' ? null : (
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
      )}

      {/* Main felt card board */}
      <div className="cel-outline-md rounded-[18px] bg-surface-felt p-3.5">
        {showPlayers ? <CardTurnTitle state={state} /> : null}
        {renderBoard()}
      </div>

      {/* Status message */}
      {state.lastMessage && state.layout !== 'flower' ? (
        <p
          role="status"
          aria-live="polite"
          className="cel-outline-sm rounded-[12px] bg-surface-paper px-3.5 py-2.5 text-center text-[14px] font-bold leading-[1.38] text-ink-paper"
        >
          {personalizeMessage(state.lastMessage, names)}
        </p>
      ) : null}

      {renderSecretHandPanel()}

      {showPlayers ? <CardPlayersPanel game={game} state={state} update={setState} /> : null}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleRestart}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light uppercase"
        >
          <RefreshIcon size={16} />
          <span>{hasPlayers ? 'Tout recommencer' : 'Nouvelle donne'}</span>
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
