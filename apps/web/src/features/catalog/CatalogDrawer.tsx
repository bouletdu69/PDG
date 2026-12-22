import { useEffect, useRef } from 'react';
import {
  filterCatalogGames,
  getCatalogCounts,
  getGameModeBadge,
  type CatalogFilter,
  type GameEntry,
} from '@cdi/shared/catalog';
import { CloseIcon, SearchIcon, StarIcon } from '../../components/Icons.js';
import { getCatalogEmptyState, pinFavoriteGames } from './catalogViewState.js';

interface CatalogDrawerProps {
  games: readonly GameEntry[];
  query: string;
  filter: CatalogFilter;
  isAuthenticated?: boolean;
  favoriteSlugs?: readonly string[];
  pendingSyncCount?: number;
  favoriteError?: string | null;
  restoreFocusGameId?: string | null;
  onFocusRestored?: () => void;
  onQueryChange: (next: string) => void;
  onFilterChange: (next: CatalogFilter) => void;
  onSelectGame: (game: GameEntry) => void;
  onToggleFavorite?: (gameSlug: string) => void;
}

export function CatalogDrawer({
  games,
  query,
  filter,
  isAuthenticated = false,
  favoriteSlugs = [],
  pendingSyncCount = 0,
  favoriteError = null,
  restoreFocusGameId,
  onFocusRestored,
  onQueryChange,
  onFilterChange,
  onSelectGame,
  onToggleFavorite,
}: CatalogDrawerProps) {
  const { totalCount, playableCount } = getCatalogCounts(games);
  const { items: filteredItems } = filterCatalogGames(games, query, filter);
  const items = isAuthenticated ? pinFavoriteGames(filteredItems, favoriteSlugs) : filteredItems;
  const favoriteSet = new Set(isAuthenticated ? favoriteSlugs : []);
  const emptyState = getCatalogEmptyState(games, query, filter);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const gameBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (!restoreFocusGameId) return;
    const targetBtn = gameBtnRefs.current.get(restoreFocusGameId);
    if (targetBtn && targetBtn.isConnected) {
      targetBtn.focus();
    } else {
      searchInputRef.current?.focus();
    }
    onFocusRestored?.();
  }, [restoreFocusGameId, onFocusRestored]);

  const filterChips: readonly { readonly id: CatalogFilter; readonly label: string }[] = [
    { id: 'all', label: `Tous (${totalCount})` },
    { id: 'playable', label: `Sur tel (${playableCount})` },
    { id: 'table_de_jeu', label: 'Table' },
    { id: 'scene_canape', label: 'Canapé' },
  ];

  const handleClearSearch = () => {
    onQueryChange('');
    searchInputRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Search bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted">
            <SearchIcon size={18} />
          </span>
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Chercher un jeu..."
            aria-label="Chercher un jeu"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-12 w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night pr-3 pl-10 font-body text-[15px] font-medium text-ink-light placeholder:text-ink-muted/75"
          />
        </div>
        {query.length > 0 ? (
          <button
            type="button"
            onClick={handleClearSearch}
            aria-label="Effacer la recherche"
            className="cel-outline-sm cel-press grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-diff-nico text-white"
          >
            <CloseIcon size={19} />
          </button>
        ) : null}
      </div>

      {/* Filter chips */}
      <div
        role="group"
        aria-label="Filtrer les jeux"
        className="flex flex-wrap gap-2"
      >
        {filterChips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(chip.id)}
              className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center rounded-[12px] border-[2.5px] border-ink-outline px-3 font-display text-[12px] font-black tracking-[0.02em] uppercase tabular-nums shadow-[0_3px_0_#0e0b14] ${
                active
                  ? 'bg-primary-amber text-ink-on-amber'
                  : 'bg-surface-slate-hi text-ink-light'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Results list or ST-2 empty state */}
      {favoriteError ? (
        <p
          role="alert"
          className="cel-outline-sm rounded-[10px] bg-diff-nico px-3 py-2 text-[14px] font-semibold text-white"
        >
          {favoriteError}
        </p>
      ) : null}

      {isAuthenticated && pendingSyncCount > 0 ? (
        <p
          role="status"
          aria-live="polite"
          className="cel-outline-sm rounded-[10px] bg-surface-night px-3 py-2 text-[14px] font-medium text-ink-muted"
        >
          {pendingSyncCount} action{pendingSyncCount > 1 ? 's' : ''} en attente de synchronisation.
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {items.map((game) => {
            const isFavorite = favoriteSet.has(game.slug);
            return (
              <li key={game.id} className="flex items-stretch gap-2">
                <button
                  ref={(node) => {
                    if (node) {
                      gameBtnRefs.current.set(game.id, node);
                    } else {
                      gameBtnRefs.current.delete(game.id);
                    }
                  }}
                  type="button"
                  onClick={() => onSelectGame(game)}
                  className="cel-outline-sm cel-press flex min-h-[64px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-surface-paper px-3.5 py-3 text-left text-ink-paper"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[16px] font-black tracking-[0.02em] text-ink-paper uppercase">
                      {game.name}
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[14px] font-medium leading-[1.35] text-ink-paper-soft">
                      {game.shortDescription}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase whitespace-nowrap">
                      {getGameModeBadge(game.mode)}
                    </span>
                    <span className="font-mono text-[12px] font-bold text-ink-paper-soft uppercase">
                      {game.zone === 'table_de_jeu' ? 'Table' : 'Canapé'}
                    </span>
                  </div>
                </button>
                {isAuthenticated && onToggleFavorite ? (
                  <button
                    type="button"
                    aria-pressed={isFavorite}
                    aria-label={
                      isFavorite
                        ? `Retirer ${game.name} des favoris`
                        : `Ajouter ${game.name} aux favoris`
                    }
                    onClick={() => onToggleFavorite(game.slug)}
                    className={`cel-outline-sm cel-press grid min-h-[48px] w-12 shrink-0 cursor-pointer place-items-center rounded-[14px] ${
                      isFavorite
                        ? 'bg-primary-amber text-ink-on-amber'
                        : 'bg-surface-slate-hi text-ink-muted'
                    }`}
                  >
                    <StarIcon size={20} filled={isFavorite} />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div
          aria-live="polite"
          className="cel-outline-sm mt-1 flex flex-col items-center gap-3 rounded-[14px] bg-surface-night p-5 text-center"
        >
          <span className="text-primary-amber">
            <SearchIcon size={28} />
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="font-display text-[17px] font-black text-ink-light uppercase">
              {emptyState.displayQuery.length > 0
                ? `Aucun jeu pour “${emptyState.displayQuery}”.`
                : 'Aucun jeu dans ce filtre.'}
            </h3>
            <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
              {emptyState.kind === 'filtered_bounce'
                ? `Le filtre ${filter === 'playable' ? 'Sur tel' : filter === 'table_de_jeu' ? 'Table' : 'Canapé'} cache ${emptyState.globalMatchesCount} résultat${emptyState.globalMatchesCount > 1 ? 's' : ''} dans le reste de la Taverne.`
                : "Vérifie l'orthographe ou reviens à la liste complète."}
            </p>
          </div>

          {emptyState.kind === 'filtered_bounce' ? (
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="cel-outline-md cel-press inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase tabular-nums"
            >
              Chercher dans les {totalCount} jeux ({emptyState.globalMatchesCount})
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              if (emptyState.kind !== 'filtered_bounce') {
                onFilterChange('all');
              }
              searchInputRef.current?.focus();
            }}
            className={`cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] px-4 font-display text-[14px] font-extrabold tracking-[0.02em] uppercase ${
              emptyState.kind === 'filtered_bounce'
                ? 'bg-surface-slate-hi text-ink-light'
                : 'bg-primary-amber text-ink-on-amber'
            }`}
          >
            Effacer la recherche
          </button>
        </div>
      )}
    </div>
  );
}
