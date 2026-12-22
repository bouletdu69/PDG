import { useEffect, useRef, useState } from 'react';
import { OAUTH_ERROR_MESSAGE, type ProfileData } from '@cdi/shared/profile-client';
import {
  ArrowLeftIcon,
  BeerIcon,
  CardsIcon,
  CheckIcon,
  DiceIcon,
  FlameIcon,
  GridIcon,
  QrCodeIcon,
  ShieldIcon,
  UserIcon,
  WifiOffIcon,
} from '../../components/Icons.js';
import { AvatarArtwork } from '../profile/AvatarArtwork.js';

export type WelcomeGuideStep = 0 | 1 | 2;

export interface WelcomeGuideDrawerProps {
  totalCount: number;
  playableCount: number;
  profile: ProfileData | null;
  authLoading: boolean;
  isOnline: boolean;
  dbUnavailable: boolean;
  googleEnabled: boolean;
  oauthError?: string | null;
  initialStep?: WelcomeGuideStep;
  onStepChange?: (step: WelcomeGuideStep) => void;
  onStartGoogleAuth: () => void;
  onContinueAsGuest: () => void;
  onFinish: () => void;
  onSkip: () => void;
}

const STEP_LABELS: readonly string[] = ['Taverne', 'Modes', 'Compte'];

