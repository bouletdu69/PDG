import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FakeAdPopup } from '../features/ads/FakeAdPopup.js';
import { useFakeAdTrigger } from '../features/ads/useFakeAdTrigger.js';
import { usePlayerNames } from '../features/players/playerNames.js';
import { PlayersEditor } from '../features/players/PlayersEditor.js';
import { markPlayersAsked, shouldAskPlayers } from '../features/players/playersPrompt.js';
import { acquireActiveGameLock } from '../features/pwa/activeGameRegistry.js';
import {
  cancelGameShellExit,
  confirmGameShellExit,
  createInitialGameShellState,
  GAME_SHELL_EXIT_CANCEL,
  GAME_SHELL_EXIT_CONFIRM,
  GAME_SHELL_EXIT_DESC,
  GAME_SHELL_EXIT_TITLE,
  GAME_SHELL_GUARD_KEY,
  isGameShellGuardState,
  requestGameShellExit,
  type GameShellState,
} from './gameShellState.js';
import { ArrowLeftIcon, UsersIcon } from './Icons.js';

export interface GameShellRenderContext {
  exitImmediately: () => void;
}

export interface GameShellProps {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  /** Partie sur un seul téléphone : noms des joueurs et fausses pubs. */
  sharedPhone?: boolean;
  exitConfirmTitle?: string;
  exitConfirmDescription?: string;
  onExit: () => void;
  children: ReactNode | ((ctx: GameShellRenderContext) => ReactNode);
}

function mergeGuardState(base: unknown): Record<string, unknown> {
  if (base && typeof base === 'object' && !Array.isArray(base)) {
    return { ...(base as Record<string, unknown>), [GAME_SHELL_GUARD_KEY]: true };
  }
  return { [GAME_SHELL_GUARD_KEY]: true };
}

function stripGuardState(base: unknown): unknown {
  if (!base || typeof base !== 'object' || Array.isArray(base)) {
    return base;
  }
  const copy = { ...(base as Record<string, unknown>) };
  delete copy[GAME_SHELL_GUARD_KEY];
  return Object.keys(copy).length > 0 ? copy : null;
}

let pendingGuardCleanupTimer: number | null = null;
let activeGuardOwnerCount = 0;

