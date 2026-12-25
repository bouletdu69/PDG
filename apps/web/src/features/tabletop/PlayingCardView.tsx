import {
  formatTabletopCardLabel,
  type TabletopCard,
  type TabletopCardSuit,
} from '@cdi/shared/games';

interface SuitGlyphProps {
  suit: TabletopCardSuit;
  size?: number;
}

export function TabletopSuitGlyph({ suit, size = 16 }: SuitGlyphProps) {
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
      ) : suit === 'clubs' ? (
        <path d="M12 3a4 4 0 0 0-3.3 6.2A4 4 0 1 0 10.6 16l-1.1 5h5l-1.1-5a4 4 0 1 0 1.9-6.8A4 4 0 0 0 12 3Z" />
      ) : suit === 'trump' ? (
        <path d="M12 2.5l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.4l-5.6 3.1 1.3-6.2L3 9l6.3-.7L12 2.5Z" />
      ) : (
        <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" />
      )}
    </svg>
  );
}

export interface PlayingCardViewProps {
  card?: TabletopCard | null;
  faceDown?: boolean;
  alert?: boolean;
  highlighted?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-[82px] w-[60px] p-1.5',
  sm: 'h-[94px] w-[68px] p-1.5',
  md: 'h-[112px] w-[78px] p-2',
  lg: 'h-[138px] w-[96px] p-2.5',
} as const;

const RANK_SIZE_CLASSES = {
  xs: 'text-[14px]',
  sm: 'text-[16px]',
  md: 'text-[19px]',
  lg: 'text-[22px]',
} as const;

function getCardFooterTag(card: TabletopCard): string | null {
  if (card.suit === 'trump') return 'ATOUT';
  if (card.suit === 'excuse') return 'EXCUSE';
  if (card.isHead) return card.rank === 'A' ? 'AS' : 'TÊTE';
  return null;
}

export function PlayingCardView({
  card,
  faceDown = false,
  alert = false,
  highlighted = false,
  size = 'md',
  ariaLabel,
  onClick,
  className = '',
}: PlayingCardViewProps) {
  const showBack = faceDown || !card;
  const borderClass = alert
    ? 'border-diff-nico ring-2 ring-diff-nico'
    : highlighted
      ? 'border-primary-amber ring-2 ring-primary-amber'
      : 'border-ink-outline';

  const baseClass = `${SIZE_CLASSES[size]} relative flex shrink-0 select-none flex-col justify-between rounded-[11px] border-[2.5px] shadow-[0_4px_0_#0e0b14] ${borderClass} ${className}`;

  const computedLabel =
    ariaLabel ?? (showBack ? 'Carte face cachée' : formatTabletopCardLabel(card));

  const inner = showBack ? (
    <div
      aria-hidden={onClick ? true : undefined}
      role={onClick ? undefined : 'img'}
      aria-label={onClick ? undefined : computedLabel}
      className={`${baseClass} items-center justify-center`}
      style={{
        background:
          'repeating-linear-gradient(45deg, #241e35, #241e35 5px, #32294a 5px, #32294a 10px)',
      }}
    >
      <div className="flex h-[74%] w-[74%] items-center justify-center rounded-[7px] border-2 border-primary-amber/60 bg-surface-night/75">
        <svg
          width={size === 'xs' ? 18 : 22}
          height={size === 'xs' ? 18 : 22}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="text-primary-amber"
        >
          <path d="M12 3l6 9-6 9-6-9 6-9Z" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      </div>
    </div>
  ) : (
    (() => {
      const paletteClass =
        card.suit === 'trump'
          ? 'bg-primary-amber text-ink-on-amber'
          : card.suit === 'excuse'
            ? 'bg-accent-copper text-ink-on-copper'
            : card.isRed
              ? 'bg-surface-paper text-[#A31927]'
              : 'bg-surface-paper text-ink-paper';
      const footerTag = getCardFooterTag(card);
      const centerGlyphSize = size === 'lg' ? 30 : size === 'md' ? 24 : size === 'sm' ? 20 : 16;
      const topGlyphSize = size === 'xs' ? 11 : size === 'sm' ? 13 : 16;
      return (
        <div
          data-card-id={card.id}
          aria-hidden={onClick ? true : undefined}
          role={onClick ? undefined : 'img'}
          aria-label={onClick ? undefined : computedLabel}
          className={`${baseClass} ${paletteClass}`}
        >
          <div className="flex items-center justify-between gap-0.5 leading-none">
            <span className={`font-display font-black tabular-nums ${RANK_SIZE_CLASSES[size]}`}>
              {card.rank}
            </span>
            <TabletopSuitGlyph suit={card.suit} size={topGlyphSize} />
          </div>

          <div className="flex justify-center opacity-90">
            <TabletopSuitGlyph suit={card.suit} size={centerGlyphSize} />
          </div>

          {footerTag ? (
            <div className="flex items-center justify-center rounded-[5px] bg-ink-outline/12 px-1 py-0.5">
              <span className="font-mono text-[10px] font-bold leading-none tracking-[0.2px] text-ink-paper">
                {footerTag}
              </span>
            </div>
          ) : (
            <div className="flex justify-end leading-none opacity-80">
              <span className="font-display text-[12px] font-black tabular-nums">{card.rank}</span>
            </div>
          )}
        </div>
      );
    })()
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={computedLabel}
        className="cel-press inline-flex cursor-pointer border-0 bg-transparent p-0 focus-visible:rounded-[12px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-amber"
      >
        {inner}
      </button>
    );
  }

  return inner;
}
