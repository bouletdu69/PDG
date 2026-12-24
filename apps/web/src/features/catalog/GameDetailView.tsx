import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  getDefaultVariantLevel,
  getGameModeBadge,
  getGameZoneLabel,
  getVariantLabel,
  getVariantShortLabel,
  type DifficultyLevel,
  type GameEntry,
} from '@cdi/shared/catalog';
import {
  ArrowLeftIcon,
  DiceIcon,
  QrCodeIcon,
  StarIcon,
  UsersIcon,
  WifiOffIcon,
} from '../../components/Icons.js';
import { OFFLINE_ROOM_MESSAGE } from '../pwa/networkState.js';
import { parseJoinCodeSubmission, resolveSelectedVariant } from './catalogViewState.js';

export interface GameDetailCtaContext {
  readonly game: GameEntry;
  readonly selectedLevel: DifficultyLevel;
}

interface GameDetailViewProps {
  game: GameEntry;
  totalCount: number;
  isOnline?: boolean;
  isAuthenticated?: boolean;
  isFavorite?: boolean;
  pendingSyncCount?: number;
  favoriteError?: string | null;
  onToggleFavorite?: (gameSlug: string) => void;
  onBack: () => void;
  onNavigateRoom: (roomCode: string) => void;
  renderCta?: (context: GameDetailCtaContext) => ReactNode;
}

const VARIANT_BUTTON_STYLES: Record<DifficultyLevel, string> = {
  souka: 'bg-diff-souka text-white',
  india: 'bg-diff-india text-ink-on-amber',
  nico: 'bg-diff-nico text-white',
  unique: 'bg-surface-slate-hi text-ink-light',
};

