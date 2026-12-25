import { ArrowLeftIcon, ShieldIcon } from '../../components/Icons.js';

interface LegalPrivacyViewProps {
  onBack: () => void;
}

export function LegalPrivacyView({ onBack }: LegalPrivacyViewProps) {
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={onBack}
        className="cel-outline-sm cel-press inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold text-ink-light uppercase"
      >
        <ArrowLeftIcon size={16} />
        <span>Retour au profil</span>
      </button>

      <article className="cel-outline-sm flex flex-col gap-3 rounded-[14px] bg-surface-night p-4 text-ink-light">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink-outline bg-surface-slate-hi text-primary-amber">
            <ShieldIcon size={16} />
          </span>
          <h3 className="font-display text-[17px] font-black text-primary-amber uppercase">
            Mentions légales &amp; Confidentialité
          </h3>
        </div>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Éditeur et objet
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            La Taverne (Cats Drink Industries) est une application web gratuite de jeux de soirée
            et de recettes de cocktails réservée aux personnes majeures (18+). L&apos;abus
            d&apos;alcool est dangereux pour la santé, à consommer avec modération.
          </p>
        </section>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Données collectées (compte optionnel)
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            Aucun compte n&apos;est obligatoire pour jouer. En cas de connexion volontaire avec
            Google, seules les données nécessaires au fonctionnement sont conservées : identifiant
            technique, adresse e-mail, pseudo choisi, avatar statique sélectionné, favoris,
            historique de parties terminées (jeu, durée, nombre de joueurs et ton résultat, jamais
            celui des autres) et retours envoyés dans la boîte à idées &amp; bugs
            (visibles par les autres joueurs connectés sans ton adresse e-mail).
          </p>
        </section>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Cookies &amp; stockage local
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            Des cookies strictement nécessaires (HttpOnly, Secure) maintiennent la session
            connectée. Le stockage local mémorise la validation 18+, les noms de joueurs saisis (jamais
            envoyés au serveur), le cache hors-ligne et le
            tampon de mesures d&apos;usage anonymisées (sans nom ni e-mail).
          </p>
        </section>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Vos droits RGPD
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            Conformément au RGPD, vous pouvez modifier votre pseudo et avatar à tout moment, vous
            déconnecter (ce qui purge le cache local de cet appareil) ou supprimer définitivement
            votre compte et toutes les données associées depuis le tiroir Profil.
          </p>
        </section>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Hébergement &amp; base dédiée
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            Hébergement sur serveur privé Netcup en Europe derrière chiffrement HTTPS. Aucune
            donnée personnelle n&apos;est vendue ni transmise à des régies publicitaires.
          </p>
        </section>

        <section className="flex flex-col gap-1">
          <h4 className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Contact
          </h4>
          <p className="text-[14px] font-medium leading-[1.45] text-ink-muted">
            Pour toute question sur vos données personnelles, adressez-vous au responsable du
            service Cats Drink Industries via le domaine officiel{' '}
            <span className="font-mono text-[13px] font-bold text-primary-amber">
              cdi.bouletech.com
            </span>
            .
          </p>
        </section>
      </article>
    </div>
  );
}
