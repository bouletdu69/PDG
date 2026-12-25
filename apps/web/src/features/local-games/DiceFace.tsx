import type { DieValue } from '@cdi/shared/games';
import { useIsDiceRolling, useTumblingFace } from './diceRoll.js';

const DIE_VALUES: readonly DieValue[] = [1, 2, 3, 4, 5, 6];

interface DiceFaceProps {
  value: DieValue;
  size?: number;
  hidden?: boolean;
  accent?: boolean;
  label?: string;
  /** Dé gardé : il ne bouge pas pendant le lancer. */
  still?: boolean;
}

const PIP_POSITIONS: Readonly<Record<DieValue, ReadonlyArray<readonly [number, number]>>> = {
  1: [[32, 32]],
  2: [
    [18, 18],
    [46, 46],
  ],
  3: [
    [18, 18],
    [32, 32],
    [46, 46],
  ],
  4: [
    [18, 18],
    [46, 18],
    [18, 46],
    [46, 46],
  ],
  5: [
    [18, 18],
    [46, 18],
    [32, 32],
    [18, 46],
    [46, 46],
  ],
  6: [
    [18, 16],
    [46, 16],
    [18, 32],
    [46, 32],
    [18, 48],
    [46, 48],
  ],
};

export function DiceFace({
  value,
  size = 64,
  hidden = false,
  accent = false,
  label,
  still = false,
}: DiceFaceProps) {
  const isRolling = useIsDiceRolling() && !still;
  const face = useTumblingFace(value, DIE_VALUES, isRolling);

  if (hidden) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label={label ?? 'Dé masqué'}
        className={`dice-face shrink-0 ${isRolling ? 'dice-shake' : ''} drop-shadow-[0_4px_0_#0e0b14]`}
      >
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="14"
          fill="#241E35"
          stroke="#0E0B14"
          strokeWidth="4"
        />
        <rect
          x="10"
          y="10"
          width="44"
          height="44"
          rx="9"
          fill="none"
          stroke="#FFB800"
          strokeWidth="2.5"
          strokeDasharray="6 4"
        />
        <path
          d="M26 24a6 6 0 0 1 12 0c0 4-6 5-6 10"
          fill="none"
          stroke="#FFB800"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="32" cy="43" r="2.8" fill="#FFB800" />
      </svg>
    );
  }

  const pips = PIP_POSITIONS[face];
  const isAccent = accent && !isRolling;
  const bgColor = isAccent ? '#FFB800' : '#F6EDE0';
  const innerShade = isAccent ? '#E09D00' : '#E8DAC4';
  const pipColor = isAccent ? '#161002' : '#171320';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={isRolling ? 'Dé en train de rouler' : (label ?? `Dé face ${value}`)}
      className={`dice-face shrink-0 ${isRolling ? 'dice-tumble' : ''} drop-shadow-[0_4px_0_#0e0b14]`}
    >
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="14"
        fill={bgColor}
        stroke="#0E0B14"
        strokeWidth="4"
      />
      <rect x="7" y="45" width="50" height="12" rx="7" fill={innerShade} opacity="0.65" />
      {pips.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5.4" fill={pipColor} />
      ))}
    </svg>
  );
}