export function GameDetailView({
  game,
  totalCount,
  isOnline = true,
  isAuthenticated = false,
  isFavorite = false,
  pendingSyncCount = 0,
  favoriteError = null,
  onToggleFavorite,
  onBack,
  onNavigateRoom,
  renderCta,
}: GameDetailViewProps) {
  const [selectedLevel, setSelectedLevel] = useState<DifficultyLevel>(() =>
    getDefaultVariantLevel(game),
  );
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const backButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setSelectedLevel(getDefaultVariantLevel(game));
    setJoinCode('');
    setJoinError(null);
    backButtonRef.current?.focus();
  }, [game]);

  const activeVariant = resolveSelectedVariant(game, selectedLevel);
  const isSingleVariant = game.variants.length === 1;
  const isMulti = game.mode === 'jouable_multi';

  const handleJoinSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseJoinCodeSubmission(joinCode);
    if (!parsed.ok) {
      setJoinError(parsed.message);
      return;
    }
    setJoinError(null);
    onNavigateRoom(parsed.code);
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Return & favorite row */}
      <div className="flex items-center justify-between gap-2">
        <button
          ref={backButtonRef}
          type="button"
          onClick={onBack}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-[12px] bg-surface-slate-hi px-3.5 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase tabular-nums"
        >
          <ArrowLeftIcon size={17} />
          <span>{totalCount} Jeux</span>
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
            className={`cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-[12px] px-3 font-display text-[14px] font-extrabold tracking-[0.02em] uppercase ${
              isFavorite
                ? 'bg-primary-amber text-ink-on-amber'
                : 'bg-surface-slate-hi text-ink-light'
            }`}
          >
            <StarIcon size={18} filled={isFavorite} />
            <span>{isFavorite ? 'Favori' : 'Épingler'}</span>
          </button>
        ) : null}
      </div>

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

      {/* Metadata strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase">
          {getGameModeBadge(game.mode)}
        </span>
        <span className="rounded-[8px] border-2 border-ink-outline bg-surface-slate-hi px-2.5 py-1 font-mono text-[12px] font-bold text-ink-light uppercase">
          {getGameZoneLabel(game.zone)}
        </span>
        <span className="inline-flex items-center gap-1 rounded-[8px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 font-mono text-[12px] font-bold text-ink-muted tabular-nums">
          <UsersIcon size={14} />
          {game.minPlayers}–{game.maxPlayers}
        </span>
      </div>

      {/* Summary & material */}
      <div className="cel-outline-sm rounded-[14px] bg-surface-paper p-3.5 text-ink-paper">
        <p className="text-[15px] font-medium leading-[1.44] text-ink-paper">
          {game.shortDescription}
        </p>
        <p className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink-paper-soft">
          <DiceIcon size={16} />
          <span>Matériel : {game.material}</span>
        </p>
      </div>

      {/* Variant selector or Règle unique badge */}
      {isSingleVariant ? (
        <div className="flex items-center gap-2">
          <span className="rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate-hi px-3 py-1.5 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase shadow-[0_3px_0_#0e0b14]">
            Règle unique
          </span>
        </div>
      ) : (
        <div
          role="group"
          aria-label="Choisir la variante"
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${game.variants.length}, minmax(0, 1fr))` }}
        >
          {game.variants.map((variant) => {
            const active = activeVariant?.level === variant.level;
            return (
              <button
                key={variant.level}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedLevel(variant.level)}
                className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[12px] border-[2.5px] px-2 font-display text-[14px] font-black tracking-[0.02em] uppercase shadow-[0_3px_0_#0e0b14] ${
                  VARIANT_BUTTON_STYLES[variant.level]
                } ${active ? 'border-ink-light ring-2 ring-ink-light/70' : 'border-ink-outline opacity-85'}`}
              >
                {getVariantShortLabel(variant.level)}
              </button>
            );
          })}
        </div>
      )}

      {/* Active rules panel */}
      {activeVariant ? (
        <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-night p-4">
          <div className="flex flex-col gap-1">
            <h3 className="font-display text-[16px] font-extrabold text-primary-amber uppercase">
              {getVariantLabel(activeVariant.level)}
            </h3>
            <p className="text-[14px] font-semibold leading-[1.4] text-ink-light">
              {activeVariant.summary}
            </p>
          </div>
          <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-[15px] font-medium leading-[1.46] text-ink-muted">
            {activeVariant.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Extensible CTA Slot (consumed by E03 local engines and E04 Le 99 rooms) */}
      <div data-slot="game-cta" className="flex flex-col gap-3">
        {isMulti ? (
          <div className="cel-outline-sm flex flex-col gap-3 rounded-[14px] bg-surface-slate-hi p-4">
            {renderCta ? (
              renderCta({ game, selectedLevel: activeVariant?.level ?? selectedLevel })
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-[14px] border-[2.5px] border-ink-outline bg-surface-night px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-muted uppercase opacity-80"
              >
                Créer un salon QR · Bientôt (E04)
              </button>
            )}
            <div className="flex items-center gap-2 pt-1">
              <QrCodeIcon size={18} className="text-primary-amber" />
              <h4 className="font-display text-[15px] font-black tracking-[0.02em] text-ink-light uppercase">
                Rejoindre avec un code
              </h4>
            </div>
            {!isOnline ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 py-2.5 text-[14px] font-semibold leading-[1.35] text-ink-light"
              >
                <WifiOffIcon size={16} className="shrink-0 text-diff-india" />
                <span>{OFFLINE_ROOM_MESSAGE}</span>
              </div>
            ) : null}
            <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  disabled={!isOnline}
                  value={joinCode}
                  onChange={(event) => {
                    const sanitized = event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 6);
                    setJoinCode(sanitized);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Ex. K9PX"
                  aria-label="Code du salon QR"
                  className="h-12 flex-1 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 font-mono text-[16px] font-bold tracking-[0.14em] text-primary-amber uppercase placeholder:tracking-normal placeholder:text-ink-muted/70 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!isOnline}
                  className="cel-outline-md cel-press inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-primary-amber px-4 font-display text-[14px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Entrer
                </button>
              </div>
              {joinError ? (
                <p
                  role="alert"
                  className="rounded-[10px] border-2 border-ink-outline bg-diff-nico px-3 py-2 text-[14px] font-semibold leading-[1.35] text-white"
                >
                  {joinError}
                </p>
              ) : null}
            </form>
          </div>
        ) : renderCta ? (
          renderCta({ game, selectedLevel: activeVariant?.level ?? selectedLevel })
        ) : game.mode === 'jouable_local' ? (
          <div className="cel-outline-sm rounded-[14px] bg-surface-slate-hi p-3.5 text-center">
            <p className="text-[14px] font-semibold text-ink-light">
              Mode <span className="font-mono text-primary-amber">1 tel</span> prévu dans la
              prochaine étape (E03).
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
