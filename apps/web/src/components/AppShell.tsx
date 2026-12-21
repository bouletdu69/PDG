import { useEffect, useRef, useState } from 'react';
import { getCatalogCounts } from '@cdi/shared/catalog';
import type { AppRoute } from '../lib/routeParser.js';
import type { TavernZoneId } from '../lib/sceneProjection.js';
import { TavernScene } from '../features/tavern/TavernScene.js';
import {
  ArrowLeftIcon,
  BeerIcon,
  CloseIcon,
  GridIcon,
  HomeIcon,
  QrCodeIcon,
  UserIcon,
} from './Icons.js';

export type ActiveDrawer = null | 'bar' | 'table' | 'canape' | 'games' | 'profile';

interface AppShellProps {
  route: AppRoute;
  onNavigateHome: () => void;
}

const DRAWER_COPY: Record<
  Exclude<ActiveDrawer, null>,
  { title: string; subtitle: string; body: string; note: string }
> = {
  bar: {
    title: 'Le Bar',
    subtitle: 'Ardoise maison',
    body: "L'ardoise du Bar arrive bientôt.",
    note: 'Les recettes de cocktails maison seront importées à la prochaine étape sans aucune recette fictive.',
  },
  table: {
    title: 'Table de jeu',
    subtitle: 'Jeux de cartes et dés',
    body: 'Catalogue en préparation.',
    note: 'Les fiches de règles de la Table arrivent très vite.',
  },
  canape: {
    title: 'Coin canapé',
    subtitle: 'Jeux oraux et ambiance',
    body: 'Catalogue en préparation.',
    note: 'Les fiches de règles du Canapé arrivent très vite.',
  },
  games: {
    title: 'Catalogue des jeux',
    subtitle: 'Accès rapide 1 tap',
    body: 'Catalogue en préparation.',
    note: "La recherche normalisée et les fiches détaillées seront branchées à l'étape suivante.",
  },
  profile: {
    title: 'Invité · Tout est ouvert',
    subtitle: 'Connexion optionnelle',
    body: 'Connecte-toi bientôt pour garder ton perso et tes favoris.',
    note: "Aucun compte n'est requis pour parcourir La Taverne, les règles ou rejoindre un salon QR.",
  },
};

