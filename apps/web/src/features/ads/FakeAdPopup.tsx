import { useState, type RefObject } from 'react';
import { CATALOG_RECIPES } from '@cdi/shared/catalog';
import { setFakeAdsEnabled } from './fakeAdsSetting.js';
import { FAKE_AD_GUARD_MS } from './fakeAdTiming.js';

const ADS = CATALOG_RECIPES.filter((recipe) => recipe.poster);
let nextAdIndex = Math.floor(Math.random() * Math.max(1, ADS.length));

interface FakeAdPopupProps {
  dialogRef: RefObject<HTMLDivElement | null>;
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

/** Fausse pub plein écran d'un cocktail maison. */
export function FakeAdPopup({ dialogRef, closeRef, onClose }: FakeAdPopupProps) {
  const [shownAt] = useState(() => Date.now());
  const [ad] = useState(() => {
    const current = ADS[nextAdIndex % Math.max(1, ADS.length)];
    nextAdIndex += 1;
    return current;
  });
  if (!ad) return null;

  const guarded = (action: () => void) => () => {
    if (Date.now() - shownAt >= FAKE_AD_GUARD_MS) action();
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Fausse pub : ${ad.name}`}
      className="absolute inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-surface-night p-4 text-center"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
      }}
    >
      <p className="font-mono text-[13px] font-bold text-ink-muted">Fausse pub</p>
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <img
          src={ad.poster}
          alt={`Affiche du cocktail ${ad.name}`}
          width={640}
          height={640}
          className="cel-outline-md h-auto w-full rounded-[18px]"
        />
        <div>
          <h2 className="font-display text-[30px] font-black leading-[1.1] text-primary-amber uppercase">
            {ad.name}
          </h2>
          <p className="mt-1.5 text-[18px] font-bold text-ink-light">
            {ad.ingredients.map((ingredient) => ingredient.name).join(', ')}
          </p>
        </div>
      </div>
      <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
        L&apos;abus d&apos;alcool est dangereux pour la santé, à consommer avec modération.
      </p>
      <div className="flex flex-col gap-2.5">
        <button
          ref={closeRef}
          type="button"
          onClick={guarded(onClose)}
          className="cel-outline-md cel-press min-h-[54px] w-full shrink-0 cursor-pointer rounded-[14px] bg-primary-amber px-4 font-display text-[17px] font-black text-ink-on-amber uppercase"
        >
          Fermer la pub
        </button>
        <button
          type="button"
          onClick={guarded(() => {
            setFakeAdsEnabled(false);
            onClose();
          })}
          className="min-h-[44px] w-full cursor-pointer text-[14px] font-bold text-ink-muted underline"
        >
          Ne plus voir de fausses pubs
        </button>
      </div>
    </div>
  );
}
