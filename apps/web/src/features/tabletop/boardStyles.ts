import type { CardTabletopState } from '@cdi/shared/games';

export interface BoardProps {
  state: CardTabletopState;
  update: (next: (prev: CardTabletopState) => CardTabletopState) => void;
}

export const PRIMARY_BTN =
  'cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-50';
export const SECONDARY_BTN =
  'cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold text-ink-light uppercase disabled:cursor-not-allowed disabled:opacity-50';
