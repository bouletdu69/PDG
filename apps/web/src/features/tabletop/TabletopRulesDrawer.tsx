import { useState } from 'react';
import {
  getVariantLabel,
  getVariantShortLabel,
  type DifficultyLevel,
  type GameEntry,
} from '@cdi/shared/catalog';
import { FileTextIcon } from '../../components/Icons.js';

interface TabletopRulesDrawerProps {
  game: GameEntry;
  selectedDifficulty: DifficultyLevel;
  onDifficultyChange: (next: DifficultyLevel) => void;
}

const VARIANT_ACTIVE_CLASS: Readonly<Record<DifficultyLevel, string>> = {
  souka: 'bg-diff-souka text-white border-ink-light',
  india: 'bg-diff-india text-ink-on-amber border-ink-light',
  nico: 'bg-diff-nico text-white border-ink-light',
  unique: 'bg-surface-slate-hi text-ink-light border-ink-light',
};

export function TabletopRulesDrawer({
  game,
  selectedDifficulty,
  onDifficultyChange,
}: TabletopRulesDrawerProps) {
  const [open, setOpen] = useState(false);
  const activeVariant =
    game.variants.find((v) => v.level === selectedDifficulty) ?? game.variants[0] ?? null;

  return (
    <div className="cel-outline-sm rounded-[14px] bg-surface-slate p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {game.variants.length > 1 ? (
          <div
            role="group"
            aria-label="Variante de jeu"
            className="flex flex-wrap items-center gap-1.5"
          >
            {game.variants.map((variant) => {
              const isActive = activeVariant?.level === variant.level;
              return (
                <button
                  key={variant.level}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onDifficultyChange(variant.level)}
                  className={`cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] px-2.5 font-display text-[12px] font-black tracking-[0.02em] uppercase ${
                    isActive
                      ? VARIANT_ACTIVE_CLASS[variant.level]
                      : 'border-ink-outline bg-surface-night text-ink-muted'
                  }`}
                >
                  {getVariantShortLabel(variant.level)}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold text-primary-amber uppercase">
            Règle unique
          </span>
        )}

        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-surface-slate-hi px-3 font-display text-[12px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <FileTextIcon size={15} />
          <span>{open ? 'Masquer' : 'Règles'}</span>
        </button>
      </div>

      {open && activeVariant ? (
        <div className="mt-2.5 rounded-[12px] border-2 border-ink-outline bg-surface-night p-3">
          <p className="font-display text-[14px] font-black text-primary-amber uppercase">
            {getVariantLabel(activeVariant.level)}
          </p>
          <p className="mt-1 text-[14px] font-semibold leading-[1.38] text-ink-light">
            {activeVariant.summary}
          </p>
          <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[14px] font-medium leading-[1.42] text-ink-muted">
            {activeVariant.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
