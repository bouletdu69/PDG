import { createDefaultRng } from './dice.js';
import { createTarot78Deck, shuffleTabletopCards, type TabletopCard } from './tabletop.js';
import type { Rng } from './types.js';

export const RATO_GAME_SLUG = 'le-rato';
export const RATO_HAND_SIZE = 3;
export const RATO_MIN_PLAYERS = 2;
export const RATO_MAX_PLAYERS = 10;
/** Les salons du 99 ont 4 caractères : la longueur du code suffit à reconnaître le jeu. */
export const RATO_ROOM_CODE_LENGTH = 5;

export function isRatoRoomCode(code: string): boolean {
  return code.trim().length === RATO_ROOM_CODE_LENGTH;
}

type Cards = readonly TabletopCard[];
export type RatoStep = 'choose' | 'tie' | 'reveal';

/**
 * Le rato, chacun sur son téléphone. Cet état complet reste sur le serveur : chaque joueur
 * ne reçoit que sa main, et les cartes posées seulement quand tout le monde a validé.
 */
export interface RatoGame {
  readonly players: readonly string[];
  readonly hands: Readonly<Record<string, Cards>>;
  /** Cartes validées ; une liste vide veut dire « impossible de jouer ». */
  readonly plays: Readonly<Record<string, Cards>>;
  readonly given: Readonly<Record<string, number>>;
  readonly drawPile: Cards;
  readonly discardPile: Cards;
  readonly trumpPile: Cards;
  readonly trumps: Cards;
  readonly step: RatoStep;
  readonly tied: readonly string[];
  readonly winner: string | null;
  /** Augmente dès que les choix repartent de zéro : écarte les messages en retard. */
  readonly turn: number;
}

export interface RatoRoomPlayer {
  readonly id: string;
  readonly pseudo: string;
  readonly isConnected: boolean;
  readonly hasPlayed: boolean;
  readonly given: number;
}

/** Ce qu'un joueur a le droit de voir. */
export interface RatoRoomView {
  readonly roomCode: string;
  readonly phase: 'waiting' | 'playing';
  readonly you: string;
  readonly hostId: string;
  readonly players: readonly RatoRoomPlayer[];
  readonly step: RatoStep;
  readonly turn: number;
  readonly trumps: Cards;
  readonly hand: Cards;
  /** Mes cartes validées, ou `null` tant que je n'ai pas choisi. */
  readonly played: Cards | null;
  /** Cartes de tous, uniquement une fois la manche révélée. */
  readonly plays: Readonly<Record<string, Cards>> | null;
  readonly tied: readonly string[];
  readonly winner: string | null;
}

export interface RatoSession {
  readonly roomCode: string;
  readonly token: string;
  readonly pseudo: string;
}

export type RatoAck<T = null> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: string; readonly message: string };

export function sumRatoCards(cards: Cards): number {
  return cards.reduce((sum, card) => sum + card.numericValue, 0);
}

/** « Impossible » n'est permis que si même la plus petite carte dépasse l'atout. */
export function isRatoHandBlocked(hand: Cards, pot: number): boolean {
  return hand.every((card) => card.numericValue > pot);
}

function refill(game: RatoGame, rng: Rng): RatoGame {
  let draw = [...game.drawPile];
  let discard = [...game.discardPile];
  const hands: Record<string, Cards> = {};
  for (const id of game.players) {
    const hand = [...(game.hands[id] ?? [])];
    while (hand.length < RATO_HAND_SIZE) {
      if (draw.length === 0) {
        draw = shuffleTabletopCards(discard, rng);
        discard = [];
      }
      const card = draw.shift();
      if (!card) break;
      hand.push(card);
    }
    hands[id] = hand;
  }
  return { ...game, hands, drawPile: draw, discardPile: discard };
}

function addTrump(game: RatoGame, rng: Rng): RatoGame {
  const onTable = new Set(game.trumps.map((card) => card.id));
  const pile =
    game.trumpPile.length > 0
      ? game.trumpPile
      : shuffleTabletopCards(
          createTarot78Deck().filter((card) => card.suit === 'trump' && !onTable.has(card.id)),
          rng,
        );
  return { ...game, trumps: [...game.trumps, ...pile.slice(0, 1)], trumpPile: pile.slice(1) };
}

