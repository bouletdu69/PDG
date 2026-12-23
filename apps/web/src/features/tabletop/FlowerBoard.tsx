import {
  FLOWER_MAX_PLAYERS,
  FLOWER_MIN_PLAYERS,
  answerFlower,
  formatTabletopCardLabel,
  getFlowerAnswers,
  getFlowerStage,
  getFlowerTurn,
  nextFlowerPlayer,
  setFlowerPlayerCount,
  type CardTabletopState,
  type FlowerAnswer,
} from '@cdi/shared/games';
import { CardsIcon } from '../../components/Icons.js';
import { PlayerCountStepper } from '../local-games/PlayerCountStepper.js';
import { personalizeMessage, usePlayerLabel, usePlayerNames } from '../players/playerNames.js';
import { AUTOBUS_LABELS, PAPER, autobusTone, choiceClass } from './CardGuessBoards.js';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';
import { PRIMARY_BTN, type BoardProps } from './boardStyles.js';
import { useTapGuard } from './useTapGuard.js';

const WIDTH = 290;
const HEIGHT = 372;
const CENTER = { x: 145, y: 160 };
const CARD_RADIUS = 98;
const BADGE_RADIUS = 146;

const QUESTIONS: readonly string[] = [
  'Paire ou impaire ?',
  'Rouge ou noir ?',
  'Plus ou moins que la carte 2 ?',
  'Symbole déjà sur la table ou non ?',
  'Entre ou hors des cartes 3 et 4 ?',
  'Quel symbole ?',
  'Valeur déjà sur la table ou non ?',
];

function getChoice(answer: FlowerAnswer): { label: string; tone: string } {
  switch (answer) {
    case 'even':
      return { label: 'Paire', tone: PAPER };
    case 'odd':
      return { label: 'Impaire', tone: PAPER };
    case 'present':
      return { label: 'Déjà là', tone: PAPER };
    case 'absent':
      return { label: 'Pas encore', tone: PAPER };
    case 'outside':
      return { label: 'Hors', tone: PAPER };
    default:
      return { label: AUTOBUS_LABELS[answer], tone: autobusTone(answer) };
  }
}

export function FlowerScores({ state }: { state: CardTabletopState }) {
  const playerLabel = usePlayerLabel();
  const { turn, scores } = getFlowerTurn(state);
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
            {score.drunk} bues · {score.given} données
          </span>
        </li>
      ))}
    </ul>
  );
}

function pointAt(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: CENTER.x + Math.sin(rad) * radius, y: CENTER.y - Math.cos(rad) * radius };
}

/** Garde les cartes lisibles : un pétale du bas est tourné sans être à l'envers. */
function readableAngle(angle: number): number {
  const half = angle % 180;
  return half > 90 ? half - 180 : half;
}

