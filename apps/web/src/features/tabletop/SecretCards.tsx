import { formatTabletopCardLabel, type TabletopCard } from '@cdi/shared/games';
import { PlayingCardView, TabletopSuitGlyph } from './PlayingCardView.js';

interface PickableHandProps {
  hand: readonly TabletopCard[];
  picked: readonly string[];
  onChange: (cardIds: readonly string[]) => void;
}

/** Main privée : on touche les cartes à poser. */
export function PickableHand({ hand, picked, onChange }: PickableHandProps) {
  return (
    <div className="flex justify-center gap-2.5">
      {hand.map((card) => {
        const isPicked = picked.includes(card.id);
        return (
          <PlayingCardView
            key={card.id}
            card={card}
            size="md"
            highlighted={isPicked}
            ariaLabel={`${formatTabletopCardLabel(card)}${isPicked ? ', choisie' : ''}`}
            onClick={() =>
              onChange(isPicked ? picked.filter((id) => id !== card.id) : [...picked, card.id])
            }
          />
        );
      })}
    </div>
  );
}

/** Petites cartes en ligne, pour comparer ce que chacun a posé. */
export function CardChips({ cards }: { cards: readonly TabletopCard[] }) {
  return cards.map((card) => (
    <span
      key={card.id}
      role="img"
      aria-label={formatTabletopCardLabel(card)}
      className={`flex h-9 min-w-10 items-center justify-center gap-0.5 rounded-[8px] border-2 border-ink-outline bg-surface-paper px-1 font-display text-[15px] font-black ${
        card.isRed ? 'text-[#A31927]' : 'text-ink-paper'
      }`}
    >
      {card.rank}
      <TabletopSuitGlyph suit={card.suit} size={12} />
    </span>
  ));
}
