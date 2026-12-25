import { useEffect, useState } from 'react';
import type { GameEntry } from '@cdi/shared/catalog';
import {
  PYRAMID_CARDS,
  PYRAMID_MAX_PLAYERS,
  STANDARD_SUIT_LABELS,
  attackPyramid,
  callPyramidBluff,
  canSetPyramidPlayerCount,
  createDrunkPyramidState,
  defendPyramid,
  formatTabletopCardLabel,
  getPyramidFloor,
  getPyramidHalf,
  giveUpPyramid,
  nextPyramidDuel,
  pickPyramidAttacker,
  revealPyramidDuel,
  setPyramidPlayerCount,
  type DrunkPyramidState,
  type LocalGameFinishSummary,
  type TabletopCard,
  getLeastDrinkers,
} from '@cdi/shared/games';
import { CardsIcon, CheckIcon, EyeIcon } from '../../components/Icons.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PRIMARY_BTN, SECONDARY_BTN } from './boardStyles.js';
import { CardTableFrame } from './CardTableFrame.js';
import { PlayingCardView } from './PlayingCardView.js';
import { CardChips, PickableHand } from './SecretCards.js';
import {
  isValidDrunkPyramidState,
  readTabletopGameState,
  saveTabletopGameState,
} from './tabletopPersistence.js';
import { useTapGuard } from './useTapGuard.js';