export function AppShell({ route, onNavigateHome }: AppShellProps) {
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const wasDrawerOpenRef = useRef(false);
  const { totalCount } = getCatalogCounts();

  useEffect(() => {
    const isOpen = activeDrawer !== null;
    if (isOpen && !wasDrawerOpenRef.current) {
      const active = document.activeElement;
      lastFocusedRef.current = active instanceof HTMLElement ? active : null;
      closeBtnRef.current?.focus();
    } else if (!isOpen && wasDrawerOpenRef.current) {
      const prev = lastFocusedRef.current;
      lastFocusedRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
    wasDrawerOpenRef.current = isOpen;
  }, [activeDrawer]);

  useEffect(() => {
    if (!activeDrawer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveDrawer(null);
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
  }, [activeDrawer]);

  const handleOpenZone = (zone: TavernZoneId) => {
    setActiveDrawer(zone);
  };

  const drawerContent = activeDrawer ? DRAWER_COPY[activeDrawer] : null;
  const isRoomRoute = route.kind === 'room';

  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-surface-night">
      <div className="relative h-[100dvh] w-full max-w-[480px] overflow-hidden bg-surface-night">
        {/* Background tavern 2.5D scene */}
        <TavernScene dimmed={Boolean(activeDrawer) || isRoomRoute} onSelectZone={handleOpenZone} />

        {/* Fixed Top HUD */}
        <header
          inert={Boolean(activeDrawer)}
          aria-hidden={activeDrawer ? true : undefined}
          className="pointer-events-none absolute right-3.5 left-3.5 z-20 flex items-center justify-between gap-2"
          style={{ top: 'max(12px, env(safe-area-inset-top))' }}
        >
          <div className="cel-outline-sm pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-surface-slate py-1.5 pr-3 pl-2">
            <span className="rounded-[8px] border-2 border-ink-outline bg-diff-nico px-1.5 py-0.5 font-mono text-[12px] font-bold tracking-[0.3px] text-white tabular-nums">
              18+
            </span>
            <span className="font-display text-[15px] font-black tracking-[0.02em] text-ink-light uppercase">
              La Taverne
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveDrawer('profile')}
            aria-label="Ouvrir le tiroir Invité et Profil"
            className="cel-outline-sm cel-press pointer-events-auto inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[14px] bg-primary-amber px-3 font-display text-[13px] font-black tracking-[0.03em] text-ink-on-amber uppercase"
          >
            <UserIcon size={17} />
            <span>INVITÉ</span>
          </button>
        </header>

        {/* Preserved /room/:code deep-link destination */}
        {isRoomRoute ? (
          <>
            <div
              className="pointer-events-none absolute inset-0 z-[15] bg-ink-outline/45"
              aria-hidden="true"
            />
            <main
              inert={Boolean(activeDrawer)}
              aria-hidden={activeDrawer ? true : undefined}
              className="pointer-events-none absolute inset-x-3.5 z-20 flex flex-col overflow-y-auto py-2"
              style={{
                top: 'calc(max(12px, env(safe-area-inset-top)) + 56px)',
                bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 60px)',
              }}
            >
              <section
                aria-labelledby="room-route-title"
                className="cel-outline-drawer pointer-events-auto my-auto flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
              >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-ink-outline bg-diff-souka px-2.5 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-white uppercase">
                  <QrCodeIcon size={15} />
                  Salon QR
                </span>
                <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber tabular-nums">
                  {route.roomCode}
                </span>
              </div>

              <h1
                id="room-route-title"
                className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
              >
                Salon {route.roomCode} prêt
              </h1>

              <p className="text-[15px] font-medium leading-[1.46] text-ink-muted">
                Ton lien profond a été conservé après la vérification 18+. Le module multijoueur
                temps réel du 99 sera connecté dans l&apos;épique dédié.
              </p>

              <button
                type="button"
                onClick={onNavigateHome}
                className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
              >
                <ArrowLeftIcon size={18} />
                <span>Retour à la Taverne</span>
              </button>
              </section>
            </main>
          </>
        ) : null}

        {/* Fixed Bottom Mechanical Dock (1 tap INV-3) */}
        <nav
          inert={Boolean(activeDrawer)}
          aria-hidden={activeDrawer ? true : undefined}
          aria-label="Navigation principale"
          className="absolute right-3.5 left-3.5 z-20 grid grid-cols-[1fr_1.5fr_1fr] gap-2"
          style={{ bottom: 'max(14px, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveDrawer(null);
              if (isRoomRoute) onNavigateHome();
            }}
            className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate px-2 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            <HomeIcon size={17} />
            <span>QG</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('games')}
            className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-primary-amber px-3 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase tabular-nums"
          >
            <GridIcon size={18} />
            <span>{totalCount} Jeux</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('bar')}
            className="cel-outline-md cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate px-2 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            <BeerIcon size={17} />
            <span>Bar</span>
          </button>
        </nav>

        {/* Single-level Modal Drawer */}
        {activeDrawer && drawerContent ? (
          <>
            <button
              type="button"
              aria-label="Fermer le tiroir"
              onClick={() => setActiveDrawer(null)}
              className="absolute inset-0 z-30 cursor-pointer border-0 bg-ink-outline/55"
            />
            <section
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="drawer-title"
              className="cel-outline-drawer cel-drawer-enter absolute right-2.5 left-2.5 z-40 flex max-h-[80dvh] flex-col overflow-hidden rounded-[22px] bg-surface-slate text-ink-light"
              style={{ bottom: 'max(14px, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between gap-2 border-b-[3px] border-ink-outline bg-surface-slate-hi px-4 py-3">
                <div className="min-w-0">
                  <h2
                    id="drawer-title"
                    className="truncate font-display text-[18px] font-black tracking-[0.02em] text-ink-light uppercase"
                  >
                    {drawerContent.title}
                  </h2>
                  <p className="text-[14px] font-medium leading-[1.3] text-ink-muted">
                    {drawerContent.subtitle}
                  </p>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  aria-label="Fermer"
                  className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-diff-nico text-white"
                >
                  <CloseIcon size={19} />
                </button>
              </div>

              <div className="flex flex-col gap-3 overflow-y-auto p-4">
                <div className="cel-outline-sm rounded-[14px] bg-surface-night p-4">
                  <p className="font-display text-[16px] font-extrabold text-primary-amber">
                    {drawerContent.body}
                  </p>
                  <p className="mt-1.5 text-[14px] font-medium leading-[1.42] text-ink-muted">
                    {drawerContent.note}
                  </p>
                </div>

                {activeDrawer === 'profile' ? (
                  <button
                    type="button"
                    onClick={() => setActiveDrawer(null)}
                    className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
                  >
                    Continuer en Invité
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDrawer(null);
                      if (isRoomRoute) onNavigateHome();
                    }}
                    className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
                  >
                    Retour à la Taverne
                  </button>
                )}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
