import { PlayIcon } from '../../components/Icons.js';
import { LOCAL_GAME_CTA_LABEL } from './localGameRegistry.js';

interface LocalGameCtaProps {
  onLaunch: () => void;
}

export function LocalGameCta({ onLaunch }: LocalGameCtaProps) {
  return (
    <button
      type="button"
      onClick={onLaunch}
      className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
    >
      <PlayIcon size={18} />
      <span>{LOCAL_GAME_CTA_LABEL}</span>
    </button>
  );
}
