export type Le99Difficulty = 'souka' | 'india' | 'nico';

export type Le99CardSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Le99CardRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type Le99JackChoice = 'plus10' | 'minus10';

export type Le99Direction = 1 | -1;

export type Le99RoundPhase = 'waiting' | 'playing' | 'finished';

export interface Le99Card {
  readonly id: string;
  readonly suit: Le99CardSuit;
  readonly rank: Le99CardRank;
}

export type Le99MoveEffect =
  | 'normal'
  | 'king_70'
  | 'queen_reverse'
  | 'jack_delta'
  | 'ace_one'
  | 'exact_ten'
  | 'exceeded_99'
  | 'exact_99';

export interface Le99PublicLastMove {
  readonly playerId: string;
  readonly playerPseudo: string;
  readonly card: Le99Card;
  readonly jackChoice?: Le99JackChoice;
  readonly effect: Le99MoveEffect;
  readonly message: string;
  readonly deckRecycled: boolean;
  readonly playedAt: string;
}

export interface Le99EngineState {
  readonly difficulty: Le99Difficulty;
  readonly phase: Le99RoundPhase;
  readonly playerOrder: readonly string[];
  readonly currentTurnIndex: number;
  readonly turnId: number;
  readonly direction: Le99Direction;
  readonly currentTotal: number;
  readonly deck: readonly Le99Card[];
  readonly discard: readonly Le99Card[];
  readonly hands: Readonly<Record<string, readonly Le99Card[]>>;
  readonly topDiscard: Le99Card | null;
  readonly lastMove: Le99PublicLastMove | null;
  readonly winnerPlayerId: string | null;
}

export type Le99EngineErrorCode =
  | 'GAME_NOT_PLAYING'
  | 'NOT_ENOUGH_PLAYERS'
  | 'NOT_YOUR_TURN'
  | 'CARD_NOT_IN_HAND'
  | 'JACK_CHOICE_REQUIRED';

export type Le99EngineResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: Le99EngineErrorCode; readonly message: string };

export interface Le99PlayCardInput {
  readonly playerId: string;
  readonly playerPseudo: string;
  readonly cardId: string;
  readonly jackChoice?: Le99JackChoice;
  readonly playedAt: string;
}

export interface Le99PlayCardOutcome {
  readonly state: Le99EngineState;
  readonly move: Le99PublicLastMove;
  readonly roundFinished: boolean;
  readonly deckRecycled: boolean;
}

export interface Le99ContestPenalty {
  readonly actualTotal: number;
  readonly difficulty: Le99Difficulty;
  readonly penaltySips: number;
  readonly penaltyLabel: string;
}
