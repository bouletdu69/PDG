import { useState } from 'react';
import {
  PILE_CALL_LIMIT,
  STANDARD_SUIT_LABELS,
  answerAutobus,
  canSetDealerAce,
  clearPile,
  drawSecretDealerCard,
  formatTabletopCardLabel,
  getAutobusAnswers,
  getAutobusStage,
  getDealerChoices,
  getPileStreakGoal,
  getRemainingRankCounts,
  guessDealerCard,
  passPileTurn,
  playPileCalls,
  redealBoard,
  setDealerAce,
  STANDARD52_RANK_ORDER,
  type AutobusAnswer,
  type CardTabletopState,
  type PileCall,
} from '@cdi/shared/games';
import { CardsIcon, CheckIcon, RefreshIcon } from '../../components/Icons.js';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';
import { useNextPlayerLabel } from './CardPlayers.js';
import { PRIMARY_BTN, SECONDARY_BTN, type BoardProps } from './boardStyles.js';
import { useTapGuard } from './useTapGuard.js';

export const RED = 'bg-diff-nico text-white';
export const BLACK = 'bg-ink-outline text-white';
export const PAPER = 'bg-surface-paper text-ink-paper';

export function choiceClass(tone: string): string {
  return `cel-outline-sm cel-press inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-2 font-display text-[15px] font-black uppercase disabled:cursor-not-allowed disabled:opacity-50 ${tone}`;
}

const PILE_CALLS: ReadonlyArray<{ call: PileCall; label: string; tone: string }> = [
  { call: 'red', label: 'Rouge', tone: RED },
  { call: 'black', label: 'Noir', tone: BLACK },
  { call: 'higher', label: 'Plus', tone: PAPER },
  { call: 'lower', label: 'Moins', tone: PAPER },
];

const PILE_CALL_LABELS = new Map(PILE_CALLS.map((entry) => [entry.call, entry.label]));

