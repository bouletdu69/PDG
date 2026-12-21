import { RefreshIcon } from '../../components/Icons.js';
import {
  shouldShowUpdateBanner,
  UPDATE_BANNER_CTA,
  UPDATE_BANNER_TEXT,
} from './pwaUpdateState.js';

interface UpdateBannerProps {
  needRefresh: boolean;
  isGameActive: boolean;
  isUpdating: boolean;
  onRefresh: () => void;
}

export function UpdateBanner({
  needRefresh,
  isGameActive,
  isUpdating,
  onRefresh,
}: UpdateBannerProps) {
  if (!shouldShowUpdateBanner({ needRefresh, isGameActive })) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="cel-outline-sm pointer-events-auto flex items-center justify-between gap-2.5 rounded-[12px] bg-surface-slate-hi px-3 py-2 text-ink-light"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline bg-diff-souka"
          aria-hidden="true"
        />
        <span className="truncate font-body text-[14px] font-semibold leading-[1.3]">
          {UPDATE_BANNER_TEXT}
        </span>
      </div>

      <button
        type="button"
        disabled={isUpdating}
        onClick={onRefresh}
        className="cel-outline-sm cel-press inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-primary-amber px-3 font-display text-[13px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-75"
      >
        <RefreshIcon size={15} />
        <span>{isUpdating ? 'Mise à jour…' : UPDATE_BANNER_CTA}</span>
      </button>
    </div>
  );
}
