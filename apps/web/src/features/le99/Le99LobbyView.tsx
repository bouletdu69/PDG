import { getVariantShortLabel } from '@cdi/shared/catalog';
import {
  LE99_DIFFICULTIES,
  type Le99Difficulty,
  type Le99PublicRoomState,
} from '@cdi/shared/le99-client';
import {
  ArrowLeftIcon,
  CrownIcon,
  PlayIcon,
  RefreshIcon,
  UsersIcon,
  WifiOffIcon,
} from '../../components/Icons.js';
import { AvatarArtwork } from '../profile/AvatarArtwork.js';
import { QrCodeCard } from './QrCodeCard.js';
import { ST4_COPY, type Le99ConnectionStatus } from './roomStore.js';

interface Le99LobbyViewProps {
  roomState: Le99PublicRoomState;
  currentPlayerId: string;
  inlineError: string | null;
  connectionStatus: Le99ConnectionStatus;
  showManualRetry: boolean;
  statusToast: string | null;
  hostTransferNotice: string | null;
  busy: boolean;
  onRetryReconnect: () => void;
  onChangeDifficulty: (difficulty: Le99Difficulty) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

const DIFF_BUTTON_STYLES: Record<Le99Difficulty, string> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
};

export function Le99LobbyView({
  roomState,
  currentPlayerId,
  inlineError,
  connectionStatus,
  showManualRetry,
  statusToast,
  hostTransferNotice,
  busy,
  onRetryReconnect,
  onChangeDifficulty,
  onStartGame,
  onLeave,
}: Le99LobbyViewProps) {
  const isHost = roomState.hostPlayerId === currentPlayerId;
  const isConnectionLost = connectionStatus !== 'connected';
  const connectedCount = roomState.players.filter((p) => p.isConnected).length;
  const canStart = isHost && connectedCount >= roomState.minPlayers && !busy && !isConnectionLost;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/room/${roomState.roomCode}`
      : `/room/${roomState.roomCode}`;

  return (
    <section
      aria-labelledby="le99-lobby-title"
      className="cel-outline-drawer flex flex-col gap-4 rounded-[22px] bg-surface-slate p-4 text-ink-light"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1
            id="le99-lobby-title"
            className="font-display text-[20px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
          >
            Salle d&apos;attente · Le 99
          </h1>
          <p className="text-[14px] font-medium text-ink-muted">
            Scanne le QR code pour rejoindre en 1 tap.
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
          <UsersIcon size={14} />
          {roomState.players.length}/{roomState.maxPlayers}
        </span>
      </div>

      {isConnectionLost ? (
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex flex-col gap-2.5 rounded-[12px] bg-surface-slate-hi px-3 py-2.5 text-ink-light"
        >
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline bg-diff-india" aria-hidden="true" />
            <WifiOffIcon size={16} className="shrink-0 text-diff-india" />
            <span className="text-[14px] font-semibold leading-[1.35]">
              {ST4_COPY.selfReconnecting}
            </span>
          </div>
          {showManualRetry ? (
            <button
              type="button"
              onClick={onRetryReconnect}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-primary-amber px-3 font-display text-[14px] font-black text-ink-on-amber uppercase"
            >
              <RefreshIcon size={16} />
              <span>{ST4_COPY.retryNow}</span>
            </button>
          ) : null}
        </div>
      ) : statusToast ? (
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex items-center gap-2.5 rounded-[12px] bg-diff-souka px-3 py-2 text-white"
        >
          <span className="h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline bg-white" aria-hidden="true" />
          <span className="text-[14px] font-bold leading-[1.3]">{statusToast}</span>
        </div>
      ) : null}

      {hostTransferNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex items-center gap-2 rounded-[12px] bg-surface-slate-hi px-3 py-2 text-ink-light"
        >
          <CrownIcon size={16} className="shrink-0 text-primary-amber" />
          <span className="text-[14px] font-semibold leading-[1.3]">{hostTransferNotice}</span>
        </div>
      ) : null}

      <QrCodeCard roomCode={roomState.roomCode} shareUrl={shareUrl} />

      {/* Difficulty selector */}
      <div className="flex flex-col gap-2">
        <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
          Variante de pénalité
        </span>
        <div
          role="group"
          aria-label="Difficulté du salon"
          className="grid grid-cols-3 gap-2"
        >
          {LE99_DIFFICULTIES.map((level) => {
            const active = roomState.difficulty === level;
            return (
              <button
                key={level}
                type="button"
                disabled={!isHost || busy || isConnectionLost}
                aria-pressed={active}
                onClick={() => onChangeDifficulty(level)}
                className={`cel-press inline-flex min-h-[48px] items-center justify-center rounded-[12px] border-[2.5px] px-2 font-display text-[14px] font-black tracking-[0.02em] uppercase shadow-[0_3px_0_#0e0b14] disabled:cursor-default ${
                  DIFF_BUTTON_STYLES[level]
                } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-75'}`}
              >
                {getVariantShortLabel(level)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live players list */}
      <div className="flex flex-col gap-2">
        <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
          {connectedCount < roomState.players.length
            ? `À la table (${connectedCount}/${roomState.players.length})`
            : `À la table (${roomState.players.length})`}
        </span>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {roomState.players.map((player) => (
            <li
              key={player.playerId}
              className={`cel-outline-sm flex items-center justify-between gap-2 rounded-[12px] bg-surface-slate-hi px-3 py-2 ${
                player.isConnected ? '' : 'opacity-65'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <AvatarArtwork avatarId={player.avatarId} size={32} />
                <span className="truncate font-display text-[15px] font-extrabold text-ink-light">
                  {player.pseudo}
                  {player.playerId === currentPlayerId ? ' (Toi)' : ''}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {!player.isConnected ? (
                  <span className="rounded-[8px] border-2 border-ink-outline bg-diff-india px-2 py-0.5 font-mono text-[12px] font-bold text-ink-on-amber uppercase">
                    Reconnexion
                  </span>
                ) : null}
                {player.isHost ? (
                  <span className="inline-flex items-center gap-1 rounded-[8px] border-2 border-ink-outline bg-primary-amber px-2 py-0.5 font-mono text-[12px] font-bold text-ink-on-amber uppercase">
                    <CrownIcon size={13} />
                    Hôte
                  </span>
                ) : null}
                <span
                  className={`rounded-[8px] border-2 border-ink-outline px-2 py-0.5 font-mono text-[12px] font-bold uppercase ${
                    player.isAuthenticated
                      ? 'bg-diff-souka text-white'
                      : 'bg-surface-night text-ink-muted'
                  }`}
                >
                  {player.isAuthenticated ? 'Compte' : 'Invité'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {inlineError ? (
        <p
          role="alert"
          className="cel-outline-sm rounded-[12px] bg-diff-nico px-3 py-2 text-[14px] font-semibold text-white"
        >
          {inlineError}
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5 pt-1">
        {isHost ? (
          <>
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlayIcon size={18} />
              <span>Lancer la partie</span>
            </button>
            {connectedCount < roomState.minPlayers ? (
              <p className="text-center text-[14px] font-medium text-ink-muted">
                En attente d&apos;au moins un autre joueur ({connectedCount}/{roomState.minPlayers}).
              </p>
            ) : null}
          </>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="cel-outline-sm rounded-[12px] bg-surface-night px-3 py-3 text-center text-[14px] font-semibold text-ink-light"
          >
            En attente de l&apos;hôte pour démarrer la manche…
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={onLeave}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-night px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <ArrowLeftIcon size={16} />
          <span>Quitter le salon</span>
        </button>
      </div>
    </section>
  );
}
