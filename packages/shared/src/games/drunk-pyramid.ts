import { createDefaultRng } from './dice.js';
import {
  STANDARD_SUIT_LABELS,
  createStandard52Deck,
  shuffleTabletopCards,
  type CardPlayerScore,
  type TabletopCard,
} from './tabletop.js';
import type { Rng } from './types.js';

export const PYRAMID_HAND_SIZE = 3;
export const PYRAMID_CARDS = 10;
export const PYRAMID_MIN_PLAYERS = 3;
export const PYRAMID_MAX_PLAYERS = 12;

/**
 * Pyramide de l'ivresse : à chaque carte dévoilée, l'attaquant défie un joueur en secret.
 * `confirm` : le défenseur a posé, l'attaquant maintient ou se désiste.
 * `role` : égalité parfaite, la table désigne le prochain attaquant.
 */
export interface DrunkPyramidState {
  readonly slug: 'pyramide-de-l-ivresse';
  readonly difficulty: 'unique';
  readonly phase: 'playing' | 'finished';
  readonly scores: readonly CardPlayerScore[];
  readonly hands: readonly (readonly TabletopCard[])[];
  /** De la base (4 cartes) au sommet (1 carte). */
  readonly pyramid: readonly TabletopCard[];
  readonly current: number;
  readonly drawPile: readonly TabletopCard[];
  readonly discardPile: readonly TabletopCard[];
  readonly attacker: number;
  readonly defender: number | null;
  readonly attack: readonly TabletopCard[];
  readonly defense: readonly TabletopCard[];
  readonly step: 'attack' | 'defend' | 'confirm' | 'role' | 'reveal';
  /** Les cartes posées ne sont montrées que si le duel va au bout (ou sur « Bluff »). */
  readonly shown: 'none' | 'attack' | 'both';
  readonly nextAttacker: number | null;
  readonly moveCount: number;
  readonly verdict: string | null;
}

const EMPTY_SCORE: CardPlayerScore = { drunk: 0, given: 0 };

/** Étage (1 à 4) d'une carte de la pyramide : c'est aussi le nombre de gorgées. */
export function getPyramidFloor(index: number): number {
  return index < 4 ? 1 : index < 7 ? 2 : index < 9 ? 3 : 4;
}

export function getPyramidHalf(sips: number): number {
  return Math.ceil(sips / 2);
}

function formatSips(count: number): string {
  return `${count} gorgée${count > 1 ? 's' : ''}`;
}

function name(player: number): string {
  return `Joueur ${player + 1}`;
}

function sumCards(cards: readonly TabletopCard[]): number {
  return cards.reduce((sum, card) => sum + card.numericValue, 0);
}

