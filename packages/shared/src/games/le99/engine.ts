import type {
  Le99Card,
  Le99CardRank,
  Le99CardSuit,
  Le99ContestPenalty,
  Le99Difficulty,
  Le99Direction,
  Le99EngineResult,
  Le99EngineState,
  Le99JackChoice,
  Le99MoveEffect,
  Le99PlayCardInput,
  Le99PlayCardOutcome,
  Le99PublicLastMove,
} from './types.js';

export const LE99_HAND_SIZE = 4;
export const LE99_MIN_PLAYERS = 2;
export const LE99_MAX_PLAYERS = 10;
export const LE99_TARGET_TOTAL = 99;
export const LE99_KING_TOTAL = 70;

export const LE99_SUITS: readonly Le99CardSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const LE99_RANKS: readonly Le99CardRank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

export type RngFn = () => number;

export function createDeck(): Le99Card[] {
  const deck: Le99Card[] = [];
  for (const suit of LE99_SUITS) {
    for (const rank of LE99_RANKS) {
      deck.push({ id: `${rank}_${suit}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleCards<T>(cards: readonly T[], rng: RngFn = Math.random): T[] {
  const copy = cards.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = current;
    }
  }
  return copy;
}

export function getCardRankLabel(rank: Le99CardRank): string {
  switch (rank) {
    case 'A':
      return 'As';
    case 'J':
      return 'Valet';
    case 'Q':
      return 'Dame';
    case 'K':
      return 'Roi';
    default:
      return rank;
  }
}

export function getCardSuitSymbol(suit: Le99CardSuit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
  }
}

export function isRedSuit(suit: Le99CardSuit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function getCardPowerHint(rank: Le99CardRank): string {
  switch (rank) {
    case 'K':
      return '=70';
    case 'Q':
      return 'SENS';
    case 'J':
      return '±10';
    case 'A':
      return '+1';
    default:
      return `+${rank}`;
  }
}

export function createInitialRoundState(
  playerIds: readonly string[],
  difficulty: Le99Difficulty,
  rng: RngFn = Math.random,
): Le99EngineResult<Le99EngineState> {
  if (playerIds.length < LE99_MIN_PLAYERS || playerIds.length > LE99_MAX_PLAYERS) {
    return {
      ok: false,
      code: 'NOT_ENOUGH_PLAYERS',
      message: `Il faut entre ${LE99_MIN_PLAYERS} et ${LE99_MAX_PLAYERS} joueurs pour lancer Le 99.`,
    };
  }

  const shuffled = shuffleCards(createDeck(), rng);
  const hands: Record<string, Le99Card[]> = {};
  let cursor = 0;

  for (const playerId of playerIds) {
    hands[playerId] = [];
  }

  for (let round = 0; round < LE99_HAND_SIZE; round += 1) {
    for (const playerId of playerIds) {
      const card = shuffled[cursor];
      cursor += 1;
      if (card) {
        hands[playerId]?.push(card);
      }
    }
  }

  return {
    ok: true,
    value: {
      difficulty,
      phase: 'playing',
      playerOrder: playerIds.slice(),
      currentTurnIndex: 0,
      turnId: 1,
      direction: 1,
      currentTotal: 0,
      deck: shuffled.slice(cursor),
      discard: [],
      hands,
      topDiscard: null,
      lastMove: null,
      winnerPlayerId: null,
    },
  };
}

export function getCurrentPlayerId(state: Le99EngineState): string | null {
  if (state.phase !== 'playing' || state.playerOrder.length === 0) {
    return null;
  }
  const index = ((state.currentTurnIndex % state.playerOrder.length) + state.playerOrder.length) % state.playerOrder.length;
  return state.playerOrder[index] ?? null;
}

export function getNextTurnIndex(
  playerCount: number,
  currentIndex: number,
  direction: Le99Direction,
  cardRank: Le99CardRank,
): number {
  if (playerCount <= 0) {
    return 0;
  }
  // Dame inverse le sens sans changer le total : à 2 joueurs, le même joueur rejoue.
  if (cardRank === 'Q' && playerCount === 2) {
    return ((currentIndex % playerCount) + playerCount) % playerCount;
  }
  return (((currentIndex + direction) % playerCount) + playerCount) % playerCount;
}

function buildPublicMoveMessage(
  card: Le99Card,
  effect: Le99MoveEffect,
  difficulty: Le99Difficulty,
  jackChoice?: Le99JackChoice,
): string {
  // OQ-3: ne jamais inclure le total cumulé numérique dans le message public.
  switch (effect) {
    case 'exact_99':
      return '99 atteint ! Tous les autres boivent cul sec.';
    case 'exceeded_99':
      return 'Dépassement de 99 ! Cul sec et retour à zéro.';
    case 'king_70':
      return 'Roi posé : 70';
    case 'queen_reverse':
      return 'Dame : changement de sens';
    case 'exact_ten': {
      const cardPart =
        card.rank === 'J'
          ? `Valet : ${jackChoice === 'minus10' ? '-10' : '+10'}`
          : card.rank === 'A'
            ? 'As : +1'
            : `${card.rank} posé`;
      const tenRule =
        difficulty === 'nico'
          ? 'Dizaine pile ! Distribue un cul sec.'
          : 'Dizaine pile ! Les autres boivent.';
      return `${cardPart} — ${tenRule}`;
    }
    case 'jack_delta':
      return `Valet : ${jackChoice === 'minus10' ? '-10' : '+10'}`;
    case 'ace_one':
      return 'As posé : +1';
    case 'normal':
      return `${getCardRankLabel(card.rank)} posé : +${card.rank}`;
  }
}

function resolveCardTransition(
  currentTotal: number,
  direction: Le99Direction,
  card: Le99Card,
  difficulty: Le99Difficulty,
  jackChoice?: Le99JackChoice,
): Le99EngineResult<{
  readonly nextTotal: number;
  readonly nextDirection: Le99Direction;
  readonly effect: Le99MoveEffect;
  readonly roundFinished: boolean;
}> {
  let nextTotal = currentTotal;
  let nextDirection: Le99Direction = direction;
  let baseEffect: Le99MoveEffect = 'normal';

  if (card.rank === 'K') {
    nextTotal = LE99_KING_TOTAL;
    baseEffect = 'king_70';
  } else if (card.rank === 'Q') {
    nextDirection = direction === 1 ? -1 : 1;
    baseEffect = 'queen_reverse';
    return {
      ok: true,
      value: {
        nextTotal: currentTotal,
        nextDirection,
        effect: baseEffect,
        roundFinished: false,
      },
    };
  } else if (card.rank === 'J') {
    if (jackChoice !== 'plus10' && jackChoice !== 'minus10') {
      return {
        ok: false,
        code: 'JACK_CHOICE_REQUIRED',
        message: 'Choisis +10 ou -10 pour jouer un Valet.',
      };
    }
    nextTotal = Math.max(0, currentTotal + (jackChoice === 'plus10' ? 10 : -10));
    baseEffect = 'jack_delta';
  } else if (card.rank === 'A') {
    nextTotal = currentTotal + 1;
    baseEffect = 'ace_one';
  } else {
    nextTotal = currentTotal + Number.parseInt(card.rank, 10);
    baseEffect = 'normal';
  }

  if (nextTotal < 0) {
    nextTotal = 0;
  }

  if (nextTotal === LE99_TARGET_TOTAL) {
    return {
      ok: true,
      value: {
        nextTotal,
        nextDirection,
        effect: 'exact_99',
        roundFinished: true,
      },
    };
  }

  if (nextTotal > LE99_TARGET_TOTAL) {
    return {
      ok: true,
      value: {
        nextTotal: 0,
        nextDirection,
        effect: 'exceeded_99',
        roundFinished: false,
      },
    };
  }

  // Roi = 70 conserve son message dédié "Roi posé : 70", mais on évite de fuiter les dizaines.
  if (card.rank === 'K') {
    return {
      ok: true,
      value: {
        nextTotal,
        nextDirection,
        effect: 'king_70',
        roundFinished: false,
      },
    };
  }

  if (nextTotal > 0 && nextTotal % 10 === 0) {
    void difficulty;
    return {
      ok: true,
      value: {
        nextTotal,
        nextDirection,
        effect: 'exact_ten',
        roundFinished: false,
      },
    };
  }

  return {
    ok: true,
    value: {
      nextTotal,
      nextDirection,
      effect: baseEffect,
      roundFinished: false,
    },
  };
}

export function playCard(
  state: Le99EngineState,
  input: Le99PlayCardInput,
  rng: RngFn = Math.random,
): Le99EngineResult<Le99PlayCardOutcome> {
  if (state.phase !== 'playing') {
    return {
      ok: false,
      code: 'GAME_NOT_PLAYING',
      message: "La manche n'est pas en cours.",
    };
  }

  const activePlayerId = getCurrentPlayerId(state);
  if (activePlayerId !== input.playerId) {
    return {
      ok: false,
      code: 'NOT_YOUR_TURN',
      message: "Ce n'est pas encore ton tour.",
    };
  }

  const currentHand = state.hands[input.playerId] ?? [];
  const cardIndex = currentHand.findIndex((card) => card.id === input.cardId);
  if (cardIndex === -1) {
    return {
      ok: false,
      code: 'CARD_NOT_IN_HAND',
      message: "Cette carte n'est pas dans ta main.",
    };
  }

  const playedCard = currentHand[cardIndex];
  if (!playedCard) {
    return {
      ok: false,
      code: 'CARD_NOT_IN_HAND',
      message: "Cette carte n'est pas dans ta main.",
    };
  }

  const transition = resolveCardTransition(
    state.currentTotal,
    state.direction,
    playedCard,
    state.difficulty,
    input.jackChoice,
  );
  if (!transition.ok) {
    return transition;
  }

  const remainingHand = currentHand.filter((_card, index) => index !== cardIndex);
  let nextDeck = state.deck.slice();
  let nextDiscard = [...state.discard, playedCard];
  let deckRecycled = false;

  // Pioche automatique (et recyclage défausse hors dernière carte posée si pioche vide).
  if (!transition.value.roundFinished) {
    if (nextDeck.length === 0 && nextDiscard.length > 1) {
      const recyclable = nextDiscard.slice(0, nextDiscard.length - 1);
      const topCard = nextDiscard[nextDiscard.length - 1];
      nextDeck = shuffleCards(recyclable, rng);
      nextDiscard = topCard ? [topCard] : [];
      deckRecycled = true;
    }

    const drawnCard = nextDeck.shift();
    if (drawnCard) {
      remainingHand.push(drawnCard);
    }
  }

  const nextHands: Record<string, readonly Le99Card[]> = {
    ...state.hands,
    [input.playerId]: remainingHand,
  };

  const nextTurnIndex = transition.value.roundFinished
    ? state.currentTurnIndex
    : getNextTurnIndex(
        state.playerOrder.length,
        state.currentTurnIndex,
        transition.value.nextDirection,
        playedCard.rank,
      );

  const move: Le99PublicLastMove = {
    playerId: input.playerId,
    playerPseudo: input.playerPseudo,
    card: playedCard,
    ...(playedCard.rank === 'J' && input.jackChoice ? { jackChoice: input.jackChoice } : {}),
    effect: transition.value.effect,
    message: buildPublicMoveMessage(
      playedCard,
      transition.value.effect,
      state.difficulty,
      playedCard.rank === 'J' ? input.jackChoice : undefined,
    ),
    deckRecycled,
    playedAt: input.playedAt,
  };

  const nextState: Le99EngineState = {
    difficulty: state.difficulty,
    phase: transition.value.roundFinished ? 'finished' : 'playing',
    playerOrder: state.playerOrder,
    currentTurnIndex: nextTurnIndex,
    turnId: state.turnId + 1,
    direction: transition.value.nextDirection,
    currentTotal: transition.value.nextTotal,
    deck: nextDeck,
    discard: nextDiscard,
    hands: nextHands,
    topDiscard: playedCard,
    lastMove: move,
    winnerPlayerId: transition.value.roundFinished ? input.playerId : null,
  };

  return {
    ok: true,
    value: {
      state: nextState,
      move,
      roundFinished: transition.value.roundFinished,
      deckRecycled,
    },
  };
}

export function computeContestPenalty(
  actualTotal: number,
  difficulty: Le99Difficulty,
): Le99ContestPenalty {
  const safeTotal = Math.max(0, Math.min(LE99_TARGET_TOTAL, Math.floor(actualTotal)));
  if (difficulty === 'souka') {
    return {
      actualTotal: safeTotal,
      difficulty,
      penaltySips: 3,
      penaltyLabel: 'Erreur de calcul : 3 gorgées',
    };
  }
  if (safeTotal === 0) {
    return {
      actualTotal: 0,
      difficulty,
      penaltySips: 0,
      penaltyLabel: 'Total à 0 : aucune pénalité (dizaine)',
    };
  }
  const ten = Math.max(1, Math.floor(safeTotal / 10));
  return {
    actualTotal: safeTotal,
    difficulty,
    penaltySips: ten,
    penaltyLabel: `Erreur de calcul : ${ten} gorgée${ten > 1 ? 's' : ''} (dizaine)`,
  };
}

/**
 * Retire un joueur de l'ordre de jeu en remettant ses cartes sous la pioche (`AD-6`).
 * Utilisable immédiatement pour le départ volontaire en 4.1 et l'expiration de grâce en 4.2.
 */
export function removePlayerFromRound(
  state: Le99EngineState,
  playerId: string,
): Le99EngineState {
  const removeIndex = state.playerOrder.indexOf(playerId);
  if (removeIndex === -1) {
    return state;
  }

  const nextOrder = state.playerOrder.filter((id) => id !== playerId);
  const removedHand = state.hands[playerId] ?? [];
  const nextHands: Record<string, readonly Le99Card[]> = {};
  for (const [id, hand] of Object.entries(state.hands)) {
    if (id !== playerId) {
      nextHands[id] = hand;
    }
  }
  const nextDeck = [...state.deck, ...removedHand];

  let nextTurnIndex = state.currentTurnIndex;
  if (nextOrder.length === 0) {
    nextTurnIndex = 0;
  } else if (removeIndex < state.currentTurnIndex) {
    nextTurnIndex = state.currentTurnIndex - 1;
  } else if (removeIndex === state.currentTurnIndex) {
    nextTurnIndex =
      state.direction === -1
        ? (((state.currentTurnIndex - 1) % nextOrder.length) + nextOrder.length) % nextOrder.length
        : state.currentTurnIndex % nextOrder.length;
  }

  const nextPhase =
    state.phase === 'playing' && nextOrder.length < LE99_MIN_PLAYERS ? 'finished' : state.phase;

  return {
    ...state,
    phase: nextPhase,
    playerOrder: nextOrder,
    currentTurnIndex: nextTurnIndex,
    turnId: removeIndex === state.currentTurnIndex && state.phase === 'playing' ? state.turnId + 1 : state.turnId,
    deck: nextDeck,
    hands: nextHands,
    winnerPlayerId:
      nextPhase === 'finished' && state.phase === 'playing'
        ? (nextOrder[0] ?? state.winnerPlayerId)
        : state.winnerPlayerId,
  };
}

/**
 * Passe le tour courant (préparé pour le secours hôte `25 s` de `4.2`).
 */
export function skipCurrentTurn(state: Le99EngineState): Le99EngineState {
  if (state.phase !== 'playing' || state.playerOrder.length === 0) {
    return state;
  }
  const nextIndex =
    (((state.currentTurnIndex + state.direction) % state.playerOrder.length) +
      state.playerOrder.length) %
    state.playerOrder.length;
  return {
    ...state,
    currentTurnIndex: nextIndex,
    turnId: state.turnId + 1,
  };
}