export function WelcomeGuideDrawer({
  totalCount,
  playableCount,
  profile,
  authLoading,
  isOnline,
  dbUnavailable,
  googleEnabled,
  oauthError = null,
  initialStep = 0,
  onStepChange,
  onStartGoogleAuth,
  onContinueAsGuest,
  onFinish,
  onSkip,
}: WelcomeGuideDrawerProps) {
  const [step, setStep] = useState<WelcomeGuideStep>(initialStep);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const prevStepRef = useRef<WelcomeGuideStep>(initialStep);
  const canAttemptAuth = isOnline && !dbUnavailable && googleEnabled;
  const authErrorToShow = oauthError ? OAUTH_ERROR_MESSAGE : null;

  const goToStep = (next: WelcomeGuideStep) => {
    setStep(next);
    onStepChange?.(next);
  };

  useEffect(() => {
    if (prevStepRef.current !== step) {
      prevStepRef.current = step;
      headingRef.current?.focus();
    }
  }, [step]);

  return (
    <div className="flex flex-col gap-3">
      {/* Progress bar / direct step navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Étapes du guide d'accueil"
        >
          {STEP_LABELS.map((label, index) => {
            const stepIndex = index as WelcomeGuideStep;
            const isCurrent = step === stepIndex;
            const isCompleted = step > stepIndex;
            return (
              <button
                key={label}
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Étape ${index + 1} sur 3 : ${label}`}
                onClick={() => goToStep(stepIndex)}
                className={`inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[12px] border-[2.5px] border-ink-outline px-2 font-mono text-[12px] font-bold tracking-[0.2px] transition-colors ${
                  isCurrent
                    ? 'bg-primary-amber text-ink-on-amber shadow-[0_3px_0_var(--color-ink-outline)]'
                    : isCompleted
                      ? 'bg-diff-souka text-white'
                      : 'bg-surface-slate-hi text-ink-muted'
                }`}
              >
                {isCompleted ? <CheckIcon size={13} /> : <span>{index + 1}</span>}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <span
          className="shrink-0 font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted tabular-nums"
          aria-hidden="true"
        >
          {step + 1}/3
        </span>
      </div>

      {step === 0 ? (
        <div className="flex flex-col gap-3">
          <div className="cel-outline-sm rounded-[14px] bg-surface-night p-4">
            <h3
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-[20px] font-black leading-[1.2] text-primary-amber outline-none"
            >
              Bienvenue dans La Taverne
            </h3>
            <p className="mt-1.5 text-[14px] font-medium leading-[1.45] text-ink-light">
              Tout pour lancer la soirée en un tap, gratuitement et sans compte obligatoire.
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-paper p-3 text-ink-paper">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-primary-amber text-ink-on-amber">
                <GridIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-black leading-[1.25]">
                  {totalCount} règles maison prêtes
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-paper-soft">
                  Recherche rapide, filtres par zone et variantes de soirée.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[8px] border-2 border-ink-outline bg-diff-souka px-2 py-0.5 font-mono text-[12px] font-bold text-white">
                    Souka
                  </span>
                  <span className="rounded-[8px] border-2 border-ink-outline bg-diff-india px-2 py-0.5 font-mono text-[12px] font-bold text-ink-on-amber">
                    India
                  </span>
                  <span className="rounded-[8px] border-2 border-ink-outline bg-diff-nico px-2 py-0.5 font-mono text-[12px] font-bold text-white">
                    Nico
                  </span>
                </div>
              </div>
            </li>

            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-slate-hi p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-accent-copper text-ink-on-copper">
                <BeerIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-extrabold text-ink-light">
                  3 zones et Le Bar
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-muted">
                  Touche la Table, le Canapé ou le Comptoir directement dans la scène.
                </p>
              </div>
            </li>

            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-slate-hi p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-surface-night text-diff-india">
                <WifiOffIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-extrabold text-ink-light">
                  Prêt même sans réseau
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-muted">
                  Les règles, Le Bar et les jeux locaux restent ouverts hors-ligne.
                </p>
              </div>
            </li>
          </ul>

          <div className="grid grid-cols-[1fr_1.6fr] gap-2 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
            >
              Passer
            </button>
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="cel-outline-md cel-press inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
            >
              Suivant
            </button>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <div className="cel-outline-sm rounded-[14px] bg-surface-night p-4">
            <h3
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-[20px] font-black leading-[1.2] text-primary-amber outline-none"
            >
              Deux façons de jouer
            </h3>
            <p className="mt-1.5 text-[14px] font-medium leading-[1.45] text-ink-light">
              {playableCount} jeux interactifs jouables sur téléphone, sans appli à installer.
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-paper p-3 text-ink-paper">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-surface-felt text-ink-light">
                <DiceIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-black leading-[1.25]">
                  Sur 1 téléphone (hors-ligne)
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-paper-soft">
                  Kinito, Précho, Finito, Jeu des duels, Chiffou-doigts, Chifoudoigt v2 et Wizz Wazz
                  Wouzz.
                </p>
              </div>
            </li>

            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-slate-hi p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-primary-amber text-ink-on-amber">
                <QrCodeIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-extrabold text-ink-light">
                  Le 99 en Multi QR
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-muted">
                  Crée un salon, partage le QR code ou le code court et joue à 2 jusqu&apos;à 10.
                </p>
              </div>
            </li>

            <li className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-slate-hi p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-surface-night text-diff-souka">
                <CardsIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[15px] font-extrabold text-ink-light">
                  Mains cachées et 4G tolérée
                </p>
                <p className="mt-0.5 text-[14px] font-medium leading-[1.38] text-ink-muted">
                  Maintiens appuyé pour voir tes cartes ; si ça coupe, ta main reste gardée 120 s.
                </p>
              </div>
            </li>
          </ul>

          <div className="flex flex-col gap-2 pt-1">
            <div className="grid grid-cols-[1fr_1.6fr] gap-2">
              <button
                type="button"
                onClick={() => goToStep(0)}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
              >
                <ArrowLeftIcon size={16} />
                <span>Retour</span>
              </button>
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="cel-outline-md cel-press inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
              >
                Suivant
              </button>
            </div>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-muted underline-offset-4 hover:text-ink-light hover:underline"
            >
              Passer le guide
            </button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-3">
          {profile ? (
            <>
              <div className="cel-outline-sm flex items-center gap-3 rounded-[14px] bg-surface-night p-4">
                <AvatarArtwork avatarId={profile.avatarId} size={52} />
                <div className="min-w-0">
                  <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="truncate font-display text-[18px] font-black text-primary-amber outline-none"
                  >
                    {profile.pseudo}
                  </h3>
                  <p className="mt-0.5 text-[14px] font-medium text-ink-muted">
                    Ton profil, tes favoris et ton historique sont déjà prêts.
                  </p>
                </div>
              </div>

              <div className="cel-outline-sm flex items-start gap-3 rounded-[14px] bg-surface-slate-hi p-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-diff-souka text-white">
                  <FlameIcon size={18} />
                </span>
                <p className="text-[14px] font-medium leading-[1.42] text-ink-light">
                  Tu pourras revoir ce guide à tout moment via le bouton ? en haut de l&apos;écran.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={onFinish}
                  className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
                >
                  Entrer dans La Taverne
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
                >
                  <ArrowLeftIcon size={16} />
                  <span>Retour</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {authErrorToShow ? (
                <div
                  role="alert"
                  className="cel-outline-sm rounded-[12px] bg-surface-slate-hi px-3.5 py-2.5 text-[14px] font-semibold text-ink-light"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-diff-nico"
                      aria-hidden="true"
                    />
                    <span>{authErrorToShow}</span>
                  </div>
                </div>
              ) : null}

              <div className="cel-outline-sm rounded-[14px] bg-surface-night p-4">
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border-2 border-ink-outline bg-surface-slate-hi text-primary-amber">
                    <UserIcon size={18} />
                  </span>
                  <h3
                    ref={headingRef}
                    tabIndex={-1}
                    className="font-display text-[18px] font-black leading-[1.2] text-primary-amber outline-none"
                  >
                    Connecte-toi pour garder ton perso et tes favoris
                  </h3>
                </div>
                <p className="mt-2 text-[14px] font-medium leading-[1.45] text-ink-light">
                  Invité · Tout est déjà ouvert ({totalCount} règles, Le Bar, 1 tel et Multi QR).
                  Un compte Google sauvegarde juste ton avatar, tes favoris et ton historique.
                </p>
              </div>

              {dbUnavailable ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="cel-outline-sm rounded-[12px] bg-surface-slate-hi px-3.5 py-2.5 text-[14px] font-medium text-ink-light"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-diff-india"
                      aria-hidden="true"
                    />
                    <span>Comptes momentanément indisponibles. Les jeux locaux restent ouverts.</span>
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                disabled={authLoading || !canAttemptAuth}
                onClick={onStartGoogleAuth}
                className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-paper px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-paper uppercase disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldIcon size={18} />
                <span>{authErrorToShow ? 'Réessayer maintenant' : 'Se connecter avec Google'}</span>
              </button>

              {!isOnline ? (
                <p className="text-center text-[14px] font-medium text-ink-muted">
                  Connexion internet requise pour Google.
                </p>
              ) : !authLoading && !dbUnavailable && !googleEnabled ? (
                <p className="text-center text-[14px] font-medium text-ink-muted">
                  Connexion Google indisponible pour le moment.
                </p>
              ) : null}

              <button
                type="button"
                onClick={onContinueAsGuest}
                className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
              >
                Continuer en Invité
              </button>

              <button
                type="button"
                onClick={() => goToStep(1)}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
              >
                <ArrowLeftIcon size={16} />
                <span>Retour</span>
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