export function createRatoGame(
  players: readonly string[],
  rng: Rng = createDefaultRng(),
): RatoGame {
  const suits = createTarot78Deck().filter(
    (card) => card.suit !== 'trump' && card.suit !== 'excuse',
  );
  const empty: RatoGame = {
    players,
    hands: {},
    plays: {},
    given: {},
    drawPile: shuffleTabletopCards(suits, rng),
    discardPile: [],
    trumpPile: [],
    trumps: [],
    step: 'choose',
    tied: [],
    winner: null,
    turn: 1,
  };
  return addTrump(refill(empty, rng), rng);
}

function win(game: RatoGame, winner: string): RatoGame {
  const given = (game.given[winner] ?? 0) + sumRatoCards(game.trumps);
  return { ...game, step: 'reveal', winner, given: { ...game.given, [winner]: given } };
}

/** Dès que tout le monde a validé : un gagnant, une égalité, ou un atout de plus. */
function settle(game: RatoGame, rng: Rng): RatoGame {
  if (game.step !== 'choose' || !game.players.every((id) => game.plays[id])) return game;
  const totals = game.players.map((id) => sumRatoCards(game.plays[id] ?? []));
  const best = Math.max(...totals);
  if (best === 0) return { ...addTrump(game, rng), plays: {}, turn: game.turn + 1 };
  const tied = game.players.filter((_, index) => totals[index] === best);
  const [first] = tied;
  return tied.length === 1 && first ? win(game, first) : { ...game, step: 'tie', tied };
}

/** Valide un choix secret. `null` si le coup est interdit. */
export function playRatoCards(
  game: RatoGame,
  player: string,
  cardIds: readonly string[],
  rng: Rng = createDefaultRng(),
): RatoGame | null {
  const hand = game.hands[player];
  if (game.step !== 'choose' || !game.players.includes(player) || !hand || game.plays[player]) {
    return null;
  }
  const pot = sumRatoCards(game.trumps);
  const cards = hand.filter((card) => cardIds.includes(card.id));
  if (cards.length !== cardIds.length || sumRatoCards(cards) > pot) return null;
  if (cards.length === 0 && !isRatoHandBlocked(hand, pot)) return null;
  return settle({ ...game, plays: { ...game.plays, [player]: cards } }, rng);
}

export function pickRatoTieWinner(game: RatoGame, winner: string): RatoGame | null {
  return game.step === 'tie' && game.tied.includes(winner) ? win(game, winner) : null;
}

/** Manche suivante : nouvel atout, on garde ses cartes non posées et on repioche jusqu'à 3. */
export function nextRatoRound(game: RatoGame, rng: Rng = createDefaultRng()): RatoGame | null {
  if (game.step !== 'reveal') return null;
  const played = Object.values(game.plays).flat();
  const isPlayed = new Set(played.map((card) => card.id));
  const hands = Object.fromEntries(
    game.players.map((id) => [id, (game.hands[id] ?? []).filter((card) => !isPlayed.has(card.id))]),
  );
  const next: RatoGame = {
    ...game,
    hands,
    discardPile: [...game.discardPile, ...played],
    plays: {},
    trumps: [],
    step: 'choose',
    tied: [],
    winner: null,
    turn: game.turn + 1,
  };
  return addTrump(refill(next, rng), rng);
}

/** On peut arriver en cours de route : cartes tout de suite, ou à la manche suivante. */
export function addRatoPlayer(
  game: RatoGame,
  player: string,
  rng: Rng = createDefaultRng(),
): RatoGame {
  const next = { ...game, players: [...game.players, player] };
  return game.step === 'choose' ? refill(next, rng) : next;
}

export function removeRatoPlayer(
  game: RatoGame,
  player: string,
  rng: Rng = createDefaultRng(),
): RatoGame {
  const { [player]: hand = [], ...hands } = game.hands;
  const { [player]: _play, ...plays } = game.plays;
  const next: RatoGame = {
    ...game,
    players: game.players.filter((id) => id !== player),
    hands,
    plays,
    discardPile: [...game.discardPile, ...hand],
    tied: game.tied.filter((id) => id !== player),
  };
  const [last] = next.tied;
  if (next.step === 'tie' && next.tied.length === 1 && last) return win(next, last);
  return next.players.length > 0 ? settle(next, rng) : next;
}
