import {
  getTabletopCtaLabel,
  getTabletopKind,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import { CardsIcon, DiceIcon } from '../../components/Icons.js';

export interface TabletopGameCtaProps {
  slug: TabletopGameSlug;
  onLaunch: () => void;
}

export function TabletopGameCta({ slug, onLaunch }: TabletopGameCtaProps) {
  const kind = getTabletopKind(slug);
  const label = getTabletopCtaLabel(slug);

  return (
    <button
      type="button"
      onClick={onLaunch}
      className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
    >
      {kind === 'dice' ? <DiceIcon size={19} /> : <CardsIcon size={19} />}
      <span>{label}</span>
    </button>
  );
}
