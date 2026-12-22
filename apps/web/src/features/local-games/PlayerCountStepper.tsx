import { MinusIcon, PlusIcon, UsersIcon } from '../../components/Icons.js';

interface PlayerCountStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (nextCount: number) => void;
}

export function PlayerCountStepper({
  value,
  min = 2,
  max = 12,
  disabled = false,
  onChange,
}: PlayerCountStepperProps) {
  return (
    <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3 py-2">
      <div className="flex items-center gap-2 text-ink-light">
        <UsersIcon size={18} className="text-primary-amber" />
        <span className="font-display text-[14px] font-extrabold tracking-[0.02em] uppercase">
          Joueurs
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label="Retirer un joueur"
          className="cel-outline-sm cel-press grid h-12 w-12 cursor-pointer place-items-center rounded-[12px] bg-surface-slate-hi text-ink-light disabled:cursor-not-allowed disabled:opacity-45"
        >
          <MinusIcon size={18} />
        </button>

        <span
          aria-live="polite"
          className="min-w-[36px] text-center font-mono text-[18px] font-bold text-primary-amber tabular-nums"
        >
          {value}
        </span>

        <button
          type="button"
          disabled={disabled || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          aria-label="Ajouter un joueur"
          className="cel-outline-sm cel-press grid h-12 w-12 cursor-pointer place-items-center rounded-[12px] bg-surface-slate-hi text-ink-light disabled:cursor-not-allowed disabled:opacity-45"
        >
          <PlusIcon size={18} />
        </button>
      </div>
    </div>
  );
}
