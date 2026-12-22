import { useCallback, useEffect, useRef, useState } from 'react';
import { getVariantShortLabel } from '@cdi/shared/catalog';
import type {
  Le99Card,
  Le99ExpiryWarningPayload,
  Le99JackChoice,
  Le99PublicRoomState,
  Le99ScoreContestedPayload,
} from '@cdi/shared/le99-client';
import { GameShell } from '../../components/GameShell.js';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import {
  AlertIcon,
  ArrowLeftIcon,
  CardsIcon,
  CloseIcon,
  CrownIcon,
  RefreshIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ScaleIcon,
  TrophyIcon,
  WifiOffIcon,
} from '../../components/Icons.js';
import { Le99CardView } from './Le99CardView.js';
import {
  getHostRescueTargets,
  ST4_COPY,
  type Le99ConnectionStatus,
} from './roomStore.js';

interface Le99TableViewProps {
  roomState: Le99PublicRoomState;
  currentPlayerId: string;
  hand: readonly Le99Card[];
  lastContested: Le99ScoreContestedPayload | null;
  expiryWarning: Le99ExpiryWarningPayload | null;
  inlineError: string | null;
  connectionStatus: Le99ConnectionStatus;
  showManualRetry: boolean;
  statusToast: string | null;
  hostTransferNotice: string | null;
  busy: boolean;
  onRetryReconnect: () => void;
  onHostSkip: (targetPlayerId: string) => void;
  onHostKick: (targetPlayerId: string) => void;
  onPlayCard: (cardId: string, jackChoice?: Le99JackChoice) => void;
  onContestScore: () => void;
  onDismissContest: () => void;
  onRestart: () => void;
  onExit: () => void;
}

const FAN_ROTATIONS = [-8, -2.5, 3, 8.5] as const;

function readCardIdAtPoint(clientX: number, clientY: number): string | null {
  if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
    return null;
  }
  const el = document.elementFromPoint(clientX, clientY);
  if (!(el instanceof Element)) return null;
  const cardEl = el.closest('[data-card-id]');
  const cardId = cardEl?.getAttribute('data-card-id');
  return cardId && cardId.length > 0 ? cardId : null;
}

