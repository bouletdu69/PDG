import { RATO_GAME_SLUG, getTopScorers, type RatoRoomView } from '@cdi/shared/games';
import type { GameSessionInput } from '@cdi/shared/session-client';

/** Scores d'une partie, y compris ceux des joueurs déjà partis. */
export interface RatoTally {
  readonly roomCode: string;
  readonly startedAtMs: number;
  readonly turn: number;
  readonly you: string;
  readonly given: ReadonlyMap<string, number>;
}

export function updateRatoTally(
  tally: RatoTally | null,
  view: RatoRoomView,
  nowMs: number,
): RatoTally {
  const given = new Map(tally?.given);
  for (const player of view.players) given.set(player.id, player.given);
  return {
    roomCode: view.roomCode,
    startedAtMs: tally?.startedAtMs ?? nowMs,
    turn: view.turn,
    you: view.you,
    given,
  };
}

/** `null` tant que personne n'a distribué : la partie n'a pas vraiment commencé. */
export function buildRatoSession(tally: RatoTally, nowMs: number): GameSessionInput | null {
  const ids = [...tally.given.keys()];
  const scores = [...tally.given.values()];
  if (ids.length < 2 || scores.every((sips) => sips === 0)) return null;
  const winners = getTopScorers(scores);
  return {
    clientSessionId: `rato:${tally.roomCode}:${tally.startedAtMs}`,
    gameSlug: RATO_GAME_SLUG,
    mode: 'jouable_multi',
    difficulty: 'unique',
    status: 'terminee',
    outcome: `Tour ${tally.turn}`,
    duration_s: Math.min(86_400, Math.max(0, Math.round((nowMs - tally.startedAtMs) / 1000))),
    playerCount: Math.min(20, ids.length),
    result: winners
      ? winners.some((index) => ids[index] === tally.you)
        ? 'won'
        : 'lost'
      : undefined,
    playedAt: new Date(nowMs).toISOString(),
  };
}
