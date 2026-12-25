import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CATALOG_GAMES,
  CATALOG_RECIPES,
  getCatalogCounts,
  type CatalogFilter,
  type DifficultyLevel,
  type GameEntry,
} from '@cdi/shared/catalog';
import {
  RATO_GAME_SLUG,
  isRatoRoomCode,
  type SupportedLocalGameSlug,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import type { Le99Difficulty } from '@cdi/shared/le99-client';
import { BarDrawer } from '../features/bar/BarDrawer.js';
import { CatalogDrawer } from '../features/catalog/CatalogDrawer.js';
import { GameDetailView } from '../features/catalog/GameDetailView.js';
import { findGameById, parseJoinCodeSubmission } from '../features/catalog/catalogViewState.js';
import { Le99RoomHost } from '../features/le99/Le99RoomHost.js';
import { RatoRoomHost } from '../features/rato/RatoRoomHost.js';
import { LocalGameCta } from '../features/local-games/LocalGameCta.js';
import { LocalGameHost } from '../features/local-games/LocalGameHost.js';
import {
  clearLocalGameState,
  readActiveLocalGame,
} from '../features/local-games/localGamePersistence.js';
import { isSupportedLocalGameSlug } from '../features/local-games/localGameRegistry.js';
import { TabletopGameCta } from '../features/tabletop/TabletopGameCta.js';
import { TabletopGameHost } from '../features/tabletop/TabletopGameHost.js';
import {
  clearTabletopGameState,
  readActiveTabletopGame,
} from '../features/tabletop/tabletopPersistence.js';
import { isTabletopGameSlug } from '@cdi/shared/games';
import { WelcomeGuideDrawer, type WelcomeGuideStep } from '../features/onboarding/WelcomeGuideDrawer.js';
import {
  hasOAuthErrorInUrl,
  hasSeenWelcomeGuide,
  markWelcomeGuideSeen,
  shouldAutoOpenWelcomeGuide,
} from '../features/onboarding/welcomeGuideState.js';
import { InstallGuide } from '../features/install/InstallGuide.js';
import { promptInstall, useInstallMode } from '../features/install/installPrompt.js';
import { usePlayerNames } from '../features/players/playerNames.js';
import { PlayersStart } from '../features/players/PlayersStart.js';
import { markPlayersAsked, shouldAskPlayers } from '../features/players/playersPrompt.js';
import { TavernScene } from '../features/tavern/TavernScene.js';
import { useIsGameActive } from '../features/pwa/activeGameRegistry.js';
import {
  shouldShowLocalOfflineBadge,
  shouldShowRoomOfflineScreen,
} from '../features/pwa/networkState.js';
import {
  OfflineStatusPill,
  ReconnectedStatusPill,
  RoomOfflineScreen,
} from '../features/pwa/OfflineNotice.js';
import { UpdateBanner } from '../features/pwa/UpdateBanner.js';
import { useOnlineStatus } from '../features/pwa/useOnlineStatus.js';
import type { PwaUpdateController } from '../features/pwa/usePwaUpdate.js';
import { AvatarArtwork } from '../features/profile/AvatarArtwork.js';
import { ProfileDrawer } from '../features/profile/ProfileDrawer.js';
import { useProfileAuth } from '../features/profile/useProfileAuth.js';
import { safeStorage } from '../lib/storage.js';
import type { AppRoute } from '../lib/routeParser.js';
import type { TavernZoneId } from '../lib/sceneProjection.js';
import {
  flushTelemetryBuffer,
  recordAuthDrawerDismissed,
  recordGameLaunch,
} from '../lib/telemetry.js';
import {
  BeerIcon,
  CloseIcon,
  DownloadIcon,
  GridIcon,
  HelpCircleIcon,
  HomeIcon,
  QrCodeIcon,
  UserIcon,
  UsersIcon,
} from './Icons.js';

export type ActiveDrawer = null | 'bar' | 'games' | 'profile' | 'guide' | 'players' | 'install';

interface AppShellProps {
  route: AppRoute;
  pwaUpdate: PwaUpdateController;
  onNavigateHome: () => void;
  onNavigateRoom: (roomCode: string) => void;
  onNavigatePath?: (path: string) => void;
}

export function AppShell({
  route,
  pwaUpdate,
  onNavigateHome,
  onNavigateRoom,
  onNavigatePath,
}: AppShellProps) {
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [restoreFocusGameId, setRestoreFocusGameId] = useState<string | null>(null);
  const [initialLocalGame] = useState<{
    game: GameEntry;
    slug: SupportedLocalGameSlug;
    initialDifficulty: DifficultyLevel;
    startedAtMs: number;
    isRestored: boolean;
  } | null>(() => {
    const saved = readActiveLocalGame();
    if (!saved) return null;
    const game = CATALOG_GAMES.find((entry) => entry.slug === saved.slug);
    if (!game) return null;
    return {
      game,
      slug: saved.slug,
      initialDifficulty: saved.difficulty,
      startedAtMs: saved.startedAtMs,
      isRestored: true,
    };
  });
  const [activeLocalGame, setActiveLocalGame] = useState(initialLocalGame);
  const [initialTabletopGame] = useState<{
    game: GameEntry;
    slug: TabletopGameSlug;
    initialDifficulty: DifficultyLevel;
    startedAtMs: number;
    isRestored: boolean;
  } | null>(() => {
    if (initialLocalGame !== null) return null;
    const saved = readActiveTabletopGame();
    if (!saved) return null;
    const game = CATALOG_GAMES.find((entry) => entry.slug === saved.slug);
    if (!game) return null;
    return {
      game,
      slug: saved.slug,
      initialDifficulty: saved.difficulty,
      startedAtMs: saved.startedAtMs,
      isRestored: true,
    };
  });
  const [activeTabletopGame, setActiveTabletopGame] = useState(initialTabletopGame);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(() => {
    const launch = {
      isRoomRoute: route.kind === 'room',
      isLe99SurfaceOpen: route.kind === 'room',
      isGameActive: false,
      hasActiveLocalGame: initialLocalGame !== null || initialTabletopGame !== null,
      hasOAuthError: hasOAuthErrorInUrl(),
    };
    if (shouldAutoOpenWelcomeGuide({ ...launch, hasSeen: hasSeenWelcomeGuide(safeStorage) })) {
      return 'guide';
    }
    // Mêmes conditions que le guide : jamais par-dessus un salon, une partie ou une erreur.
    return shouldAutoOpenWelcomeGuide({ ...launch, hasSeen: false }) && shouldAskPlayers()
      ? 'players'
      : null;
  });
  const guideStepRef = useRef<WelcomeGuideStep>(0);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [le99CreateDifficulty, setLe99CreateDifficulty] = useState<Le99Difficulty | null>(null);
  const [isCreatingRato, setIsCreatingRato] = useState(false);
  const cancelRoomCreation = () => {
    setLe99CreateDifficulty(null);
    setIsCreatingRato(false);
  };
  const [qgJoinOpen, setQgJoinOpen] = useState(false);
  const [qgJoinCode, setQgJoinCode] = useState('');
  const [qgJoinError, setQgJoinError] = useState<string | null>(null);
  const [viewportMetrics, setViewportMetrics] = useState<{
    vvHeight: number;
    bottomOffset: number;
  } | null>(null);

  const drawerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const qgJoinInputRef = useRef<HTMLInputElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const prevDrawerRef = useRef<ActiveDrawer>(null);
  const authEndedInDrawerRef = useRef(false);
  const favoriteErrorGenRef = useRef(0);

  const { totalCount, playableCount } = getCatalogCounts(CATALOG_GAMES);
  const selectedGame = findGameById(selectedGameId);
  const playerCount = usePlayerNames().length;
  const installMode = useInstallMode();
  const isGameActive = useIsGameActive();
  const syncQueueRef = useRef<
    ((
      forceOnline?: boolean,
    ) => Promise<'ok' | 'busy' | 'offline' | 'db_unavailable' | 'unauthenticated' | 'skipped'>) | null
  >(null);
  const handleReconnect = useCallback(() => {
    void flushTelemetryBuffer({ isOnline: true });
    void syncQueueRef.current?.(true);
  }, []);
  const { isOnline, justReconnected, recheck: recheckOnline } = useOnlineStatus(handleReconnect);

  const handleOAuthErrorOpen = useCallback(() => {
    if (!isGameActive) {
      setSelectedGameId(null);
      setActiveDrawer('profile');
    }
  }, [isGameActive]);

  const profileAuth = useProfileAuth({
    isOnline,
    ...(onNavigatePath ? { onRestoreReturnTo: onNavigatePath } : {}),
    onOAuthError: handleOAuthErrorOpen,
  });
  syncQueueRef.current = profileAuth.syncOfflineQueue;

  const { profile, oauthError, clearOAuthError, reloadCollections } = profileAuth;
  const hasProfile = profile !== null;
  useEffect(() => {
    if (activeDrawer === 'profile' && hasProfile && isOnline) void reloadCollections();
  }, [activeDrawer, hasProfile, isOnline, reloadCollections]);
  const closeDrawer = useCallback(
    (dismissContext?: 'profile_drawer' | 'oauth_error' | 'guest_continue') => {
      if (activeDrawer === 'guide') {
        markWelcomeGuideSeen(safeStorage);
        if (guideStepRef.current === 2 && !profile && !authEndedInDrawerRef.current) {
          recordAuthDrawerDismissed(
            dismissContext ?? (oauthError ? 'oauth_error' : 'profile_drawer'),
          );
          void flushTelemetryBuffer();
        }
        clearOAuthError();
      }
      if (activeDrawer === 'players') {
        markPlayersAsked();
      }
      if (activeDrawer === 'profile') {
        if (!profile && !authEndedInDrawerRef.current) {
          recordAuthDrawerDismissed(
            dismissContext ?? (oauthError ? 'oauth_error' : 'profile_drawer'),
          );
          void flushTelemetryBuffer();
        }
        clearOAuthError();
      }
      guideStepRef.current = 0;
      authEndedInDrawerRef.current = false;
      // À la première visite, la question suit le guide d'accueil.
      setActiveDrawer(
        activeDrawer === 'guide' && route.kind === 'home' && shouldAskPlayers() ? 'players' : null,
      );
      setSelectedGameId(null);
      setRestoreFocusGameId(null);
      favoriteErrorGenRef.current += 1;
      setFavoriteError(null);
    },
    [activeDrawer, profile, oauthError, clearOAuthError, route.kind],
  );

  // Track mobile virtual keyboard height and offset so drawer stays inside visualViewport.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncViewport = () => {
      const bottomOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setViewportMetrics({
        vvHeight: Math.floor(vv.height),
        bottomOffset,
      });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, []);

  useEffect(() => {
    const prevDrawer = prevDrawerRef.current;
    if (activeDrawer !== null && prevDrawer === null) {
      const active = document.activeElement;
      lastFocusedRef.current = active instanceof HTMLElement ? active : null;
      closeBtnRef.current?.focus();
    } else if (activeDrawer !== null && prevDrawer !== null && activeDrawer !== prevDrawer) {
      closeBtnRef.current?.focus();
    } else if (activeDrawer === null && prevDrawer !== null) {
      const prev = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
    prevDrawerRef.current = activeDrawer;
  }, [activeDrawer]);

  useEffect(() => {
    if (!activeDrawer || isGameActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key === 'Tab' && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (!drawerRef.current.contains(document.activeElement)) {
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
  }, [activeDrawer, isGameActive, closeDrawer]);

  const openCatalog = (filter: CatalogFilter) => {
    setQgJoinOpen(false);
    setQgJoinError(null);
    setSelectedGameId(null);
    setRestoreFocusGameId(null);
    setCatalogFilter(filter);
    setActiveDrawer('games');
  };

  const handleOpenZone = (zone: TavernZoneId) => {
    if (zone === 'bar') {
      setQgJoinOpen(false);
      setQgJoinError(null);
      setSelectedGameId(null);
      setActiveDrawer('bar');
      return;
    }
    openCatalog(zone === 'table' ? 'table_de_jeu' : 'scene_canape');
  };

  const handleSelectGame = (game: GameEntry) => {
    recordGameLaunch({
      gameSlug: game.slug,
      zone: game.zone,
      mode: game.mode,
    });
    favoriteErrorGenRef.current += 1;
    setFavoriteError(null);
    setSelectedGameId(game.id);
  };

  const handleNavigateRoomFromDetail = (roomCode: string) => {
    closeDrawer();
    cancelRoomCreation();
    onNavigateRoom(roomCode);
  };

  const drawerMeta = (() => {
    if (activeDrawer === 'guide') {
      return { title: 'Bienvenue', subtitle: 'Découvrir La Taverne' };
    }
    if (activeDrawer === 'players') {
      return { title: 'Qui joue ce soir ?', subtitle: 'Les noms servent dans tous les jeux' };
    }
    if (activeDrawer === 'install') {
      return { title: 'Installer l’appli', subtitle: 'Sur ton iPhone ou ton iPad' };
    }
    if (activeDrawer === 'bar') {
      return { title: 'Le Bar', subtitle: 'Ardoise maison' };
    }
    if (activeDrawer === 'profile') {
      if (profileAuth.profile) {
        return { title: profileAuth.profile.pseudo, subtitle: 'Profil et confidentialité' };
      }
      return { title: 'Invité · Tout est ouvert', subtitle: 'Connexion optionnelle' };
    }
    if (activeDrawer === 'games') {
      if (selectedGame) {
        return { title: selectedGame.name, subtitle: 'Fiche jeu et variantes' };
      }
      return {
        title: `${totalCount} Jeux`,
        subtitle:
          catalogFilter === 'table_de_jeu'
            ? 'Table de jeu · cartes et dés'
            : catalogFilter === 'scene_canape'
              ? 'Coin canapé · oral et ambiance'
              : catalogFilter === 'playable'
                ? 'Jouables sur téléphone'
                : 'Accès rapide 1 tap',
      };
    }
    return null;
  })();

  const isRoomRoute = route.kind === 'room';
  const isLe99SurfaceOpen = isRoomRoute || le99CreateDifficulty !== null || isCreatingRato;
  const isRatoSurface = route.kind === 'room' ? isRatoRoomCode(route.roomCode) : isCreatingRato;
  // Pas `isGameActive` : la salle d'attente du 99 le met aussi à vrai, et elle doit rester utilisable.
  const isRoomCovered =
    activeDrawer !== null || activeLocalGame !== null || activeTabletopGame !== null;

  useEffect(() => {
    if (qgJoinOpen && !activeDrawer && !isGameActive && !isLe99SurfaceOpen) {
      qgJoinInputRef.current?.focus();
    }
  }, [qgJoinOpen, activeDrawer, isGameActive, isLe99SurfaceOpen]);
  const showRoomOffline = shouldShowRoomOfflineScreen({
    isRoomRoute: isLe99SurfaceOpen,
    isOnline,
    isGameActive,
  });
  const showLocalOfflinePill = shouldShowLocalOfflineBadge({
    isRoomRoute: isLe99SurfaceOpen,
    isOnline,
    isGameActive,
  });
  const showReconnectedPill =
    !isLe99SurfaceOpen && !isGameActive && isOnline && justReconnected;
  const hasStatusBanners =
    !isGameActive && (showLocalOfflinePill || showReconnectedPill || pwaUpdate.needRefresh);
  const statusBanners = hasStatusBanners ? (
    <>
      {showLocalOfflinePill ? (
        <OfflineStatusPill totalCount={totalCount} />
      ) : showReconnectedPill ? (
        <ReconnectedStatusPill />
      ) : null}
      <UpdateBanner
        needRefresh={pwaUpdate.needRefresh}
        isGameActive={isGameActive}
        isUpdating={pwaUpdate.isUpdating}
        onRefresh={() => {
          pwaUpdate.applyUpdate();
        }}
      />
    </>
  ) : null;
  const hasDrawerStatusBanners =
    !isGameActive && (!isOnline || showReconnectedPill || pwaUpdate.needRefresh);
  const drawerStatusBanners = hasDrawerStatusBanners ? (
    <div className="mb-3 flex flex-col gap-2">
      {!isOnline ? (
        <OfflineStatusPill totalCount={totalCount} />
      ) : showReconnectedPill ? (
        <ReconnectedStatusPill />
      ) : null}
      <UpdateBanner
        needRefresh={pwaUpdate.needRefresh}
        isGameActive={isGameActive}
        isUpdating={pwaUpdate.isUpdating}
        onRefresh={() => {
          pwaUpdate.applyUpdate();
        }}
      />
    </div>
  ) : null;
  const maxDrawerHeightStyle = viewportMetrics
    ? viewportMetrics.bottomOffset > 0
      ? `${Math.max(120, viewportMetrics.vvHeight - 24)}px`
      : `min(88%, calc(${Math.max(120, viewportMetrics.vvHeight)}px - max(14px, env(safe-area-inset-bottom)) - 14px))`
    : '88%';
  const drawerBottomStyle =
    viewportMetrics && viewportMetrics.bottomOffset > 0
      ? `${viewportMetrics.bottomOffset + 12}px`
      : 'max(14px, env(safe-area-inset-bottom))';

  return (
    <div className="fixed inset-0 flex w-full justify-center overflow-hidden bg-surface-night">
      <div className="relative h-full w-full max-w-[480px] overflow-hidden bg-surface-night">
        {/* Background tavern 2.5D scene */}
        <div
          inert={isGameActive}
          aria-hidden={isGameActive ? true : undefined}
          className="absolute inset-0"
        >
          <TavernScene
            dimmed={Boolean(activeDrawer) || isLe99SurfaceOpen}
            onSelectZone={handleOpenZone}
          />
        </div>

        {/* Fixed Top HUD */}
        <header
          inert={Boolean(activeDrawer) || isGameActive}
          aria-hidden={activeDrawer || isGameActive ? true : undefined}
          className="pointer-events-none absolute right-3.5 left-3.5 z-20 flex items-center justify-between gap-2"
          style={{ top: 'max(12px, env(safe-area-inset-top))' }}
        >
          <div className="cel-outline-sm pointer-events-auto inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-surface-slate py-1.5 pr-2.5 pl-2">
            <span className="rounded-[8px] border-2 border-ink-outline bg-diff-nico px-1.5 py-0.5 font-mono text-[12px] font-bold tracking-[0.3px] text-white tabular-nums">
              18+
            </span>
            <span className="font-display text-[14px] font-black tracking-[0.02em] text-ink-light uppercase">
              La Taverne
            </span>
          </div>

          {!isGameActive ? (
            <div className="pointer-events-auto flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setQgJoinOpen(false);
                  setQgJoinError(null);
                  setSelectedGameId(null);
                  guideStepRef.current = 0;
                  setActiveDrawer('guide');
                }}
                aria-label="Ouvrir le guide de bienvenue"
                className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[14px] bg-surface-slate text-ink-light"
              >
                <HelpCircleIcon size={19} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setQgJoinOpen(false);
                  setQgJoinError(null);
                  setSelectedGameId(null);
                  setActiveDrawer('profile');
                }}
                aria-label={
                  profileAuth.profile
                    ? `Ouvrir le profil de ${profileAuth.profile.pseudo}`
                    : 'Ouvrir le tiroir Invité et Profil'
                }
                className={`cel-outline-sm cel-press inline-flex min-h-[44px] max-w-[118px] cursor-pointer items-center gap-1.5 rounded-[14px] px-2.5 font-display text-[14px] font-black tracking-[0.03em] uppercase ${
                  profileAuth.profile
                    ? 'bg-surface-slate text-ink-light'
                    : 'bg-primary-amber text-ink-on-amber'
                }`}
              >
                {profileAuth.profile ? (
                  <>
                    <AvatarArtwork avatarId={profileAuth.profile.avatarId} size={26} className="shrink-0" />
                    <span className="truncate">{profileAuth.profile.pseudo}</span>
                  </>
                ) : (
                  <>
                    <UserIcon size={17} />
                    <span>INVITÉ</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </header>

        {/* Discreet offline / reconnected / deferred SW update pills on home view (never during active game) */}
        {!isLe99SurfaceOpen && statusBanners ? (
          <div
            inert={Boolean(activeDrawer)}
            aria-hidden={activeDrawer ? true : undefined}
            className="pointer-events-none absolute right-3.5 left-3.5 z-[25] flex flex-col gap-2"
            style={{ top: 'calc(max(12px, env(safe-area-inset-top)) + 54px)' }}
          >
            {statusBanners}
          </div>
        ) : null}

        {/* Inline "Rejoindre avec un code" panel opened by the bottom dock Code QR button */}
        {!isLe99SurfaceOpen && !activeDrawer && !isGameActive && qgJoinOpen ? (
          <div
            className="pointer-events-none absolute right-3.5 left-3.5 z-[19] flex flex-col gap-2"
            style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 72px)' }}
          >
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const parsed = parseJoinCodeSubmission(qgJoinCode);
                if (!parsed.ok) {
                  setQgJoinError(parsed.message);
                  return;
                }
                setQgJoinError(null);
                setQgJoinOpen(false);
                setQgJoinCode('');
                onNavigateRoom(parsed.code);
              }}
              className="cel-outline-md pointer-events-auto flex w-full flex-col gap-2 rounded-[14px] bg-surface-slate p-3"
            >
              <div className="flex items-center gap-2">
                <input
                  ref={qgJoinInputRef}
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={qgJoinCode}
                  onChange={(event) => {
                    setQgJoinCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 6),
                    );
                    if (qgJoinError) setQgJoinError(null);
                  }}
                  placeholder="Code (ex. K9PX)"
                  aria-label="Code du salon QR"
                  className="h-12 flex-1 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 font-mono text-[15px] font-bold tracking-[0.14em] text-primary-amber uppercase placeholder:tracking-normal placeholder:text-ink-muted/70"
                />
                <button
                  type="submit"
                  disabled={!isOnline}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-primary-amber px-3.5 font-display text-[14px] font-black text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Entrer
                </button>
                <button
                  type="button"
                  aria-label="Fermer"
                  onClick={() => {
                    setQgJoinOpen(false);
                    setQgJoinError(null);
                  }}
                  className="cel-outline-sm cel-press grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-surface-slate-hi text-ink-light"
                >
                  <CloseIcon size={17} />
                </button>
              </div>
              {qgJoinError ? (
                <p role="alert" className="text-[14px] font-semibold text-primary-amber">
                  {qgJoinError}
                </p>
              ) : null}
            </form>
          </div>
        ) : null}

        {/* Preserved /room/:code deep-link & Le 99 QR room host */}
        {isLe99SurfaceOpen ? (
          <>
            <div
              className="pointer-events-none absolute inset-0 z-[15] bg-ink-outline/45"
              aria-hidden="true"
            />
            <main
              inert={isRoomCovered}
              aria-hidden={isRoomCovered ? true : undefined}
              className="pointer-events-auto absolute inset-x-3.5 z-20 flex flex-col gap-2 overflow-y-auto py-2"
              style={{
                top: 'calc(max(12px, env(safe-area-inset-top)) + 56px)',
                bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 60px)',
              }}
            >
              {statusBanners ? <div className="flex shrink-0 flex-col gap-2">{statusBanners}</div> : null}
              {showRoomOffline ? (
                <RoomOfflineScreen
                  roomCode={route.kind === 'room' ? route.roomCode : 'NOUVEAU'}
                  onRetry={recheckOnline}
                  onReturnHome={() => {
                    cancelRoomCreation();
                    onNavigateHome();
                  }}
                />
              ) : isRatoSurface ? (
                <RatoRoomHost
                  key="rato-host"
                  roomCode={route.kind === 'room' ? route.roomCode : null}
                  authenticatedPseudo={profileAuth.profile?.pseudo ?? null}
                  onArchiveSession={profileAuth.recordGameSession}
                  onRoomCreated={(newCode) => {
                    cancelRoomCreation();
                    onNavigateRoom(newCode);
                  }}
                  onExitHome={() => {
                    cancelRoomCreation();
                    onNavigateHome();
                  }}
                />
              ) : (
                <Le99RoomHost
                  key="le99-host"
                  roomCode={
                    le99CreateDifficulty !== null
                      ? null
                      : route.kind === 'room'
                        ? route.roomCode
                        : null
                  }
                  initialDifficulty={le99CreateDifficulty ?? 'india'}
                  authenticatedPseudo={profileAuth.profile?.pseudo ?? null}
                  onRoomCreated={(newCode) => {
                    cancelRoomCreation();
                    onNavigateRoom(newCode);
                  }}
                  onRequestCreateNew={() => {
                    setLe99CreateDifficulty('india');
                  }}
                  onExitHome={() => {
                    cancelRoomCreation();
                    onNavigateHome();
                  }}
                />
              )}
            </main>
          </>
        ) : null}

        {!isLe99SurfaceOpen && !isGameActive && !qgJoinOpen ? (
          <button
            type="button"
            inert={Boolean(activeDrawer)}
            aria-hidden={activeDrawer ? true : undefined}
            onClick={() => setActiveDrawer('players')}
            className="cel-outline-sm cel-press absolute right-3.5 z-[19] inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-surface-slate px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase tabular-nums"
            style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 64px)' }}
          >
            <UsersIcon size={18} className="text-primary-amber" />
            <span>{playerCount > 0 ? `Joueurs (${playerCount})` : 'Joueurs'}</span>
          </button>
        ) : null}

        {!isLe99SurfaceOpen && !isGameActive && !qgJoinOpen && installMode ? (
          <button
            type="button"
            inert={Boolean(activeDrawer)}
            aria-hidden={activeDrawer ? true : undefined}
            aria-label="Installer l’appli"
            onClick={() => {
              if (installMode === 'ios') setActiveDrawer('install');
              else void promptInstall();
            }}
            className="cel-outline-sm cel-press absolute left-3.5 z-[19] inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-primary-amber px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
            style={{ top: 'calc(max(12px, env(safe-area-inset-top)) + 58px)' }}
          >
            <DownloadIcon size={18} />
            <span>Installer</span>
          </button>
        ) : null}

        {/* Fixed Bottom Mechanical Dock (1 tap INV-3, hidden during active game) */}
        {!isGameActive ? (
          <nav
            inert={Boolean(activeDrawer)}
            aria-hidden={activeDrawer ? true : undefined}
            aria-label="Navigation principale"
            className="absolute right-3.5 left-3.5 z-20 grid grid-cols-[1.1fr_1.45fr_0.95fr] gap-2"
            style={{ bottom: 'max(14px, env(safe-area-inset-bottom))' }}
          >
            {isLe99SurfaceOpen ? (
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  cancelRoomCreation();
                  if (isRoomRoute) onNavigateHome();
                }}
                className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] bg-surface-slate px-2 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
              >
                <HomeIcon size={17} />
                <span>Taverne</span>
              </button>
            ) : (
              <button
                type="button"
                aria-expanded={qgJoinOpen}
                aria-label="Rejoindre un salon avec un code"
                onClick={() => {
                  setQgJoinError(null);
                  setQgJoinOpen((prev) => !prev);
                }}
                className={`cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] px-2 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase ${
                  qgJoinOpen ? 'bg-surface-slate-hi' : 'bg-surface-slate'
                }`}
              >
                <QrCodeIcon size={17} className="text-primary-amber" />
                <span>Code QR</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openCatalog('all')}
              className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] bg-primary-amber px-3 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase tabular-nums"
            >
              <GridIcon size={18} />
              <span>{totalCount} Jeux</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQgJoinOpen(false);
                setQgJoinError(null);
                setSelectedGameId(null);
                setActiveDrawer('bar');
              }}
              className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] bg-surface-slate px-2 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
            >
              <BeerIcon size={17} />
              <span>Bar</span>
            </button>
          </nav>
        ) : null}

        {/* Single-level Modal Drawer (never stacked) */}
        {activeDrawer && drawerMeta ? (
          <div
            inert={isGameActive}
            aria-hidden={isGameActive ? true : undefined}
          >
            <button
              type="button"
              aria-label="Fermer le tiroir"
              onClick={() => closeDrawer()}
              className="absolute inset-0 z-30 cursor-pointer border-0 bg-ink-outline/55"
            />
            <section
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="drawer-title"
              className="cel-outline-drawer cel-drawer-enter absolute right-2.5 left-2.5 z-40 flex flex-col overflow-hidden rounded-[22px] bg-surface-slate text-ink-light"
              style={{
                bottom: drawerBottomStyle,
                maxHeight: maxDrawerHeightStyle,
              }}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b-[3px] border-ink-outline bg-surface-slate-hi px-4 py-3">
                <div className="min-w-0">
                  <h2
                    id="drawer-title"
                    className="truncate font-display text-[18px] font-black tracking-[0.02em] text-ink-light uppercase"
                  >
                    {drawerMeta.title}
                  </h2>
                  <p className="text-[14px] font-medium leading-[1.3] text-ink-muted">
                    {drawerMeta.subtitle}
                  </p>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => closeDrawer()}
                  aria-label="Fermer"
                  className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-diff-nico text-white"
                >
                  <CloseIcon size={19} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain p-4">
                {drawerStatusBanners}
                {activeDrawer === 'games' ? (
                  selectedGame ? (
                    <GameDetailView
                      game={selectedGame}
                      totalCount={totalCount}
                      isOnline={isOnline}
                      isAuthenticated={Boolean(profileAuth.profile)}
                      isFavorite={profileAuth.favorites.includes(selectedGame.slug)}
                      pendingSyncCount={profileAuth.pendingSyncCount}
                      favoriteError={favoriteError}
                      onToggleFavorite={(slug) => {
                        favoriteErrorGenRef.current += 1;
                        const gen = favoriteErrorGenRef.current;
                        setFavoriteError(null);
                        void profileAuth.toggleFavorite(slug).then((result) => {
                          if (!result.ok && favoriteErrorGenRef.current === gen) {
                            setFavoriteError(result.message);
                          }
                        });
                      }}
                      onBack={() => {
                        favoriteErrorGenRef.current += 1;
                        setFavoriteError(null);
                        setRestoreFocusGameId(selectedGame.id);
                        setSelectedGameId(null);
                      }}
                      onNavigateRoom={handleNavigateRoomFromDetail}
                      {...(isSupportedLocalGameSlug(selectedGame.slug)
                        ? {
                            renderCta: ({ game, selectedLevel }) => (
                              <LocalGameCta
                                onLaunch={() => {
                                  if (!isSupportedLocalGameSlug(game.slug)) return;
                                  clearLocalGameState(game.slug);
                                  setActiveLocalGame({
                                    game,
                                    slug: game.slug,
                                    initialDifficulty: selectedLevel,
                                    startedAtMs: Date.now(),
                                    isRestored: false,
                                  });
                                }}
                              />
                            ),
                          }
                        : isTabletopGameSlug(selectedGame.slug)
                          ? {
                              renderCta: ({ game, selectedLevel }) => (
                                <TabletopGameCta
                                  slug={selectedGame.slug as TabletopGameSlug}
                                  onLaunch={() => {
                                    if (!isTabletopGameSlug(game.slug)) return;
                                    clearTabletopGameState(game.slug);
                                    setActiveTabletopGame({
                                      game,
                                      slug: game.slug,
                                      initialDifficulty: selectedLevel,
                                      startedAtMs: Date.now(),
                                      isRestored: false,
                                    });
                                  }}
                                />
                              ),
                            }
                          : selectedGame.slug === RATO_GAME_SLUG
                          ? {
                              renderCta: () => (
                                <button
                                  type="button"
                                  disabled={!isOnline}
                                  onClick={() => {
                                    closeDrawer();
                                    setLe99CreateDifficulty(null);
                                    setIsCreatingRato(true);
                                  }}
                                  className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <QrCodeIcon size={18} />
                                  <span>Créer un salon QR</span>
                                </button>
                              ),
                            }
                          : selectedGame.slug === 'le-99'
                          ? {
                              renderCta: ({ selectedLevel }) => (
                                <button
                                  type="button"
                                  disabled={!isOnline}
                                  onClick={() => {
                                    const diff: Le99Difficulty =
                                      selectedLevel === 'souka' ||
                                      selectedLevel === 'india' ||
                                      selectedLevel === 'nico'
                                        ? selectedLevel
                                        : 'india';
                                    closeDrawer();
                                    setIsCreatingRato(false);
                                    setLe99CreateDifficulty(diff);
                                  }}
                                  className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <QrCodeIcon size={18} />
                                  <span>Créer un salon QR</span>
                                </button>
                              ),
                            }
                          : {})}
                    />
                  ) : (
                    <CatalogDrawer
                      games={CATALOG_GAMES}
                      query={catalogQuery}
                      filter={catalogFilter}
                      isAuthenticated={Boolean(profileAuth.profile)}
                      favoriteSlugs={profileAuth.favorites}
                      pendingSyncCount={profileAuth.pendingSyncCount}
                      favoriteError={favoriteError}
                      restoreFocusGameId={restoreFocusGameId}
                      onFocusRestored={() => setRestoreFocusGameId(null)}
                      onQueryChange={setCatalogQuery}
                      onFilterChange={setCatalogFilter}
                      onSelectGame={handleSelectGame}
                      onToggleFavorite={(slug) => {
                        favoriteErrorGenRef.current += 1;
                        const gen = favoriteErrorGenRef.current;
                        setFavoriteError(null);
                        void profileAuth.toggleFavorite(slug).then((result) => {
                          if (!result.ok && favoriteErrorGenRef.current === gen) {
                            setFavoriteError(result.message);
                          }
                        });
                      }}
                    />
                  )
                ) : activeDrawer === 'guide' ? (
                  <WelcomeGuideDrawer
                    totalCount={totalCount}
                    playableCount={playableCount}
                    profile={profileAuth.profile}
                    authLoading={profileAuth.authLoading}
                    isOnline={isOnline}
                    dbUnavailable={profileAuth.dbUnavailable}
                    googleEnabled={profileAuth.googleEnabled}
                    oauthError={profileAuth.oauthError}
                    onStepChange={(nextStep) => {
                      guideStepRef.current = nextStep;
                    }}
                    onStartGoogleAuth={() => {
                      markWelcomeGuideSeen(safeStorage);
                      authEndedInDrawerRef.current = false;
                      void profileAuth.startGoogleAuth();
                    }}
                    onContinueAsGuest={() => {
                      closeDrawer('guest_continue');
                    }}
                    onFinish={() => {
                      closeDrawer();
                    }}
                    onSkip={() => {
                      closeDrawer();
                    }}
                  />
                ) : activeDrawer === 'players' ? (
                  <PlayersStart onDone={() => closeDrawer()} />
                ) : activeDrawer === 'install' ? (
                  <InstallGuide onDone={() => closeDrawer()} />
                ) : activeDrawer === 'bar' ? (
                  <BarDrawer
                    recipes={CATALOG_RECIPES}
                    onReturnHome={() => {
                      closeDrawer();
                      if (isRoomRoute) onNavigateHome();
                    }}
                  />
                ) : (
                  <ProfileDrawer
                    profile={profileAuth.profile}
                    sessions={profileAuth.sessions}
                    pendingSyncCount={profileAuth.pendingSyncCount}
                    authLoading={profileAuth.authLoading}
                    isOnline={isOnline}
                    dbUnavailable={profileAuth.dbUnavailable}
                    googleEnabled={profileAuth.googleEnabled}
                    oauthError={profileAuth.oauthError}
                    onStartGoogleAuth={() => {
                      authEndedInDrawerRef.current = false;
                      void profileAuth.startGoogleAuth();
                    }}
                    onSaveProfile={profileAuth.saveProfile}
                    onSignOut={async () => {
                      authEndedInDrawerRef.current = true;
                      await profileAuth.signOut();
                    }}
                    onDeleteAccount={async () => {
                      const result = await profileAuth.deleteAccount();
                      if (result.ok) {
                        authEndedInDrawerRef.current = true;
                      }
                      return result;
                    }}
                    onContinueAsGuest={() => {
                      closeDrawer('guest_continue');
                    }}
                    onOpenGuide={() => {
                      clearOAuthError();
                      setSelectedGameId(null);
                      guideStepRef.current = 0;
                      setActiveDrawer('guide');
                    }}
                  />
                )}
              </div>
            </section>
          </div>
        ) : null}

        {activeLocalGame ? (
          <LocalGameHost
            game={activeLocalGame.game}
            slug={activeLocalGame.slug}
            initialDifficulty={activeLocalGame.initialDifficulty}
            startedAtMs={activeLocalGame.startedAtMs}
            isRestored={activeLocalGame.isRestored}
            isAuthenticated={Boolean(profileAuth.profile)}
            onArchiveSession={profileAuth.recordGameSession}
            onExit={() => setActiveLocalGame(null)}
          />
        ) : null}

        {activeTabletopGame ? (
          <TabletopGameHost
            game={activeTabletopGame.game}
            slug={activeTabletopGame.slug}
            initialDifficulty={activeTabletopGame.initialDifficulty}
            startedAtMs={activeTabletopGame.startedAtMs}
            isRestored={activeTabletopGame.isRestored}
            isAuthenticated={Boolean(profileAuth.profile)}
            onArchiveSession={profileAuth.recordGameSession}
            onExit={() => setActiveTabletopGame(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
