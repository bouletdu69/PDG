import type { Le99Card, Le99CardSuit } from '@cdi/shared/le99-client';
import { getCardPowerHint, isRedSuit } from '@cdi/shared/le99-engine';

interface SuitGlyphProps {
  suit: Le99CardSuit;
  size?: number;
}

function SuitGlyph({ suit, size = 16 }: SuitGlyphProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      {suit === 'hearts' ? (
        <path d="M12 20.5S4 15.2 4 9.5A4.5 4.5 0 0 1 12 6.8a4.5 4.5 0 0 1 8 2.7c0 5.7-8 11-8 11Z" />
      ) : suit === 'diamonds' ? (
        <path d="M12 3l7.5 9L12 21 4.5 12 12 3Z" />
      ) : suit === 'spades' ? (
        <path d="M12 3c-2.5 3.5-7.5 6.8-7.5 11a4.2 4.2 0 0 0 6.5 3.5l-1 3.5h4l-1-3.5a4.2 4.2 0 0 0 6.5-3.5C19.5 9.8 14.5 6.5 12 3Z" />
      ) : (
        <path d="M12 3a4 4 0 0 0-3.3 6.2A4 4 0 1 0 10.6 16l-1.1 5h5l-1.1-5a4 4 0 1 0 1.9-6.8A4 4 0 0 0 12 3Z" />
      )}
    </svg>
  );
}

interface Le99CardViewProps {
  card?: Le99Card | null;
  faceDown?: boolean;
  highlighted?: boolean;
  size?: 'sm' | 'md' | 'lg';
  rotationDeg?: number;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-[82px] w-[58px] p-1.5',
  md: 'h-[104px] w-[72px] p-2',
  lg: 'h-[126px] w-[88px] p-2.5',
} as const;

export function Le99CardView({
  card,
  faceDown = false,
  highlighted = false,
  size = 'md',
  rotationDeg = 0,
  className = '',
}: Le99CardViewProps) {
  const showBack = faceDown || !card;
  const red = card ? isRedSuit(card.suit) : false;

  const baseClass = `${SIZE_CLASSES[size]} relative flex shrink-0 select-none flex-col justify-between rounded-[11px] border-[2.5px] shadow-[0_4px_0_#0e0b14] ${
    highlighted ? 'border-primary-amber ring-2 ring-primary-amber' : 'border-ink-outline'
  } ${className}`;

  if (showBack) {
    return (
      <div
        data-card-id={card?.id}
        aria-hidden="true"
        className={`${baseClass} items-center justify-center`}
        style={{
          transform: rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
          background:
            'repeating-linear-gradient(45deg, #241e35, #241e35 5px, #32294a 5px, #32294a 10px)',
        }}
      >
        <span className="font-display text-[18px] font-black tracking-[-0.02em] text-primary-amber">
          99
        </span>
      </div>
    );
  }

  return (
    <div
      data-card-id={card.id}
      className={`${baseClass} bg-surface-paper ${red ? 'text-[#A31927]' : 'text-ink-paper'}`}
      style={{
        transform: rotationDeg !== 0 ? `rotate(${rotationDeg}deg)` : undefined,
      }}
    >
      <div className="flex items-center justify-between gap-0.5 leading-none">
        <span className="font-display text-[19px] font-black tabular-nums">{card.rank}</span>
        <SuitGlyph suit={card.suit} size={size === 'sm' ? 13 : 16} />
      </div>

      <div className="flex justify-center opacity-90">
        <SuitGlyph suit={card.suit} size={size === 'lg' ? 28 : size === 'md' ? 22 : 16} />
      </div>

      <div className="flex items-center justify-center rounded-[5px] bg-ink-outline/10 px-1 py-0.5">
        <span className="font-mono text-[12px] font-bold leading-none text-ink-paper tabular-nums">
          {getCardPowerHint(card.rank)}
        </span>
      </div>
    </div>
  );
}