export interface DrunkPyramidViewProps {
  game: GameEntry;
  initialState?: DrunkPyramidState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

type Move = (change: (prev: DrunkPyramidState) => DrunkPyramidState) => void;

function sips(count: number): string {
  return `${count} gorgée${count > 1 ? 's' : ''}`;
}

/** Pyramide miniature : les cartes passées sont retournées, la carte en jeu est entourée. */
function MiniPyramid({ state }: { state: DrunkPyramidState }) {
  const rows = [
    [9],
    [7, 8],
    [4, 5, 6],
    [0, 1, 2, 3],
  ];
  return (
    <div role="group" aria-label="Pyramide" className="flex flex-col items-center gap-1">
      {rows.map((row) => (
        <div key={row[0]} className="flex gap-1">
          {row.map((index) => {
            const card = state.pyramid[index];
            const isUp = index <= state.current;
            const ring = index === state.current ? 'border-primary-amber' : 'border-ink-outline';
            return (
              <span
                key={index}
                className={`grid h-8 w-8 place-items-center rounded-[7px] border-2 font-display text-[13px] font-black ${ring} ${
                  isUp && card
                    ? `bg-surface-paper ${card.isRed ? 'text-[#A31927]' : 'text-ink-paper'}`
                    : 'bg-surface-slate-hi text-ink-light'
                }`}
              >
                {isUp && card ? card.rank : getPyramidFloor(index)}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function AttackPanel({ state, move }: { state: DrunkPyramidState; move: Move }) {
  const playerLabel = usePlayerLabel();
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  return (
    <>
      <PickableHand hand={state.hands[state.attacker] ?? []} picked={picked} onChange={setPicked} />
      <p className="text-center text-[14px] font-bold text-ink-light">
        Touche 1 à 3 cartes, puis ta cible. Tu peux bluffer.
      </p>
      <div role="group" aria-label="Cible" className="grid grid-cols-2 gap-2">
        {state.scores.map((_, player) =>
          player === state.attacker ? null : (
            <button
              key={player}
              type="button"
              aria-pressed={target === player}
              onClick={() => setTarget(player)}
              className={`cel-press min-h-[48px] cursor-pointer truncate rounded-[10px] border-[2.5px] px-2 font-display text-[15px] font-extrabold ${
                target === player
                  ? 'border-ink-light bg-primary-amber text-ink-on-amber'
                  : 'border-ink-outline bg-surface-night text-ink-light'
              }`}
            >
              {playerLabel(player)}
            </button>
          ),
        )}
      </div>
      <button
        type="button"
        disabled={picked.length === 0 || target === null}
        onClick={() => {
          if (target !== null) move((prev) => attackPyramid(prev, target, picked));
        }}
        className={PRIMARY_BTN}
      >
        <CheckIcon size={18} />
        <span>Attaquer</span>
      </button>
    </>
  );
}

function DefensePanel({ state, move }: { state: DrunkPyramidState; move: Move }) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const floor = getPyramidFloor(state.current);
  return (
    <>
      <PickableHand
        hand={state.hands[state.defender ?? 0] ?? []}
        picked={picked}
        onChange={setPicked}
      />
      <button
        type="button"
        disabled={picked.length === 0}
        onClick={() => move((prev) => defendPyramid(prev, picked))}
        className={PRIMARY_BTN}
      >
        <CheckIcon size={18} />
        <span>Me défendre</span>
      </button>
      <button type="button" onClick={() => move(callPyramidBluff)} className={SECONDARY_BTN}>
        Bluff !
      </button>
      <p className="text-center text-[14px] font-bold text-ink-light">
        Si tu as tort, tu bois le double ({sips(floor * 2)}).
      </p>
      <button type="button" onClick={() => move(giveUpPyramid)} className={SECONDARY_BTN}>
        Je te crois, je me couche ({sips(getPyramidHalf(floor))})
      </button>
    </>
  );
}

function PlayedRow({ label, cards }: { label: string; cards: readonly TabletopCard[] }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-[12px] bg-surface-night/60 px-2.5 py-2">
      <span className="min-w-0 truncate font-display text-[15px] font-extrabold text-ink-light">
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <CardChips cards={cards} />
      </span>
    </div>
  );
}

export function DrunkPyramidView({
  game,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: DrunkPyramidViewProps) {
  const [state, setState] = useState<DrunkPyramidState>(
    () =>
      initialState ??
      readTabletopGameState('pyramide-de-l-ivresse', isValidDrunkPyramidState) ??
      createDrunkPyramidState(Math.min(PYRAMID_MAX_PLAYERS, getDefaultPlayerCount(3))),
  );
  // Jamais enregistré : après un rechargement, la main est de nouveau cachée.
  const [openMove, setOpenMove] = useState<number | null>(null);
  const playerLabel = usePlayerLabel();
  const isOpen = openMove === state.moveCount;
  const guard = useTapGuard(state.moveCount * 2 + (isOpen ? 1 : 0));
  const move: Move = (change) => guard(() => setState(change));

  useEffect(() => {
    if (initialState !== undefined && state === initialState) return;
    saveTabletopGameState('pyramide-de-l-ivresse', state);
  }, [state, initialState]);

  const { step, attacker, defender, nextAttacker } = state;
  const count = state.scores.length;
  const card = state.pyramid[state.current];
  const floor = getPyramidFloor(state.current);
  const attackerName = playerLabel(attacker);
  const defenderName = playerLabel(defender ?? 0);
  const holder = step === 'attack' ? attacker : step === 'defend' ? defender : null;
  const isLast = state.current >= PYRAMID_CARDS - 1;

  const getTitle = (): string => {
    if (holder !== null) {
      if (!isOpen) return `Passe le téléphone à ${playerLabel(holder)}`;
      return step === 'attack' ? `${attackerName} attaque` : `${defenderName} se défend`;
    }
    if (step === 'confirm') return `À ${attackerName} de décider`;
    return step === 'role' ? 'Égalité parfaite !' : 'Résultat';
  };

  return (
    <CardTableFrame
      game={game}
      difficulty="unique"
      onDifficultyChange={() => {}}
      isFinished={state.phase === 'finished'}
      title={getTitle()}
      turn={holder ?? (step === 'confirm' ? attacker : nextAttacker)}
      verdict={state.verdict}
      isBadNews
      scores={state.scores}
      showGiven={false}
      playerRange={
        !isOpen && canSetPyramidPlayerCount(state, count)
          ? { min: state.moveCount === 0 ? game.minPlayers : count, max: PYRAMID_MAX_PLAYERS }
          : null
      }
      onPlayerCountChange={(next) => setState((prev) => setPyramidPlayerCount(prev, next))}
      onRestart={() => {
        setOpenMove(null);
        setState(createDrunkPyramidState(count));
        onRestart?.();
      }}
      onFinish={() => {
        setState((prev) => ({ ...prev, phase: 'finished' }));
        onFinishSummary?.({
          difficulty: 'unique',
          status: 'terminee',
          outcome: `${state.scores.reduce((sum, score) => sum + score.drunk, 0)} gorgées bues`,
          playerCount: count,
          winners: getLeastDrinkers(state.scores),
        });
      }}
      onRequestExit={onRequestExit}
    >
      <div className="flex items-center justify-center gap-4">
        {isOpen ? null : <MiniPyramid state={state} />}
        {card ? (
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCardView
              card={card}
              size={isOpen ? 'xs' : 'md'}
              ariaLabel={`Carte dévoilée : ${formatTabletopCardLabel(card)}`}
            />
            <p className="text-center text-[14px] font-extrabold text-primary-amber">
              Il faut du {STANDARD_SUIT_LABELS[card.suit]} · {sips(floor)}
            </p>
          </div>
        ) : null}
      </div>

      {step === 'defend' ? (
        <p className="text-center text-[15px] font-bold text-ink-light">
          {attackerName} attaque avec {state.attack.length} carte{state.attack.length > 1 ? 's' : ''}{' '}
          cachée{state.attack.length > 1 ? 's' : ''}.
        </p>
      ) : null}

      {holder !== null && !isOpen ? (
        <button
          type="button"
          onClick={() => guard(() => setOpenMove(state.moveCount))}
          className={PRIMARY_BTN}
        >
          <EyeIcon size={18} />
          <span>Je suis {playerLabel(holder)}, voir mes cartes</span>
        </button>
      ) : null}
      {isOpen && step === 'attack' ? (
        <AttackPanel key={state.moveCount} state={state} move={move} />
      ) : null}
      {isOpen && step === 'defend' ? (
        <DefensePanel key={state.moveCount} state={state} move={move} />
      ) : null}

      {step === 'confirm' ? (
        <>
          <p className="text-center text-[15px] font-bold text-ink-light">
            {defenderName} se défend avec {state.defense.length} carte
            {state.defense.length > 1 ? 's' : ''}.
          </p>
          <button type="button" onClick={() => move(revealPyramidDuel)} className={PRIMARY_BTN}>
            <CardsIcon size={18} />
            <span>Retourner les cartes</span>
          </button>
          <button type="button" onClick={() => move(giveUpPyramid)} className={SECONDARY_BTN}>
            Je me désiste ({sips(getPyramidHalf(floor))})
          </button>
        </>
      ) : null}

      {(step === 'reveal' || step === 'role') && state.shown !== 'none' ? (
        <div className="flex flex-col gap-2">
          <PlayedRow label={attackerName} cards={state.attack} />
          {state.shown === 'both' ? <PlayedRow label={defenderName} cards={state.defense} /> : null}
        </div>
      ) : null}

      {step === 'role' && defender !== null ? (
        <>
          <p className="text-center font-display text-[15px] font-black text-primary-amber">
            Départagez-vous au shifumi : qui attaque ensuite ?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[attacker, defender].map((player) => (
              <button
                key={player}
                type="button"
                onClick={() => move((prev) => pickPyramidAttacker(prev, player))}
                className={SECONDARY_BTN}
              >
                {playerLabel(player)}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === 'reveal' && nextAttacker !== null ? (
        <button
          type="button"
          onClick={() => move((prev) => nextPyramidDuel(prev))}
          className={PRIMARY_BTN}
        >
          <CardsIcon size={18} />
          <span>
            {isLast ? 'Nouvelle pyramide' : `Suite : ${playerLabel(nextAttacker)} attaque`}
          </span>
        </button>
      ) : null}
    </CardTableFrame>
  );
}