export function FlowerBoard({ state, update }: BoardProps) {
  const playerLabel = usePlayerLabel();
  const names = usePlayerNames();
  const guard = useTapGuard(state.actionCount);
  const stage = getFlowerStage(state);
  const nextIndex = stage ?? -1;
  const answers = getFlowerAnswers(state);
  const { turn, scores } = getFlowerTurn(state);
  // Une fois les scores ouverts, on ajoute des joueurs mais on n'efface plus personne.
  const hasScores = scores.some((score) => score.drunk + score.given > 0);
  const hasStarted = state.slots.some((slot) => slot.faceUp);
  const petals = state.slots.slice(0, 6);

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-center font-display text-[18px] font-black text-ink-light">
        {stage === null ? 'Fleur terminée' : `À ${playerLabel(turn)} de jouer`}
      </p>
      <div
        className="relative left-1/2 shrink-0 -translate-x-1/2"
        style={{ width: WIDTH, height: HEIGHT }}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="absolute inset-0 h-full w-full overflow-visible"
          stroke="var(--color-ink-outline)"
          strokeWidth="3"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M139 300h12v70h-12z" fill="var(--color-diff-souka)" />
          <path d="M151 362c10-26 36-34 62-28-8 24-34 36-62 28Z" fill="var(--color-diff-souka)" />
          <path d="M139 362c-10-26-36-34-62-28 8 24 34 36 62 28Z" fill="var(--color-diff-souka)" />
          {petals.map((slot, index) => {
            const { x, y } = pointAt(index * 60, CARD_RADIUS);
            return (
              <ellipse
                key={slot.id}
                cx={x}
                cy={y}
                rx="46"
                ry="59"
                transform={`rotate(${index * 60} ${x} ${y})`}
                fill={index === nextIndex ? 'var(--color-diff-india)' : 'var(--color-diff-nico)'}
              />
            );
          })}
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r="56"
            fill={nextIndex === 6 ? 'var(--color-diff-india)' : 'var(--color-primary-amber)'}
          />
        </svg>

        {state.slots.map((slot, index) => {
          const isCenter = index === 6;
          const angle = index * 60;
          const at = isCenter ? CENTER : pointAt(angle, CARD_RADIUS);
          const badge = isCenter ? null : pointAt(angle, BADGE_RADIUS);
          return (
            <div key={slot.id}>
              <div
                className={`absolute flex ${isCenter ? 'z-[2]' : ''}`}
                style={{
                  left: at.x,
                  top: at.y,
                  transform: `translate(-50%, -50%) rotate(${isCenter ? 0 : readableAngle(angle)}deg)`,
                }}
              >
                <PlayingCardView
                  card={slot.card}
                  faceDown={!slot.faceUp}
                  highlighted={index === nextIndex}
                  size={isCenter ? 'sm' : 'xs'}
                  ariaLabel={
                    slot.faceUp
                      ? `${slot.label} : ${formatTabletopCardLabel(slot.card)}`
                      : `${slot.label} : carte cachée`
                  }
                />
              </div>
              {badge ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute z-[1] grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-ink-outline bg-surface-paper font-display text-[13px] font-black text-ink-paper"
                  style={{ left: badge.x, top: badge.y }}
                >
                  {index + 1}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <p
        role="status"
        aria-live="polite"
        className={
          state.lastMessage
            ? `rounded-[12px] border-[2.5px] border-ink-outline px-3 py-2 text-center text-[15px] font-extrabold ${
                state.guessOutcome?.kind === 'lose'
                  ? 'bg-diff-nico text-white'
                  : 'bg-surface-paper text-ink-paper'
              }`
            : 'sr-only'
        }
      >
        {state.lastMessage ? personalizeMessage(state.lastMessage, names) : ''}
      </p>

      {stage === null ? (
        <button
          type="button"
          onClick={() => guard(() => update((prev) => nextFlowerPlayer(prev)))}
          className={PRIMARY_BTN}
        >
          <CardsIcon size={18} />
          <span>Au tour de {playerLabel((turn + 1) % scores.length)}</span>
        </button>
      ) : (
        <>
          <div className="text-center">
            <p className="font-display text-[17px] font-black text-primary-amber">
              Carte {stage + 1} : {QUESTIONS[stage]}
            </p>
            {stage === 0 ? (
              <p className="font-mono text-[12px] font-bold text-ink-light">
                V = 11 · D = 12 · R = 13 · As = 14
              </p>
            ) : null}
          </div>
          <div className={`grid gap-2 ${answers.length === 4 ? 'grid-cols-4' : 'grid-cols-2'}`}>
            {answers.map((answer) => {
              const { label, tone } = getChoice(answer);
              const isSuit =
                answer === 'hearts' ||
                answer === 'diamonds' ||
                answer === 'spades' ||
                answer === 'clubs';
              return (
                <button
                  key={answer}
                  type="button"
                  aria-label={label}
                  onClick={() => guard(() => update((prev) => answerFlower(prev, answer)))}
                  className={choiceClass(tone)}
                >
                  {isSuit ? <TabletopSuitGlyph suit={answer} size={26} /> : <span>{label}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}

      {hasStarted ? null : (
        <PlayerCountStepper
          value={scores.length}
          min={hasScores ? scores.length : FLOWER_MIN_PLAYERS}
          max={FLOWER_MAX_PLAYERS}
          onChange={(count) => update((prev) => setFlowerPlayerCount(prev, count))}
        />
      )}
      <FlowerScores state={state} />
    </div>
  );
}
