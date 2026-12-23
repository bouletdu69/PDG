import {
  flipBoardSlot,
  formatTabletopCardLabel,
  redealBoard,
  type CardTabletopState,
} from '@cdi/shared/games';
import { RefreshIcon } from '../../components/Icons.js';
import { PlayingCardView } from './PlayingCardView.js';

interface FlowerBoardProps {
  state: CardTabletopState;
  update: (change: (prev: CardTabletopState) => CardTabletopState) => void;
}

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

function pointAt(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: CENTER.x + Math.sin(rad) * radius, y: CENTER.y - Math.cos(rad) * radius };
}

/** Garde les cartes lisibles : un pétale du bas est tourné sans être à l'envers. */
function readableAngle(angle: number): number {
  const half = angle % 180;
  return half > 90 ? half - 180 : half;
}

export function FlowerBoard({ state, update }: FlowerBoardProps) {
  const nextIndex = state.slots.findIndex((slot) => !slot.faceUp);
  const petals = state.slots.slice(0, 6);

  return (
    <div className="flex flex-col gap-3">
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
                      : `Retourner ${slot.label}`
                  }
                  onClick={() => update((prev) => flipBoardSlot(prev, slot.id))}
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

      <p className="text-center font-display text-[17px] font-black text-primary-amber">
        {nextIndex === -1
          ? 'Fleur terminée !'
          : `Carte ${nextIndex + 1} : ${QUESTIONS[nextIndex] ?? ''}`}
      </p>

      <button
        type="button"
        onClick={() => update((prev) => redealBoard(prev))}
        className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black text-ink-on-amber uppercase"
      >
        <RefreshIcon size={18} />
        <span>Nouvelle fleur</span>
      </button>
    </div>
  );
}
