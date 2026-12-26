import type { RecipeEntry } from '@cdi/shared/catalog';
import { getVariantShortLabel } from '@cdi/shared/catalog';
import { BeerIcon } from '../../components/Icons.js';

interface BarDrawerProps {
  recipes: readonly RecipeEntry[];
  onReturnHome: () => void;
}

export function BarDrawer({ recipes, onReturnHome }: BarDrawerProps) {
  return (
    <div className="flex flex-col gap-3">
      {recipes.length === 0 ? (
        <div className="cel-outline-sm flex flex-col items-center gap-2.5 rounded-[14px] bg-surface-night p-5 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-[12px] border-[2.5px] border-ink-outline bg-accent-copper text-ink-on-copper">
            <BeerIcon size={22} />
          </span>
          <p className="font-display text-[17px] font-black text-primary-amber">
            L&apos;ardoise du Bar arrive bientôt.
          </p>
          <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
            Les recettes de cocktails maison seront ajoutées dès qu&apos;elles seront validées par la bande.
          </p>
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {recipes.map((recipe) => (
            <li
              key={recipe.id}
              className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-night p-4"
            >
              {recipe.poster ? (
                <img
                  src={recipe.poster}
                  alt={`Affiche du cocktail ${recipe.name}`}
                  width={640}
                  height={640}
                  loading="lazy"
                  className="h-auto w-full rounded-[10px] border-2 border-ink-outline"
                />
              ) : null}
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-[16px] font-extrabold tracking-[0.02em] text-primary-amber uppercase">
                  {recipe.name}
                </h3>
                {recipe.intensity ? (
                  <span className="shrink-0 rounded-[8px] border-2 border-ink-outline bg-surface-slate-hi px-2 py-0.5 font-mono text-[12px] font-bold text-ink-light uppercase">
                    {getVariantShortLabel(recipe.intensity)}
                  </span>
                ) : null}
              </div>
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[14px] text-ink-light">
                {recipe.ingredients.map((ingredient) => (
                  <li key={ingredient.name}>
                    {ingredient.name}
                    {ingredient.doseCl === undefined && !ingredient.dose ? null : (
                      <strong className="font-extrabold text-primary-amber">
                        {ingredient.dose ? ` ${ingredient.dose}` : ` ${ingredient.doseCl} cl`}
                      </strong>
                    )}
                  </li>
                ))}
              </ul>
              {recipe.instructions ? (
                <p className="text-[14px] leading-[1.42] text-ink-muted">{recipe.instructions}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={onReturnHome}
        className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
      >
        Retour à la Taverne
      </button>
    </div>
  );
}
