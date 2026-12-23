import { useEffect, useState } from 'react';
import { CATALOG_RECIPES } from '@cdi/shared/catalog';
import { setFakeAdsEnabled, useFakeAdsEnabled } from './fakeAdsSetting.js';

export const FAKE_AD_ROTATION_MS = 45_000;

const ADS = CATALOG_RECIPES.filter((recipe) => recipe.poster);

/**
 * Fausse pub d'un cocktail maison, placée sous le jeu : elle ne recouvre jamais
 * un bouton et ne décale rien au-dessus d'elle.
 */
export function FakeAdBanner() {
  const enabled = useFakeAdsEnabled();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * Math.max(1, ADS.length)));
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!enabled || expanded || ADS.length < 2) return;
    const timer = window.setInterval(
      () => setIndex((prev) => (prev + 1) % ADS.length),
      FAKE_AD_ROTATION_MS,
    );
    return () => window.clearInterval(timer);
  }, [enabled, expanded]);

  const ad = ADS[index];
  if (!enabled || !ad) return null;

  return (
    <aside
      aria-label="Fausse pub"
      className="cel-outline-sm mt-4 flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-2.5"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-[64px] w-full cursor-pointer items-center gap-3 text-left"
      >
        {expanded ? null : (
          <img
            src={ad.poster}
            alt=""
            width={64}
            height={64}
            className="h-16 w-16 shrink-0 rounded-[10px] border-2 border-ink-outline object-cover"
          />
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[12px] font-bold text-ink-muted uppercase">
            Fausse pub
          </span>
          <span className="block truncate font-display text-[16px] font-black text-primary-amber uppercase">
            {ad.name}
          </span>
          <span className="block truncate text-[14px] font-medium text-ink-light">
            {ad.ingredients.join(', ')}
          </span>
        </span>
        <span className="shrink-0 font-mono text-[12px] font-bold text-ink-light uppercase">
          {expanded ? 'Réduire' : 'Voir'}
        </span>
      </button>

      {expanded ? (
        <>
          <img
            src={ad.poster}
            alt={`Affiche du cocktail ${ad.name}`}
            width={640}
            height={640}
            className="h-auto w-full rounded-[12px] border-2 border-ink-outline"
          />
          <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
            L&apos;abus d&apos;alcool est dangereux pour la santé, à consommer avec modération.
          </p>
          <button
            type="button"
            onClick={() => setFakeAdsEnabled(false)}
            className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold text-ink-light uppercase"
          >
            Couper les fausses pubs
          </button>
        </>
      ) : null}
    </aside>
  );
}