export function PileCallsBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  const nextPlayer = useNextPlayerLabel(state);
  const [calls, setCalls] = useState<readonly PileCall[]>([]);
  const [shown, setShown] = useState(1);
  const pile = state.piles[0] ?? [];
  const visible = pile.slice(-Math.min(shown, pile.length));
  const isOver = Boolean(state.guessOutcome);
  const goal = getPileStreakGoal(state.difficulty);
  const remaining = state.drawPile.length + state.discardPile.length;
  const callLimit = Math.min(PILE_CALL_LIMIT, remaining);

  const validate = () => {
    update((prev) => playPileCalls(prev, calls));
    setShown(calls.length + 1);
    setCalls([]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 py-1">
        {visible.map((card, index) => (
          <PlayingCardView
            key={card.id}
            card={card}
            size={index === visible.length - 1 ? 'md' : 'xs'}
          />
        ))}
      </div>
      <p className="text-center font-mono text-[12px] font-bold text-primary-amber tabular-nums">
        Pile : {pile.length} · Série : {state.streak}/{goal}
      </p>

      {isOver ? (
        <button
          type="button"
          onClick={() =>
            guard(() => {
              setShown(1);
              update((prev) => clearPile(prev, 0));
            })
          }
          className={PRIMARY_BTN}
        >
          <RefreshIcon size={18} />
          <span>C&apos;est bu, on repart</span>
        </button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {PILE_CALLS.map((entry) => (
              <button
                key={entry.call}
                type="button"
                disabled={calls.length >= callLimit}
                onClick={() => setCalls((prev) => [...prev, entry.call])}
                className={choiceClass(entry.tone)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="flex min-h-[48px] items-center gap-2 rounded-[12px] bg-surface-night/60 px-3 py-1.5">
            <p aria-live="polite" className="flex-1 text-[14px] font-bold text-ink-light">
              {calls.length > 0
                ? calls.map((call) => PILE_CALL_LABELS.get(call)).join(', ')
                : 'Annonce une ou plusieurs cartes.'}
            </p>
            {calls.length > 0 ? (
              <button
                type="button"
                onClick={() => setCalls((prev) => prev.slice(0, -1))}
                className="min-h-[44px] cursor-pointer px-2 font-mono text-[12px] font-bold text-primary-amber uppercase"
              >
                Effacer
              </button>
            ) : null}
          </div>
          <button
            type="button"
            disabled={calls.length === 0 || calls.length > callLimit}
            onClick={() => guard(validate)}
            className={PRIMARY_BTN}
          >
            <CheckIcon size={18} />
            <span>Valider</span>
          </button>
          <button
            type="button"
            disabled={state.streak < goal}
            onClick={() =>
              guard(() => {
                setCalls([]);
                setShown(1);
                update(passPileTurn);
              })
            }
            className={SECONDARY_BTN}
          >
            Passer à {nextPlayer}
          </button>
          {remaining === 0 ? (
            <button
              type="button"
              onClick={() => {
                setCalls([]);
                setShown(1);
                update((prev) => clearPile(prev, 0));
              }}
              className={SECONDARY_BTN}
            >
              <RefreshIcon size={18} />
              <span>Vider la pile</span>
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

export const AUTOBUS_LABELS: Readonly<Record<AutobusAnswer, string>> = {
  red: 'Rouge',
  black: 'Noir',
  higher: 'Plus',
  lower: 'Moins',
  between: 'Entre',
  outside: 'Extérieur',
  hearts: STANDARD_SUIT_LABELS.hearts,
  diamonds: STANDARD_SUIT_LABELS.diamonds,
  spades: STANDARD_SUIT_LABELS.spades,
  clubs: STANDARD_SUIT_LABELS.clubs,
};

export function autobusTone(answer: AutobusAnswer): string {
  if (answer === 'red' || answer === 'hearts' || answer === 'diamonds') return RED;
  if (answer === 'black' || answer === 'spades' || answer === 'clubs') return BLACK;
  return PAPER;
}

export function AutobusBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  const nextPlayer = useNextPlayerLabel(state);
  const stage = getAutobusStage(state);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-1.5">
        {state.slots.map((slot, index) => (
          <div key={slot.id} className="flex flex-col items-center gap-1">
            <PlayingCardView
              card={slot.card}
              faceDown={!slot.faceUp}
              highlighted={index === stage}
              size="xs"
              ariaLabel={
                slot.faceUp
                  ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                  : `${slot.label} : carte cachée`
              }
            />
            <span
              className={`font-mono text-[12px] font-bold ${
                index === stage ? 'text-primary-amber' : 'text-ink-light'
              }`}
            >
              {index + 1}
            </span>
          </div>
        ))}
      </div>
      {stage === null ? (
        <button type="button" onClick={() => guard(() => update((prev) => redealBoard(prev)))} className={PRIMARY_BTN}>
          <RefreshIcon size={18} />
          <span>
            {state.guessOutcome?.kind === 'win' ? `Au tour de ${nextPlayer}` : 'Retour au palier 1'}
          </span>
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {getAutobusAnswers(state).map((answer) => (
            <button
              key={answer}
              type="button"
              onClick={() => guard(() => update((prev) => answerAutobus(prev, answer)))}
              className={choiceClass(autobusTone(answer))}
            >
              {answer === 'hearts' ||
              answer === 'diamonds' ||
              answer === 'spades' ||
              answer === 'clubs' ? (
                <TabletopSuitGlyph suit={answer} size={18} />
              ) : null}
              <span>{AUTOBUS_LABELS[answer]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DealerBoard({ state, update }: BoardProps) {
  const guard = useTapGuard(state.actionCount);
  const nextPlayer = useNextPlayerLabel(state);
  const ace = state.dealerAce ?? 'high';
  const secret = state.secretCard;
  const isOver = Boolean(secret?.revealed) || !secret?.card;
  const choices = new Set(getDealerChoices(state));
  const counts = getRemainingRankCounts(state);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center py-1">
        <PlayingCardView card={secret?.card ?? null} faceDown={!secret?.revealed} size="lg" />
      </div>
      {isOver ? (
        <button
          type="button"
          onClick={() => guard(() => update((prev) => drawSecretDealerCard(prev)))}
          className={PRIMARY_BTN}
        >
          <CardsIcon size={18} />
          <span>Au tour de {nextPlayer}</span>
        </button>
      ) : (
        <p className="text-center font-display text-[15px] font-black text-primary-amber uppercase">
          Essai {state.dealerHint ? 2 : 1} sur 2
        </p>
      )}
      {canSetDealerAce(state) ? (
        <div role="group" aria-label="Valeur de l’As" className="grid grid-cols-2 gap-2">
          {(['high', 'low'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={ace === value}
              onClick={() => update((prev) => setDealerAce(prev, value))}
              className={`cel-outline-sm cel-press min-h-[48px] cursor-pointer rounded-[12px] px-2 font-display text-[14px] font-extrabold ${
                ace === value
                  ? 'bg-primary-amber text-ink-on-amber'
                  : 'bg-surface-slate-hi text-ink-light'
              }`}
            >
              {value === 'high' ? 'As fort (14)' : 'As faible (1)'}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-center font-mono text-[12px] font-bold text-ink-light">
          As {ace === 'high' ? 'fort (14)' : 'faible (1)'}
        </p>
      )}
      <p className="font-mono text-[12px] font-bold text-ink-light uppercase">
        Restantes par valeur{state.difficulty === 'souka' ? '' : ' · dernière = fermeture ×2'}
      </p>
      <div className="grid grid-cols-5 gap-1.5">
        {STANDARD52_RANK_ORDER.map((rank) => (
          <button
            key={rank}
            type="button"
            disabled={!choices.has(rank)}
            aria-label={`Annoncer ${rank}, ${counts[rank] ?? 0} restantes`}
            onClick={() => guard(() => update((prev) => guessDealerCard(prev, rank)))}
            className="cel-outline-sm cel-press flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-[10px] bg-surface-paper font-display text-[17px] font-black text-ink-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>{rank}</span>
            <span className="font-mono text-[12px] font-bold text-ink-paper-soft tabular-nums">
              ×{counts[rank] ?? 0}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
