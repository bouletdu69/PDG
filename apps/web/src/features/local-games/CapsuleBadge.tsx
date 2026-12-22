import type { CapsuleFace } from '@cdi/shared/games';

interface CapsuleBadgeProps {
  face: CapsuleFace;
  index: number;
  size?: number;
}

/**
 * Capsule de bière SVG 2D cel-shading pour Précho (zéro emoji).
 * `up` = endroit (dôme ambre lisse) · `down` = envers (intérieur ardoise cranté).
 */
export function CapsuleBadge({ face, index, size = 76 }: CapsuleBadgeProps) {
  const isUp = face === 'up';
  const ariaLabel = isUp
    ? `Capsule ${index + 1} : à l'endroit`
    : `Capsule ${index + 1} : à l'envers`;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        role="img"
        aria-label={ariaLabel}
        className="shrink-0 drop-shadow-[0_4px_0_#0e0b14]"
      >
        <circle
          cx="40"
          cy="40"
          r="34"
          fill={isUp ? '#C87624' : '#32294A'}
          stroke="#0E0B14"
          strokeWidth="4"
        />
        <circle
          cx="40"
          cy="40"
          r="27"
          fill={isUp ? '#FFB800' : '#241E35'}
          stroke="#0E0B14"
          strokeWidth="2.5"
        />
        {isUp ? (
          <>
            <path
              d="M24 30a18 18 0 0 1 26-10"
              fill="none"
              stroke="#FDF7EC"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.7"
            />
            <circle cx="40" cy="40" r="10" fill="none" stroke="#161002" strokeWidth="2.5" opacity="0.28" />
          </>
        ) : (
          <>
            <circle
              cx="40"
              cy="40"
              r="18"
              fill="#F6EDE0"
              stroke="#0E0B14"
              strokeWidth="2.5"
            />
            <circle
              cx="40"
              cy="40"
              r="12"
              fill="none"
              stroke="#484058"
              strokeWidth="2"
              strokeDasharray="4 3"
            />
          </>
        )}
      </svg>
      <span
        className={`rounded-[8px] border-2 border-ink-outline px-2 py-0.5 font-mono text-[12px] font-bold uppercase ${
          isUp ? 'bg-diff-souka text-white' : 'bg-diff-nico text-white'
        }`}
      >
        {isUp ? 'Endroit' : 'Envers'}
      </span>
    </div>
  );
}