export function Le99TableView({
  roomState,
  currentPlayerId,
  hand,
  lastContested,
  expiryWarning,
  inlineError,
  connectionStatus,
  showManualRetry,
  statusToast,
  hostTransferNotice,
  busy,
  onRetryReconnect,
  onHostSkip,
  onHostKick,
  onPlayCard,
  onContestScore,
  onDismissContest,
  onRestart,
  onExit,
}: Le99TableViewProps) {
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [pendingCard, setPendingCard] = useState<Le99Card | null>(null);
  const [jackChoice, setJackChoice] = useState<Le99JackChoice | null>(null);
  const [handRevealed, setHandRevealed] = useState(false);
  const hoveredCardIdRef = useRef<string | null>(null);

  useEffect(() => {
    hoveredCardIdRef.current = hoveredCardId;
  }, [hoveredCardId]);

  const isHost = roomState.hostPlayerId === currentPlayerId;
  const isFinished = roomState.phase === 'finished';
  const isConnectionLost = connectionStatus !== 'connected';
  const isMyTurn =
    roomState.phase === 'playing' &&
    roomState.currentTurnPlayerId === currentPlayerId &&
    !isConnectionLost;

  const currentTurnPlayer = roomState.players.find((p) => p.playerId === roomState.currentTurnPlayerId);
  const winnerPlayer = roomState.players.find((p) => p.playerId === roomState.winnerPlayerId);
  const visiblePlayers =
    roomState.phase === 'playing' || roomState.phase === 'finished'
      ? roomState.players.filter((p) => roomState.playerOrder.includes(p.playerId))
      : roomState.players;
  const disconnectedOtherPlayers = visiblePlayers.filter(
    (p) => !p.isConnected && p.playerId !== currentPlayerId,
  );
  const rescueTargets = !isConnectionLost
    ? getHostRescueTargets(roomState, currentPlayerId)
    : [];
  const hiddenCount = Math.max(0, hand.length - 1);

  // ST-4 / ST-5 (< 100 ms) : effacer immédiatement toute sélection privée dès perte réseau.
  useEffect(() => {
    if (!isConnectionLost) return;
    hoveredCardIdRef.current = null;
    setHoveredCardId(null);
    setPendingCard(null);
    setJackChoice(null);
    setHandRevealed(false);
  }, [isConnectionLost]);

  // Efface toute sélection obsolète lorsque le tour avance ou que la carte quitte la main.
  useEffect(() => {
    setPendingCard((prev) => {
      if (!prev) return null;
      if (!isMyTurn) return null;
      return hand.some((card) => card.id === prev.id) ? prev : null;
    });
  }, [roomState.turnId, isMyTurn, hand]);

  // ST-5: re-masque immédiatement la carte privée sélectionnée sur perte de focus ou changement d'onglet.
  useEffect(() => {
    if (!pendingCard) return;
    const hidePending = () => {
      setPendingCard(null);
      setJackChoice(null);
    };
    const handleVisibilityChange = () => {
      if (document.hidden !== false) {
        hidePending();
      }
    };
    window.addEventListener('blur', hidePending);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', hidePending);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pendingCard]);

  // Suivi glisser-relâcher à une main (H-6) compatible avec setPointerCapture (ST-5).
  useEffect(() => {
    if (!handRevealed || !isMyTurn || pendingCard) {
      hoveredCardIdRef.current = null;
      setHoveredCardId(null);
      return;
    }

    const handleMove = (event: PointerEvent) => {
      const cardId = readCardIdAtPoint(event.clientX, event.clientY);
      hoveredCardIdRef.current = cardId;
      setHoveredCardId(cardId);
    };

    const handleUp = (event: PointerEvent) => {
      const cardId = readCardIdAtPoint(event.clientX, event.clientY);
      hoveredCardIdRef.current = null;
      setHoveredCardId(null);
      if (!cardId) return;
      const found = hand.find((card) => card.id === cardId);
      if (found) {
        setPendingCard(found);
        setJackChoice(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        if (hand.length === 0) return;
        const currentIdx = hand.findIndex((card) => card.id === hoveredCardIdRef.current);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const nextIdx =
          currentIdx === -1
            ? step === 1
              ? 0
              : hand.length - 1
            : (currentIdx + step + hand.length) % hand.length;
        const nextId = hand[nextIdx]?.id ?? null;
        hoveredCardIdRef.current = nextId;
        setHoveredCardId(nextId);
        return;
      }
      if (event.key >= '1' && event.key <= '4') {
        const index = Number.parseInt(event.key, 10) - 1;
        const chosen = hand[index];
        if (chosen) {
          event.preventDefault();
          hoveredCardIdRef.current = null;
          setHoveredCardId(null);
          setPendingCard(chosen);
          setJackChoice(null);
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.key !== 'Spacebar' && event.key !== 'Enter') {
        return;
      }
      const selectedId = hoveredCardIdRef.current;
      if (!selectedId) return;
      hoveredCardIdRef.current = null;
      setHoveredCardId(null);
      const found = hand.find((card) => card.id === selectedId);
      if (found) {
        setPendingCard(found);
        setJackChoice(null);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handRevealed, isMyTurn, pendingCard, hand]);

  const handleConfirmPlay = useCallback(() => {
    if (!pendingCard || !isMyTurn || busy) return;
    if (pendingCard.rank === 'J' && !jackChoice) return;
    onPlayCard(pendingCard.id, pendingCard.rank === 'J' ? (jackChoice ?? undefined) : undefined);
    setPendingCard(null);
    setJackChoice(null);
  }, [pendingCard, isMyTurn, busy, jackChoice, onPlayCard]);

  const handleCancelPending = useCallback(() => {
    setPendingCard(null);
    setJackChoice(null);
  }, []);

  const remainingMin = expiryWarning ? Math.max(1, Math.ceil(expiryWarning.remaining_s / 60)) : null;

  return (
    <GameShell
      title="Le 99"
      subtitle={`${roomState.roomCode} · ${getVariantShortLabel(roomState.difficulty)}`}
      exitConfirmTitle="Quitter le salon en cours ?"
      exitConfirmDescription="Si tu quittes maintenant, tes cartes seront remises sous la pioche."
      onExit={onExit}
      headerRight={
        <span className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border-2 border-ink-outline bg-surface-slate-hi px-2 font-mono text-[12px] font-bold text-ink-light tabular-nums">
          <CardsIcon size={14} className="text-primary-amber" />
          {roomState.deckCount}
        </span>
      }
    >
      {({ exitImmediately }) => (
        <div className="flex flex-col gap-3 pb-4">
        {/* Expiry warning banner (5 min before deadline) */}
        {expiryWarning && remainingMin !== null ? (
          <div
            role="status"
            aria-live="polite"
            className="cel-outline-sm flex items-center gap-2.5 rounded-[12px] bg-diff-india px-3 py-2 text-ink-on-amber"
          >
            <AlertIcon size={18} className="shrink-0" />
            <span className="text-[14px] font-bold leading-[1.3]">
              Ce salon expire dans {remainingMin} min. Terminez la manche !
            </span>
          </div>
        ) : null}

        {/* ST-4: Own connection lost / reconnecting banner */}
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

        {/* ST-4: Host transfer notification */}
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

        {/* ST-4: Other players reconnecting banner */}
        {!isFinished && disconnectedOtherPlayers.length > 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="cel-outline-sm flex flex-col gap-1 rounded-[12px] bg-surface-slate-hi px-3 py-2 text-ink-light"
          >
            {disconnectedOtherPlayers.map((player) => (
              <div key={player.playerId} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-ink-outline bg-diff-india" aria-hidden="true" />
                <span className="text-[14px] font-semibold leading-[1.3]">
                  {ST4_COPY.playerReconnecting(player.pseudo)}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {/* ST-4: Host rescue controls (opened strictly after 25 s at active player's turn) */}
        {rescueTargets.map((target) => (
          <section
            key={target.playerId}
            aria-label={`Secours hôte pour ${target.pseudo}`}
            className="cel-outline-md flex flex-col gap-2.5 rounded-[16px] bg-surface-slate p-3.5 text-ink-light"
          >
            <div className="flex items-center gap-2">
              <AlertIcon size={18} className="shrink-0 text-diff-india" />
              <span className="font-display text-[15px] font-black uppercase">
                Secours hôte · {target.pseudo}
              </span>
            </div>
            <p className="text-[14px] font-medium leading-[1.35] text-ink-muted">
              {target.pseudo} est absent depuis 25 s à son tour. Sa main est gardée jusqu&apos;à 120 s.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onHostSkip(target.playerId)}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-primary-amber px-2.5 font-display text-[13px] font-black text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
              >
                {ST4_COPY.skipTurn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onHostKick(target.playerId)}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-2.5 font-display text-[13px] font-black text-white uppercase disabled:cursor-not-allowed disabled:opacity-60"
              >
                {ST4_COPY.kickPlayer}
              </button>
            </div>
          </section>
        ))}

        {/* Turn / phase status banner */}
        <div
          role="status"
          aria-live="polite"
          className="cel-outline-sm flex items-center justify-between gap-2 rounded-[12px] bg-surface-slate-hi px-3 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-3 w-3 shrink-0 rounded-full border-2 border-ink-outline ${
                isFinished
                  ? 'bg-primary-amber'
                  : isMyTurn
                    ? 'bg-diff-souka'
                    : 'bg-diff-india'
              }`}
              aria-hidden="true"
            />
            <span className="truncate text-[14px] font-bold text-ink-light">
              {isFinished
                ? `Manche terminée${winnerPlayer ? ` · ${winnerPlayer.pseudo}` : ''}`
                : isMyTurn
                  ? "C'est ton tour ! Choisis 1 carte."
                  : `Tour de ${currentTurnPlayer?.pseudo ?? '…'}`}
            </span>
          </div>

          <span
            aria-label={roomState.direction === 1 ? 'Sens horaire' : 'Sens inverse'}
            className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-0.5 font-mono text-[12px] font-bold text-primary-amber"
          >
            {roomState.direction === 1 ? <RotateCwIcon size={14} /> : <RotateCcwIcon size={14} />}
          </span>
        </div>

        {/* Inline error */}
        {inlineError ? (
          <p
            role="alert"
            className="cel-outline-sm rounded-[12px] bg-diff-nico px-3 py-2 text-[14px] font-semibold text-white"
          >
            {inlineError}
          </p>
        ) : null}

        {/* Compact player strip */}
        <ul
          aria-label="Joueurs autour de la table"
          className="m-0 flex list-none gap-2 overflow-x-auto pb-1 pl-0"
        >
          {visiblePlayers.map((player) => {
            const active = !isFinished && roomState.currentTurnPlayerId === player.playerId;
            return (
              <li
                key={player.playerId}
                className={`cel-outline-sm flex shrink-0 items-center gap-1.5 rounded-[12px] px-2.5 py-1.5 ${
                  active
                    ? 'bg-primary-amber text-ink-on-amber'
                    : 'bg-surface-slate text-ink-light'
                } ${player.isConnected ? '' : 'opacity-70'}`}
              >
                {player.isHost ? <CrownIcon size={13} /> : null}
                {!player.isConnected ? (
                  <WifiOffIcon size={13} className="shrink-0 text-diff-india" />
                ) : null}
                <span className="max-w-[96px] truncate font-display text-[13px] font-black">
                  {player.pseudo}
                </span>
                <span
                  className={`rounded-[6px] border border-ink-outline px-1.5 font-mono text-[12px] font-bold tabular-nums ${
                    active ? 'bg-ink-outline text-primary-amber' : 'bg-surface-night text-ink-muted'
                  }`}
                >
                  {player.handCount}
                </span>
              </li>
            );
          })}
        </ul>

        {/* Center felt tray (OQ-3: NO cumulative total shown!) */}
        <div
          className="cel-outline-md flex flex-col items-center gap-3 rounded-[18px] p-4"
          style={{
            backgroundColor: '#1B5C3E',
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(255,255,255,0.03) 0 2px, transparent 2px 6px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.09) 0 2px, transparent 2px 6px)',
          }}
        >
          <div className="flex w-full items-center justify-center gap-5">
            <div className="flex flex-col items-center gap-1">
              <Le99CardView faceDown size="md" />
              <span className="font-mono text-[12px] font-bold text-ink-light tabular-nums">
                Pioche {roomState.deckCount}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              {roomState.topDiscard ? (
                <Le99CardView card={roomState.topDiscard} size="md" />
              ) : (
                <div className="flex h-[104px] w-[72px] items-center justify-center rounded-[11px] border-[2.5px] border-dashed border-ink-light/50 bg-ink-outline/20 font-mono text-[12px] font-bold text-ink-light">
                  Vide
                </div>
              )}
              <span className="font-mono text-[12px] font-bold text-ink-light uppercase">
                Défausse
              </span>
            </div>
          </div>

          <div className="w-full rounded-[12px] border-2 border-ink-outline bg-surface-night/90 px-3 py-2 text-center">
            <p className="text-[14px] font-semibold leading-[1.35] text-ink-light">
              {roomState.lastMove
                ? `${roomState.lastMove.playerPseudo} — ${roomState.lastMove.message}`
                : 'Total masqué : annoncez le cumul à voix haute !'}
            </p>
            {roomState.lastMove?.deckRecycled ? (
              <p className="mt-1 font-mono text-[12px] font-bold text-primary-amber">
                Défausse recyclée dans la pioche
              </p>
            ) : null}
          </div>

          {roomState.lastMove ? (
            <button
              type="button"
              disabled={busy || isConnectionLost}
              onClick={onContestScore}
              className="cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-surface-slate-hi px-3.5 font-display text-[13px] font-black tracking-[0.02em] text-ink-light uppercase disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ScaleIcon size={16} className="text-primary-amber" />
              <span>Contester le calcul</span>
            </button>
          ) : null}
        </div>

        {/* One-off contested total reveal (OQ-3) */}
        {lastContested ? (
          <div
            role="status"
            aria-live="polite"
            className="cel-outline-md flex flex-col gap-2 rounded-[16px] bg-surface-slate p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase">
                  Vérification · {lastContested.contestedByPseudo}
                </span>
                <p className="font-display text-[22px] font-black leading-[1.1] text-ink-light tabular-nums">
                  Total exact : {lastContested.actualTotal}
                </p>
                <p className="text-[14px] font-semibold text-ink-muted">
                  {lastContested.penaltyLabel} ({getVariantShortLabel(lastContested.difficulty)})
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer la vérification"
                onClick={onDismissContest}
                className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-surface-slate-hi text-ink-light"
              >
                <CloseIcon size={18} />
              </button>
            </div>
          </div>
        ) : null}

        {/* Finished round panel */}
        {isFinished ? (
          <section
            aria-labelledby="le99-finish-title"
            className="cel-outline-drawer flex flex-col gap-3 rounded-[20px] bg-surface-slate p-4 text-center"
          >
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border-[2.5px] border-ink-outline bg-primary-amber text-ink-on-amber">
              <TrophyIcon size={24} />
            </div>
            <h2
              id="le99-finish-title"
              className="font-display text-[22px] font-black text-ink-light uppercase"
            >
              {winnerPlayer ? `${winnerPlayer.pseudo} gagne la manche !` : 'Manche terminée'}
            </h2>
            <p className="text-[14px] font-medium text-ink-muted">
              {roomState.lastMove?.effect === 'exact_99'
                ? '99 pile ! Tous les autres boivent cul sec.'
                : 'La manche a pris fin.'}
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              {isHost && roomState.players.filter((p) => p.isConnected).length >= roomState.minPlayers ? (
                <button
                  type="button"
                  disabled={busy || isConnectionLost}
                  onClick={onRestart}
                  className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshIcon size={18} />
                  <span>Rejouer</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={exitImmediately}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
              >
                <ArrowLeftIcon size={16} />
                <span>Retour à la Taverne</span>
              </button>
            </div>
          </section>
        ) : pendingCard && !isConnectionLost ? (
          /* H-6: Confirmation pill displays ONLY the selected card while the other 3 remain face down */
          <section
            aria-label="Confirmation de pose de carte"
            className="cel-outline-md flex flex-col items-center gap-3 rounded-[18px] bg-surface-slate p-4"
          >
            <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase">
              {hiddenCount === 0
                ? 'Carte sélectionnée'
                : hiddenCount === 1
                  ? "Carte sélectionnée · L'autre reste cachée"
                  : `Carte sélectionnée · Les ${hiddenCount} autres restent cachées`}
            </span>

            <Le99CardView card={pendingCard} size="lg" highlighted />

            {pendingCard.rank === 'J' ? (
              <div
                role="group"
                aria-label="Choix du Valet"
                className="grid w-full grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  aria-pressed={jackChoice === 'plus10'}
                  onClick={() => setJackChoice('plus10')}
                  className={`cel-press min-h-[48px] cursor-pointer rounded-[12px] border-[2.5px] font-display text-[16px] font-black shadow-[0_3px_0_#0e0b14] ${
                    jackChoice === 'plus10'
                      ? 'border-ink-light bg-diff-souka text-white ring-2 ring-ink-light/70'
                      : 'border-ink-outline bg-surface-slate-hi text-ink-light'
                  }`}
                >
                  +10
                </button>
                <button
                  type="button"
                  aria-pressed={jackChoice === 'minus10'}
                  onClick={() => setJackChoice('minus10')}
                  className={`cel-press min-h-[48px] cursor-pointer rounded-[12px] border-[2.5px] font-display text-[16px] font-black shadow-[0_3px_0_#0e0b14] ${
                    jackChoice === 'minus10'
                      ? 'border-ink-light bg-diff-nico text-white ring-2 ring-ink-light/70'
                      : 'border-ink-outline bg-surface-slate-hi text-ink-light'
                  }`}
                >
                  -10
                </button>
              </div>
            ) : null}

            <div className="grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCancelPending}
                className="cel-outline-sm cel-press min-h-[48px] cursor-pointer rounded-[14px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold text-ink-light uppercase"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busy || (pendingCard.rank === 'J' && !jackChoice)}
                onClick={handleConfirmPlay}
                className="cel-outline-md cel-press min-h-[48px] cursor-pointer rounded-[14px] bg-primary-amber px-3 font-display text-[15px] font-black text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
              >
                Poser
              </button>
            </div>
          </section>
        ) : (
          /* ST-5: HoldToReveal private hand tray */
          <div className="cel-outline-md rounded-[18px] bg-surface-slate p-3.5">
            <HoldToReveal
              forceHidden={isFinished || hand.length === 0 || isConnectionLost}
              onRevealChange={setHandRevealed}
            >
              {(revealed) => (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="flex items-center justify-center py-1">
                    {hand.map((card, idx) => (
                      <div
                        key={card.id}
                        className={idx > 0 ? '-ml-2.5' : ''}
                        style={{ zIndex: hoveredCardId === card.id ? 10 : idx + 1 }}
                      >
                        <Le99CardView
                          card={card}
                          faceDown={!revealed}
                          highlighted={revealed && isMyTurn && hoveredCardId === card.id}
                          size="md"
                          rotationDeg={FAN_ROTATIONS[idx] ?? 0}
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-center text-[13px] font-medium text-ink-muted">
                    {isMyTurn
                      ? 'Maintiens, glisse le pouce sur une carte (ou touches 1–4) pour la choisir.'
                      : 'Main protégée · Face cachée au repos.'}
                  </p>
                </div>
              )}
            </HoldToReveal>
          </div>
        )}
        </div>
      )}
    </GameShell>
  );
}