export function GameShell({
  title,
  subtitle,
  headerRight,
  sharedPhone = false,
  exitConfirmTitle = GAME_SHELL_EXIT_TITLE,
  exitConfirmDescription = GAME_SHELL_EXIT_DESC,
  onExit,
  children,
}: GameShellProps) {
  const [shellState, setShellState] = useState<GameShellState>(() => createInitialGameShellState());
  const pushedByMountRef = useRef(false);
  const exitingRef = useRef(false);
  const exitFallbackTimerRef = useRef<number | null>(null);
  const exitPopStateHandlerRef = useRef<(() => void) | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const wasConfirmOpenRef = useRef(false);

  const [overlay, setOverlay] = useState<'ad' | 'players' | null>(null);
  // Demandé avant de monter le jeu, qui se crée ainsi avec le bon nombre de joueurs.
  const [isAskingPlayers, setIsAskingPlayers] = useState(() => sharedPhone && shouldAskPlayers());
  const hasPlayerNames = usePlayerNames().length > 0;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;

  const isConfirmingExit = shellState.phase === 'confirm_exit';
  const isModalOpen = isConfirmingExit || overlay !== null;
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const showAd = useCallback(() => setOverlay('ad'), []);
  useFakeAdTrigger(sharedPhone && !isModalOpen && !isAskingPlayers, showAd);

  // Freeze SW reloads and hide AppShell dock/profile while GameShell is mounted.
  useEffect(() => {
    return acquireActiveGameLock();
  }, []);

  // Intercept browser/OS back gesture until the user confirms exit, and clean up guard/timers on unmount.
  useEffect(() => {
    const cancelledPendingCleanup = pendingGuardCleanupTimer !== null;
    if (pendingGuardCleanupTimer !== null) {
      window.clearTimeout(pendingGuardCleanupTimer);
      pendingGuardCleanupTimer = null;
    }
    activeGuardOwnerCount += 1;

    const targetUrl = window.location.href;
    const handlePopState = () => {
      if (exitingRef.current) return;
      window.history.pushState(mergeGuardState(window.history.state), '', targetUrl);
      pushedByMountRef.current = true;
      if (overlayRef.current) {
        setOverlay(null);
        return;
      }
      setShellState((prev) => requestGameShellExit(prev));
    };

    if (!isGameShellGuardState(window.history.state)) {
      window.history.pushState(mergeGuardState(window.history.state), '', targetUrl);
      pushedByMountRef.current = true;
    } else if (cancelledPendingCleanup) {
      pushedByMountRef.current = true;
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      activeGuardOwnerCount = Math.max(0, activeGuardOwnerCount - 1);
      if (exitFallbackTimerRef.current !== null) {
        window.clearTimeout(exitFallbackTimerRef.current);
        exitFallbackTimerRef.current = null;
      }
      if (exitPopStateHandlerRef.current) {
        window.removeEventListener('popstate', exitPopStateHandlerRef.current);
        exitPopStateHandlerRef.current = null;
      }
      if (
        !exitingRef.current &&
        pushedByMountRef.current &&
        activeGuardOwnerCount === 0 &&
        isGameShellGuardState(window.history.state)
      ) {
        pendingGuardCleanupTimer = window.setTimeout(() => {
          pendingGuardCleanupTimer = null;
          if (activeGuardOwnerCount === 0 && isGameShellGuardState(window.history.state)) {
            window.history.back();
          }
        }, 0);
      }
    };
  }, []);

  // Manage focus save/restore for the exit confirmation and the overlays.
  useEffect(() => {
    if (isModalOpen && !wasConfirmOpenRef.current) {
      const active = document.activeElement;
      lastFocusedRef.current = active instanceof HTMLElement ? active : null;
      cancelBtnRef.current?.focus();
    } else if (!isModalOpen && wasConfirmOpenRef.current) {
      const prev = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (shellState.phase === 'playing' && prev && prev.isConnected) {
        prev.focus();
      }
    }
    wasConfirmOpenRef.current = isModalOpen;
  }, [isModalOpen, shellState.phase]);

  // Handle Escape and trap Tab/Shift+Tab inside the confirmation dialog.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (overlayRef.current) {
          setOverlay(null);
          return;
        }
        setShellState((prev) =>
          prev.phase === 'confirm_exit' ? cancelGameShellExit(prev) : requestGameShellExit(prev),
        );
        return;
      }
      if (event.key === 'Tab' && isModalOpen && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (!dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const handleRequestExit = useCallback(() => {
    setShellState((prev) => requestGameShellExit(prev));
  }, []);

  const handleCancelExit = useCallback(() => {
    setShellState((prev) => cancelGameShellExit(prev));
  }, []);

  const handleConfirmExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setShellState(confirmGameShellExit());

    if (pushedByMountRef.current && isGameShellGuardState(window.history.state)) {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (exitPopStateHandlerRef.current) {
          window.removeEventListener('popstate', exitPopStateHandlerRef.current);
          exitPopStateHandlerRef.current = null;
        }
        if (exitFallbackTimerRef.current !== null) {
          window.clearTimeout(exitFallbackTimerRef.current);
          exitFallbackTimerRef.current = null;
        }
        onExit();
      };
      exitPopStateHandlerRef.current = finish;
      exitFallbackTimerRef.current = window.setTimeout(finish, 120);
      window.addEventListener('popstate', finish);
      window.history.back();
      return;
    }

    if (isGameShellGuardState(window.history.state)) {
      window.history.replaceState(stripGuardState(window.history.state), '', window.location.href);
    }
    onExit();
  }, [onExit]);

  const shellContent = (
    <div className="fixed inset-0 z-50 flex justify-center bg-surface-night text-ink-light">
      <div
        className="relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-surface-night"
        style={{
          paddingTop: 'max(12px, env(safe-area-inset-top))',
          paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
        }}
      >
        <header
          inert={isModalOpen}
          aria-hidden={isModalOpen ? true : undefined}
          className="flex shrink-0 items-center justify-between gap-2 border-b-[3px] border-ink-outline bg-surface-slate px-3.5 py-2.5"
        >
          <button
            type="button"
            onClick={handleRequestExit}
            aria-label="Quitter la partie"
            className="cel-outline-sm cel-press inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[13px] font-black tracking-[0.02em] text-ink-light uppercase"
          >
            <ArrowLeftIcon size={16} />
            <span>Quitter</span>
          </button>

          <div className="min-w-0 flex-1 text-center">
            <h1 className="truncate font-display text-[17px] font-black leading-[1.2] tracking-[0.02em] text-ink-light uppercase">
              {title}
            </h1>
            {subtitle ? (
              <p className="truncate font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber tabular-nums">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex min-w-[44px] shrink-0 items-center justify-end">
            {headerRight}
            {sharedPhone && !isAskingPlayers ? (
              <button
                type="button"
                aria-label="Noms des joueurs"
                onClick={() => setOverlay('players')}
                className="cel-outline-sm cel-press grid h-11 w-11 cursor-pointer place-items-center rounded-[12px] bg-surface-slate-hi text-primary-amber"
              >
                <UsersIcon size={18} />
              </button>
            ) : null}
          </div>
        </header>

        <main
          inert={isModalOpen}
          aria-hidden={isModalOpen ? true : undefined}
          className="flex-1 overflow-y-auto overscroll-contain p-3.5"
        >
          {isAskingPlayers ? (
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-[24px] font-black leading-[1.15] text-ink-light">
                Qui joue ce soir ?
              </h2>
              <PlayersEditor />
              <button
                type="button"
                onClick={() => {
                  markPlayersAsked();
                  setIsAskingPlayers(false);
                }}
                className="cel-outline-md cel-press min-h-[52px] w-full cursor-pointer rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
              >
                {hasPlayerNames ? 'Commencer' : 'Jouer sans noms'}
              </button>
            </div>
          ) : typeof children === 'function' ? (
            children({ exitImmediately: handleConfirmExit })
          ) : (
            children
          )}
        </main>

        {overlay === 'ad' ? (
          <FakeAdPopup dialogRef={dialogRef} closeRef={cancelBtnRef} onClose={closeOverlay} />
        ) : null}

        {overlay === 'players' ? (
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Noms des joueurs"
            className="absolute inset-0 z-50 flex flex-col gap-3 overflow-y-auto bg-surface-slate p-4"
            style={{
              paddingTop: 'max(16px, env(safe-area-inset-top))',
              paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
            }}
          >
            <PlayersEditor />
            <button
              ref={cancelBtnRef}
              type="button"
              onClick={closeOverlay}
              className="cel-outline-md cel-press min-h-[52px] w-full shrink-0 cursor-pointer rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
            >
              Retour au jeu
            </button>
          </div>
        ) : null}

        {isConfirmingExit ? (
          <div
            className="absolute inset-0 z-50 flex items-center justify-center bg-ink-outline/65 p-4"
            onClick={handleCancelExit}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="game-shell-exit-title"
              aria-describedby="game-shell-exit-desc"
              onClick={(event) => event.stopPropagation()}
              className="cel-outline-drawer flex w-full max-w-[380px] flex-col gap-3.5 rounded-[22px] bg-surface-slate p-5 text-ink-light"
            >
              <h2
                id="game-shell-exit-title"
                className="font-display text-[20px] font-black leading-[1.2] text-ink-light uppercase"
              >
                {exitConfirmTitle}
              </h2>
              <p
                id="game-shell-exit-desc"
                className="text-[15px] font-medium leading-[1.46] text-ink-muted"
              >
                {exitConfirmDescription}
              </p>
              <div className="mt-1 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmExit}
                  className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-diff-nico px-4 font-display text-[15px] font-black tracking-[0.02em] text-white uppercase"
                >
                  {GAME_SHELL_EXIT_CONFIRM}
                </button>
                <button
                  ref={cancelBtnRef}
                  type="button"
                  onClick={handleCancelExit}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
                >
                  {GAME_SHELL_EXIT_CANCEL}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(shellContent, document.body);
  }
  return shellContent;
}
