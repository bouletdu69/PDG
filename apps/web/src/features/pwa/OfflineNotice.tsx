import { useState } from 'react';
import { ArrowLeftIcon, RefreshIcon, WifiOffIcon } from '../../components/Icons.js';
import {
  getOfflineBadgeText,
  OFFLINE_HOME_LABEL,
  OFFLINE_RETRY_LABEL,
  OFFLINE_ROOM_MESSAGE,
  OFFLINE_ROOM_TITLE,
  RECONNECTED_BANNER_TEXT,
} from './networkState.js';

interface OfflineStatusPillProps {
  totalCount: number;
}

export function OfflineStatusPill({ totalCount }: OfflineStatusPillProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="cel-outline-sm pointer-events-auto flex items-center gap-2.5 rounded-[12px] bg-surface-slate-hi px-3 py-2 text-ink-light"
    >
      <span
        className="h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline bg-diff-india"
        aria-hidden="true"
      />
      <WifiOffIcon size={16} className="shrink-0 text-diff-india" />
      <span className="font-body text-[14px] font-semibold leading-[1.3]">
        {getOfflineBadgeText(totalCount)}
      </span>
    </div>
  );
}

export function ReconnectedStatusPill() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="cel-outline-sm pointer-events-auto flex items-center gap-2.5 rounded-[12px] bg-surface-slate-hi px-3 py-2 text-ink-light"
    >
      <span
        className="h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline bg-diff-souka"
        aria-hidden="true"
      />
      <span className="font-body text-[14px] font-semibold leading-[1.3]">
        {RECONNECTED_BANNER_TEXT}
      </span>
    </div>
  );
}

interface RoomOfflineScreenProps {
  roomCode: string;
  onRetry: () => boolean;
  onReturnHome: () => void;
}

export function RoomOfflineScreen({ roomCode, onRetry, onReturnHome }: RoomOfflineScreenProps) {
  const [stillOfflineHint, setStillOfflineHint] = useState(false);

  const handleRetryClick = () => {
    const online = onRetry();
    setStillOfflineHint(!online);
  };

  return (
    <section
      aria-labelledby="room-offline-title"
      className="cel-outline-drawer pointer-events-auto my-auto flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-ink-outline bg-diff-india px-2.5 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-ink-on-amber uppercase">
          <WifiOffIcon size={15} />
          Hors-ligne
        </span>
        <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber tabular-nums">
          {roomCode}
        </span>
      </div>

      <h1
        id="room-offline-title"
        className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
      >
        {OFFLINE_ROOM_TITLE}
      </h1>

      <p className="text-[15px] font-medium leading-[1.46] text-ink-muted">
        {OFFLINE_ROOM_MESSAGE}
      </p>

      {stillOfflineHint ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate-hi px-3 py-2 text-[14px] font-semibold leading-[1.35] text-ink-light"
        >
          Toujours hors-ligne. Vérifie la 4G ou le Wi-Fi puis réessaie.
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={handleRetryClick}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-slate-hi px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <RefreshIcon size={18} />
          <span>{OFFLINE_RETRY_LABEL}</span>
        </button>

        <button
          type="button"
          onClick={onReturnHome}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <ArrowLeftIcon size={18} />
          <span>{OFFLINE_HOME_LABEL}</span>
        </button>
      </div>
    </section>
  );
}
