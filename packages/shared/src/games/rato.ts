import { createDefaultRng } from './dice.js';
import {
  createTarot78Deck,
  shuffleTabletopCards,
  type CardPlayerScore,
  type TabletopCard,
} from './tabletop.js';
import type { Rng } from './types.js';

export const RATO_HAND_SIZE = 3;
export const RATO_MIN_PLAYERS = 2;
export const RATO_MAX_PLAYERS = 10;

/**
 * Le rato : chacun choisit en secret des cartes dont la somme approche l'atout sans le
 * dépasser. Les choix restent cachés jusqu'au dernier joueur.
 */
export interface RatoState {
  readonly slug: 'le-rato';
  readonly difficulty: 'unique';
  readonly phase: 'playing' | 'finished';
  readonly scores: readonly CardPlayerScore[];
  readonly hands: readonly (readonly TabletopCard[])[];
  readonly drawPile: readonly TabletopCard[];
  readonly discardPile: readonly TabletopCard[];
  readonly trumpPile: readonly TabletopCard[];
  readonly trumps: readonly TabletopCard[];
  /** Cartes posées par chaque joueur déjà passé (vide = il passe). */
  readonly plays: readonly (readonly TabletopCard[])[];
  readonly step: 'choose' | 'tie' | 'reveal';
  readonly tied: readonly number[];
  readonly winner: number | null;
  readonly moveCount: number;
  readonly verdict: string | null;
}

const EMPTY_SCORE: CardPlayerScore = { drunk: 0, given: 0 };

export function sumRatoCards(cards: readonly TabletopCard[]): number {
  return cards.reduce((sum, card) => sum + card.numericValue, 0);
}

export function getRatoPot(state: RatoState): number {
  return sumRatoCards(state.trumps);
}

function refillHands(
  hands: readonly (readonly TabletopCard[])[],
  drawPile: readonly TabletopCard[],
  discardPile: readonly TabletopCard[],
  rng: Rng,
): Pick<RatoState, 'hands' | 'drawPile' | 'discardPile'> {
  let draw = [...drawPile];
  let discard = [...discardPile];
  const next = hands.map((hand) => {
    const filled = [...hand];
    while (filled.length < RATO_HAND_SIZE) {
      if (draw.length === 0) {
        draw = shuffleTabletopCards(discard, rng);
        discard = [];
      }
      const card = draw.shift();
      if (!card) break;
      filled.push(card);
    }
    return filled;
  });
  return { hands: next, drawPile: draw, discardPile: discard };
}

function turnTrump(
  trumpPile: readonly TabletopCard[],
  onTable: readonly TabletopCard[],
  rng: Rng,
): { trumps: readonly TabletopCard[]; trumpPile: readonly TabletopCard[] } {
  const isOnTable = new Set(onTable.map((card) => card.id));
  const pile =
    trumpPile.length > 0
      ? trumpPile
      : shuffleTabletopCards(
          createTarot78Deck().filter((card) => card.suit === 'trump' && !isOnTable.has(card.id)),
          rng,
        );
  // Les 21 atouts déjà posés : aucun ne s'ajoute, la table rejoue avec le même total.
  return { trumps: [...onTable, ...pile.slice(0, 1)], trumpPile: pile.slice(1) };
}

export function createRatoState(playerCount: number, rng: Rng = createDefaultRng()): RatoState {
  const count = Math.max(RATO_MIN_PLAYERS, Math.min(RATO_MAX_PLAYERS, playerCount));
  const suits = createTarot78Deck().filter(
    (card) => card.suit !== 'trump' && card.suit !== 'excuse',
  );
  const empty = Array.from({ length: count }, () => []);
  const first = turnTrump([], [], rng);
  return {
    slug: 'le-rato',
    difficulty: 'unique',
    phase: 'playing',
    scores: Array.from({ length: count }, () => EMPTY_SCORE),
    ...refillHands(empty, shuffleTabletopCards(suits, rng), [], rng),
    ...first,
    plays: [],
    step: 'choose',
    tied: [],
    winner: null,
    moveCount: 0,
    verdict: null,
  };
}

/** Un joueur arrive entre deux manches ; on n'en retire qu'avant le premier choix. */
export function canSetRatoPlayerCount(state: RatoState, count: number): boolean {
  return (
    state.phase === 'playing' &&
    count >= RATO_MIN_PLAYERS &&
    count <= RATO_MAX_PLAYERS &&
    (state.step === 'reveal' || (state.step === 'choose' && state.plays.length === 0)) &&
    (count >= state.scores.length || state.moveCount === 0)
  );
}