function fillHands(
  hands: readonly (readonly TabletopCard[])[],
  drawPile: readonly TabletopCard[],
  discardPile: readonly TabletopCard[],
  rng: Rng,
): Pick<DrunkPyramidState, 'hands' | 'drawPile' | 'discardPile'> {
  let draw = [...drawPile];
  let discard = [...discardPile];
  const next = hands.map((hand) => {
    const filled = [...hand];
    while (filled.length < PYRAMID_HAND_SIZE) {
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

function dealPyramid(
  playerCount: number,
  rng: Rng,
): Pick<DrunkPyramidState, 'pyramid' | 'hands' | 'drawPile' | 'discardPile'> {
  const deck = shuffleTabletopCards(createStandard52Deck(), rng);
  const empty = Array.from({ length: playerCount }, () => []);
  return {
    pyramid: deck.slice(0, PYRAMID_CARDS),
    ...fillHands(empty, deck.slice(PYRAMID_CARDS), [], rng),
  };
}

const NEW_DUEL = {
  defender: null,
  attack: [],
  defense: [],
  step: 'attack',
  shown: 'none',
  nextAttacker: null,
  verdict: null,
} as const;

export function createDrunkPyramidState(
  playerCount: number,
  rng: Rng = createDefaultRng(),
): DrunkPyramidState {
  const count = Math.max(PYRAMID_MIN_PLAYERS, Math.min(PYRAMID_MAX_PLAYERS, playerCount));
  return {
    slug: 'pyramide-de-l-ivresse',
    difficulty: 'unique',
    phase: 'playing',
    scores: Array.from({ length: count }, () => EMPTY_SCORE),
    ...dealPyramid(count, rng),
    current: 0,
    attacker: 0,
    ...NEW_DUEL,
    moveCount: 0,
  };
}

/** On arrive entre deux duels ; on ne part qu'avant la première attaque. */
export function canSetPyramidPlayerCount(state: DrunkPyramidState, count: number): boolean {
  return (
    state.phase === 'playing' &&
    count >= PYRAMID_MIN_PLAYERS &&
    count <= PYRAMID_MAX_PLAYERS &&
    (state.step === 'attack' || state.step === 'reveal') &&
    (count >= state.scores.length || state.moveCount === 0)
  );
}

export function setPyramidPlayerCount(
  state: DrunkPyramidState,
  count: number,
  rng: Rng = createDefaultRng(),
): DrunkPyramidState {
  if (!canSetPyramidPlayerCount(state, count)) return state;
  const removed = state.hands.slice(count).flat();
  const hands = Array.from({ length: count }, (_, i) => state.hands[i] ?? []);
  return {
    ...state,
    scores: Array.from({ length: count }, (_, i) => state.scores[i] ?? EMPTY_SCORE),
    ...fillHands(hands, state.drawPile, [...state.discardPile, ...removed], rng),
  };
}

function takeCards(
  state: DrunkPyramidState,
  player: number,
  cardIds: readonly string[],
): readonly TabletopCard[] | null {
  const cards = (state.hands[player] ?? []).filter((card) => cardIds.includes(card.id));
  return cards.length > 0 && cards.length === cardIds.length ? cards : null;
}

function removeCards(
  state: DrunkPyramidState,
  player: number,
  cards: readonly TabletopCard[],
): Pick<DrunkPyramidState, 'hands'> {
  return {
    hands: state.hands.map((hand, index) =>
      index === player ? hand.filter((card) => !cards.includes(card)) : hand,
    ),
  };
}

export function attackPyramid(
  state: DrunkPyramidState,
  defender: number,
  cardIds: readonly string[],
): DrunkPyramidState {
  const attack = takeCards(state, state.attacker, cardIds);
  if (
    state.phase !== 'playing' ||
    state.step !== 'attack' ||
    !attack ||
    defender === state.attacker ||
    !state.hands[defender]
  ) {
    return state;
  }
  return {
    ...state,
    ...removeCards(state, state.attacker, attack),
    attack,
    defender,
    step: 'defend',
    moveCount: state.moveCount + 1,
    verdict: null,
  };
}

/** Fin du duel : fait boire, défausse les cartes posées et désigne le prochain attaquant. */
function settle(
  state: DrunkPyramidState,
  drinks: Readonly<Record<number, number>>,
  nextAttacker: number | null,
  shown: DrunkPyramidState['shown'],
  verdict: string,
): DrunkPyramidState {
  return {
    ...state,
    scores: state.scores.map((score, index) => ({
      ...score,
      drunk: score.drunk + (drinks[index] ?? 0),
    })),
    step: nextAttacker === null ? 'role' : 'reveal',
    shown,
    nextAttacker,
    moveCount: state.moveCount + 1,
    verdict,
  };
}

export function defendPyramid(
  state: DrunkPyramidState,
  cardIds: readonly string[],
): DrunkPyramidState {
  if (state.phase !== 'playing' || state.step !== 'defend' || state.defender === null) return state;
  const defense = takeCards(state, state.defender, cardIds);
  if (!defense) return state;
  return {
    ...state,
    ...removeCards(state, state.defender, defense),
    defense,
    step: 'confirm',
    moveCount: state.moveCount + 1,
  };
}

/** Désistement du défenseur, ou de l'attaquant face à une défense : moitié des gorgées. */
export function giveUpPyramid(state: DrunkPyramidState): DrunkPyramidState {
  const { attacker, defender } = state;
  if (state.phase !== 'playing' || defender === null) return state;
  if (state.step !== 'defend' && state.step !== 'confirm') return state;
  const [loser, winner] = state.step === 'defend' ? [defender, attacker] : [attacker, defender];
  const sips = getPyramidHalf(getPyramidFloor(state.current));
  return settle(
    state,
    { [loser]: sips },
    winner,
    'none',
    `${name(loser)} se désiste et boit ${formatSips(sips)}.`,
  );
}

function hasSuit(state: DrunkPyramidState, cards: readonly TabletopCard[]): boolean {
  const suit = state.pyramid[state.current]?.suit;
  return cards.some((card) => card.suit === suit);
}

function getSuitLabel(state: DrunkPyramidState): string {
  const card = state.pyramid[state.current];
  return card ? STANDARD_SUIT_LABELS[card.suit] : '';
}

export function callPyramidBluff(state: DrunkPyramidState): DrunkPyramidState {
  const { attacker, defender } = state;
  if (state.phase !== 'playing' || state.step !== 'defend' || defender === null) return state;
  const sips = getPyramidFloor(state.current);
  const suit = getSuitLabel(state);
  return hasSuit(state, state.attack)
    ? settle(
        state,
        { [defender]: sips * 2 },
        attacker,
        'attack',
        `${name(attacker)} avait bien du ${suit} : ${name(defender)} boit ${formatSips(sips * 2)}.`,
      )
    : settle(
        state,
        { [attacker]: sips },
        defender,
        'attack',
        `Bluff démasqué : ${name(attacker)} boit ${formatSips(sips)}.`,
      );
}

/** L'attaquant maintient : on retourne les cartes. */
export function revealPyramidDuel(state: DrunkPyramidState): DrunkPyramidState {
  const { attacker, defender, attack, defense } = state;
  if (state.phase !== 'playing' || state.step !== 'confirm' || defender === null) return state;
  const sips = getPyramidFloor(state.current);
  const suit = getSuitLabel(state);
  const attackOk = hasSuit(state, attack);
  const defenseOk = hasSuit(state, defense);
  const attackSum = sumCards(attack);
  const defenseSum = sumCards(defense);

  if (attackOk !== defenseOk) {
    const [winner, loser] = attackOk ? [attacker, defender] : [defender, attacker];
    return settle(
      state,
      { [loser]: sips },
      winner,
      'both',
      `${name(loser)} n’a pas de ${suit} et boit ${formatSips(sips)}.`,
    );
  }

  const isMasterAce = (card: TabletopCard) =>
    card.rank === 'A' && card.suit === state.pyramid[state.current]?.suit;
  const gap = attack.some(isMasterAce)
    ? 1
    : defense.some(isMasterAce)
      ? -1
      : attackSum - defenseSum;

  if (attackOk && gap !== 0) {
    const [winner, loser] = gap > 0 ? [attacker, defender] : [defender, attacker];
    const hasAce = [...attack, ...defense].some(isMasterAce);
    const reason = hasAce
      ? `avec l’As de ${suit}`
      : `${Math.max(attackSum, defenseSum)} à ${Math.min(attackSum, defenseSum)}`;
    return settle(
      state,
      { [loser]: sips },
      winner,
      'both',
      `${name(winner)} gagne ${reason} : ${name(loser)} boit ${formatSips(sips)}.`,
    );
  }

  // Personne n'a la couleur, ou égalité : les 2 boivent, la plus haute carte prend l'attaque.
  const highest = (cards: readonly TabletopCard[]) =>
    Math.max(...cards.map((card) => card.numericValue));
  // Même plus haute carte : le total départage, puis la table au shifumi.
  const roleGap = highest(attack) - highest(defense) || attackSum - defenseSum;
  const nextAttacker = roleGap > 0 ? attacker : roleGap < 0 ? defender : null;
  const reason = attackOk ? `Égalité à ${attackSum}` : `Personne n’a de ${suit}`;
  return settle(
    state,
    { [attacker]: sips, [defender]: sips },
    nextAttacker,
    'both',
    `${reason} : ${name(attacker)} et ${name(defender)} boivent ${formatSips(sips)} chacun.`,
  );
}

export function pickPyramidAttacker(state: DrunkPyramidState, player: number): DrunkPyramidState {
  if (
    state.phase !== 'playing' ||
    state.step !== 'role' ||
    (player !== state.attacker && player !== state.defender)
  ) {
    return state;
  }
  return { ...state, step: 'reveal', nextAttacker: player, moveCount: state.moveCount + 1 };
}

/** Carte suivante, ou nouvelle pyramide après le sommet : les gorgées s'additionnent. */
export function nextPyramidDuel(
  state: DrunkPyramidState,
  rng: Rng = createDefaultRng(),
): DrunkPyramidState {
  if (state.phase !== 'playing' || state.step !== 'reveal' || state.nextAttacker === null) {
    return state;
  }
  const isOver = state.current >= PYRAMID_CARDS - 1;
  return {
    ...state,
    ...(isOver
      ? dealPyramid(state.scores.length, rng)
      : fillHands(
          state.hands,
          state.drawPile,
          [...state.discardPile, ...state.attack, ...state.defense],
          rng,
        )),
    ...NEW_DUEL,
    current: isOver ? 0 : state.current + 1,
    attacker: state.nextAttacker,
    moveCount: state.moveCount + 1,
  };
}
