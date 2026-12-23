import type { GameEntry } from '@cdi/shared/catalog';
import {
  CARD_MAX_PLAYERS,
  getCardPlayers,
  setCardPlayerCount,
  type CardTabletopState,
} from '@cdi/shared/games';
import { PlayerCountStepper } from '../local-games/PlayerCountStepper.js';
import { usePlayerLabel } from '../players/playerNames.js';
import type { BoardProps } from './boardStyles.js';

export function useNextPlayerLabel(state: CardTabletopState): string {
  const { turn, scores } = getCardPlayers(state);
  return usePlayerLabel()((turn + 1) % scores.length);
}

export function CardTurnTitle({ state }: { state: CardTabletopState }) {
  const playerLabel = usePlayerLabel();
  return (
    <p className="mb-2.5 text-center font-display text-[18px] font-black text-ink-light">
      À {playerLabel(getCardPlayers(state).turn)} de jouer
    </p>
  );
}

export function CardScores({ state }: { state: CardTabletopState }) {
  const playerLabel = usePlayerLabel();
  const { turn, scores } = getCardPlayers(state);
  return (
    <ul
      aria-label="Gorgées de la partie"
      className="m-0 flex w-full list-none flex-col gap-1 rounded-[12px] bg-surface-night/60 p-2 text-left"
    >
      {scores.map((score, index) => (
        <li
          key={index}
          className={`flex items-center justify-between gap-2 rounded-[8px] px-2 py-1 ${
            index === turn && state.phase === 'playing' ? 'bg-surface-slate-hi' : ''
          }`}
        >
          <span className="truncate font-display text-[14px] font-extrabold text-ink-light">
            {playerLabel(index)}
          </span>
          <span className="shrink-0 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
            {score.drunk} bues
            {score.given > 0 || state.layout === 'flower' || state.layout === 'secret_draw'
              ? ` · ${score.given} données`
              : ''}
            {score.culSecs ? ` · ${score.culSecs} cul sec` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Dès le premier coup, on ajoute des joueurs mais on n'en retire plus : le tour resterait bancal. */
export function CardPlayersPanel({ game, state, update }: BoardProps & { game: GameEntry }) {
  const count = getCardPlayers(state).scores.length;
  return (
    <div className="flex flex-col gap-2.5">
      <PlayerCountStepper
        value={count}
        min={state.actionCount > 0 ? count : game.minPlayers}
        max={Math.min(CARD_MAX_PLAYERS, game.maxPlayers)}
        onChange={(next) => update((prev) => setCardPlayerCount(prev, next))}
      />
      <CardScores state={state} />
    </div>
  );
}