export function setRatoPlayerCount(
  state: RatoState,
  count: number,
  rng: Rng = createDefaultRng(),
): RatoState {
  if (!canSetRatoPlayerCount(state, count)) return state;
  const removed = state.hands.slice(count).flat();
  const hands = Array.from({ length: count }, (_, i) => state.hands[i] ?? []);
  return {
    ...state,
    scores: Array.from({ length: count }, (_, i) => state.scores[i] ?? EMPTY_SCORE),
    // Pendant la révélation, les mains sont complétées à la manche suivante.
    ...(state.step === 'reveal'
      ? { hands }
      : refillHands(hands, state.drawPile, [...state.discardPile, ...removed], rng)),
  };
}

/** Joueur qui choisit ses cartes, ou `null` hors de cette étape. */
export function getRatoChooser(state: RatoState): number | null {
  return state.phase === 'playing' && state.step === 'choose' ? state.plays.length : null;
}

export function canPlayRatoCards(state: RatoState, cardIds: readonly string[]): boolean {
  const chooser = getRatoChooser(state);
  if (chooser === null || new Set(cardIds).size !== cardIds.length) return false;
  const cards = (state.hands[chooser] ?? []).filter((card) => cardIds.includes(card.id));
  return cards.length === cardIds.length && sumRatoCards(cards) <= getRatoPot(state);
}

function win(state: RatoState, winner: number): RatoState {
  const pot = getRatoPot(state);
  const total = sumRatoCards(state.plays[winner] ?? []);
  return {
    ...state,
    step: 'reveal',
    winner,
    scores: state.scores.map((score, index) =>
      index === winner ? { ...score, given: score.given + pot } : score,
    ),
    verdict: `Joueur ${winner + 1} gagne avec ${total} et distribue ${pot} gorgée${pot > 1 ? 's' : ''} !`,
  };
}

/** Pose des cartes (ou passe avec une liste vide). Au dernier joueur, tout est révélé. */
export function playRatoCards(
  state: RatoState,
  cardIds: readonly string[],
  rng: Rng = createDefaultRng(),
): RatoState {
  const chooser = getRatoChooser(state);
  if (chooser === null || !canPlayRatoCards(state, cardIds)) return state;
  const played = (state.hands[chooser] ?? []).filter((card) => cardIds.includes(card.id));
  const next: RatoState = {
    ...state,
    plays: [...state.plays, played],
    moveCount: state.moveCount + 1,
    verdict: null,
  };
  if (next.plays.length < next.hands.length) return next;

  const best = Math.max(...next.plays.map((cards) => (cards.length > 0 ? sumRatoCards(cards) : 0)));
  if (best === 0) {
    const turned = turnTrump(next.trumpPile, next.trumps, rng);
    const added = turned.trumps[next.trumps.length];
    return {
      ...next,
      ...turned,
      plays: [],
      verdict: `Personne ne joue : ${added ? `l’atout ${added.rank} s’ajoute, ` : ''}${sumRatoCards(turned.trumps)} gorgées en jeu.`,
    };
  }
  const tied = next.plays.flatMap((cards, index) => (sumRatoCards(cards) === best ? [index] : []));
  const [first] = tied;
  if (tied.length === 1 && first !== undefined) return win(next, first);
  return {
    ...next,
    step: 'tie',
    tied,
    verdict: `Égalité à ${best} : départagez-vous au chifoudoigt !`,
  };
}

export function pickRatoTieWinner(state: RatoState, player: number): RatoState {
  if (state.phase !== 'playing' || state.step !== 'tie' || !state.tied.includes(player)) {
    return state;
  }
  return { ...win(state, player), moveCount: state.moveCount + 1 };
}

/** Manche suivante : les cartes posées sont défaussées et chacun revient à 3 cartes. */
export function nextRatoRound(state: RatoState, rng: Rng = createDefaultRng()): RatoState {
  if (state.phase !== 'playing' || state.step !== 'reveal') return state;
  const played = new Set(state.plays.flat().map((card) => card.id));
  const kept = state.hands.map((hand) => hand.filter((card) => !played.has(card.id)));
  return {
    ...state,
    ...refillHands(kept, state.drawPile, [...state.discardPile, ...state.plays.flat()], rng),
    ...turnTrump(state.trumpPile, [], rng),
    plays: [],
    step: 'choose',
    tied: [],
    winner: null,
    moveCount: state.moveCount + 1,
    verdict: null,
  };
}
