import { useEffect, useRef, useState } from 'react';
import {
  OAUTH_ERROR_MESSAGE,
  PROFILE_PSEUDO_MAX,
  STATIC_AVATARS,
  validatePseudoClient,
  type ProfileData,
} from '@cdi/shared/profile-client';
import { CATALOG_GAMES, getGameModeBadge, getVariantShortLabel } from '@cdi/shared/catalog';
import type { ArchivedGameSession } from '@cdi/shared/session-client';
import {
  CheckIcon,
  FileTextIcon,
  HelpCircleIcon,
  HistoryIcon,
  LogOutIcon,
  MessageSquareIcon,
  ShieldIcon,
  TrashIcon,
  UserIcon,
} from '../../components/Icons.js';
import { FakeAdsToggle } from '../ads/FakeAdsToggle.js';
import { FeedbackBoxView } from '../feedback/FeedbackBoxView.js';
import { AvatarArtwork } from './AvatarArtwork.js';
import { LegalPrivacyView } from './LegalPrivacyView.js';
import { ProfileStats } from './ProfileStats.js';

const GAME_NAME_BY_SLUG = new Map([
  // Jeux retirés du catalogue, encore présents dans l'historique des joueurs.
  ['le-quintuplo', 'Le quintuplo'],
  ['qui-veut-des-gros-nichons', 'Qui veut des gros nichons'],
  ['chifoudoigt-v2', 'Chifoudoigt v2'],
  ['dutch', 'Dutch'],
  ['plus-ou-moins-version-des', 'Plus ou moins version dés'],
  ...CATALOG_GAMES.map((game) => [game.slug, game.name] as const),
]);

function formatSessionDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (!Number.isFinite(parsed.getTime())) {
    return '';
  }
  return parsed.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

interface ProfileDrawerProps {
  profile: ProfileData | null;
  sessions?: readonly ArchivedGameSession[];
  pendingSyncCount?: number;
  authLoading: boolean;
  isOnline: boolean;
  dbUnavailable: boolean;
  googleEnabled: boolean;
  oauthError: string | null;
  onStartGoogleAuth: () => void;
  onSaveProfile: (input: {
    pseudo: string;
    avatarId: string;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<{ ok: true } | { ok: false; message: string }>;
  onContinueAsGuest: () => void;
  onOpenGuide?: () => void;
}

export function ProfileDrawer({
  profile,
  sessions = [],
  pendingSyncCount = 0,
  authLoading,
  isOnline,
  dbUnavailable,
  googleEnabled,
  oauthError,
  onStartGoogleAuth,
  onSaveProfile,
  onSignOut,
  onDeleteAccount,
  onContinueAsGuest,
  onOpenGuide,
}: ProfileDrawerProps) {
  const [view, setView] = useState<'main' | 'legal' | 'feedback'>('main');
  const [pseudoDraft, setPseudoDraft] = useState(profile?.pseudo ?? '');
  const [avatarDraft, setAvatarDraft] = useState(profile?.avatarId ?? STATIC_AVATARS[0]!.id);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const feedbackBtnRef = useRef<HTMLButtonElement | null>(null);
  const restoreFeedbackFocusRef = useRef(false);

  useEffect(() => {
    if (view === 'main' && restoreFeedbackFocusRef.current) {
      restoreFeedbackFocusRef.current = false;
      feedbackBtnRef.current?.focus();
    }
  }, [view]);

  useEffect(() => {
    if (profile) {
      setPseudoDraft(profile.pseudo);
      setAvatarDraft(profile.avatarId);
    }
  }, [profile]);

  const openFeedbackView = () => {
    setFeedback(null);
    setConfirmingDelete(false);
    setView('feedback');
  };

  const openLegalView = () => {
    setFeedback(null);
    setConfirmingDelete(false);
    setView('legal');
  };

  if (view === 'legal') {
    return <LegalPrivacyView onBack={() => setView('main')} />;
  }

  if (view === 'feedback') {
    return (
      <FeedbackBoxView
        profile={profile}
        authLoading={authLoading}
        isOnline={isOnline}
        dbUnavailable={dbUnavailable}
        googleEnabled={googleEnabled}
        onStartGoogleAuth={onStartGoogleAuth}
        onBack={() => {
          restoreFeedbackFocusRef.current = true;
          setView('main');
        }}
      />
    );
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const check = validatePseudoClient(pseudoDraft);
    if (!check.ok) {
      setFeedback({ kind: 'error', message: check.message });
      return;
    }
    setIsSaving(true);
    try {
      const result = await onSaveProfile({
        pseudo: check.pseudo,
        avatarId: avatarDraft,
      });
      if (result.ok) {
        setPseudoDraft(check.pseudo);
        setFeedback({ kind: 'ok', message: 'Profil enregistré.' });
      } else {
        setFeedback({ kind: 'error', message: result.message });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOutClick = async () => {
    setFeedback(null);
    setIsSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleConfirmDelete = async () => {
    setFeedback(null);
    setIsDeleting(true);
    try {
      const result = await onDeleteAccount();
      setConfirmingDelete(false);
      if (!result.ok) {
        setFeedback({ kind: 'error', message: result.message });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const authErrorToShow = oauthError
    ? OAUTH_ERROR_MESSAGE
    : null;

  const canAttemptAuth = isOnline && !dbUnavailable && googleEnabled;

  if (!profile) {
    return (
      <div className="flex flex-col gap-3">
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

        {feedback ? (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className="cel-outline-sm rounded-[12px] bg-surface-slate-hi px-3.5 py-2.5 text-[14px] font-semibold text-ink-light"
          >
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  feedback.kind === 'ok' ? 'bg-diff-souka' : 'bg-diff-nico'
                }`}
                aria-hidden="true"
              />
              <span>{feedback.message}</span>
            </div>
          </div>
        ) : null}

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

        <div className="cel-outline-sm rounded-[14px] bg-surface-night p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink-outline bg-surface-slate-hi text-primary-amber">
              <UserIcon size={17} />
            </span>
            <p className="font-display text-[16px] font-extrabold text-primary-amber">
              Connecte-toi pour garder ton perso et tes favoris
            </p>
          </div>
          <p className="mt-2 text-[14px] font-medium leading-[1.42] text-ink-muted">
            Aucun compte n&apos;est requis pour lire les règles, jouer sur 1 tel ou rejoindre un
            salon QR.
          </p>
        </div>

        <button
          type="button"
          disabled={authLoading || !canAttemptAuth}
          onClick={() => {
            setFeedback(null);
            onStartGoogleAuth();
          }}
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
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
        >
          Continuer en Invité
        </button>

        <button
          ref={feedbackBtnRef}
          type="button"
          onClick={openFeedbackView}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <MessageSquareIcon size={16} />
          <span>Boîte à idées &amp; bugs</span>
        </button>

        <FakeAdsToggle />

        {onOpenGuide ? (
          <button
            type="button"
            onClick={onOpenGuide}
            className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            <HelpCircleIcon size={16} />
            <span>Revoir le guide d&apos;accueil</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={openLegalView}
          className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <FileTextIcon size={16} />
          <span>Mentions légales &amp; Confidentialité</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {feedback ? (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className="cel-outline-sm rounded-[12px] bg-surface-slate-hi px-3.5 py-2.5 text-[14px] font-semibold text-ink-light"
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                feedback.kind === 'ok' ? 'bg-diff-souka' : 'bg-diff-nico'
              }`}
              aria-hidden="true"
            />
            <span>{feedback.message}</span>
          </div>
        </div>
      ) : null}

      <div className="cel-outline-sm flex items-center gap-3 rounded-[14px] bg-surface-night p-3.5">
        <div className="cel-outline-sm shrink-0 overflow-hidden rounded-[12px]">
          <AvatarArtwork avatarId={avatarDraft} size={48} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[17px] font-black text-ink-light">
            {profile.pseudo}
          </p>
          <p className="truncate text-[14px] font-medium text-ink-muted">
            {profile.email ?? 'Compte connecté'}
          </p>
        </div>
        <span className="shrink-0 rounded-[8px] border-2 border-ink-outline bg-diff-souka px-2 py-0.5 font-mono text-[12px] font-bold text-white uppercase">
          Connecté
        </span>
      </div>

      <form onSubmit={handleSave} className="cel-outline-sm flex flex-col gap-3 rounded-[14px] bg-surface-night p-3.5">
        <label className="flex flex-col gap-1.5">
          <span className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Pseudo ({PROFILE_PSEUDO_MAX} car. max)
          </span>
          <input
            type="text"
            value={pseudoDraft}
            maxLength={PROFILE_PSEUDO_MAX + 4}
            onChange={(event) => setPseudoDraft(event.target.value)}
            placeholder="Ton pseudo"
            className="min-h-[48px] w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-paper px-3 font-body text-[15px] font-semibold text-ink-paper placeholder:text-ink-paper-soft"
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="font-display text-[14px] font-extrabold text-ink-light uppercase">
            Avatar caricaturé
          </legend>
          <div className="grid grid-cols-4 gap-2">
            {STATIC_AVATARS.map((avatar) => {
              const selected = avatarDraft === avatar.id;
              return (
                <button
                  key={avatar.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={avatar.label}
                  onClick={() => setAvatarDraft(avatar.id)}
                  className={`cel-press relative flex min-h-[60px] cursor-pointer flex-col items-center justify-center rounded-[12px] border-[2.5px] p-1.5 ${
                    selected
                      ? 'border-ink-light bg-surface-slate-hi'
                      : 'border-ink-outline bg-surface-slate'
                  }`}
                >
                  <AvatarArtwork avatarId={avatar.id} size={38} />
                  {selected ? (
                    <span
                      className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-ink-outline bg-diff-souka text-white"
                      aria-hidden="true"
                    >
                      <CheckIcon size={12} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={isSaving || !isOnline || dbUnavailable}
          className="cel-outline-md cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CheckIcon size={18} />
          <span>{isSaving ? 'Enregistrement...' : 'Valider'}</span>
        </button>
      </form>

      <ProfileStats
        gameNames={GAME_NAME_BY_SLUG}
        isOnline={isOnline && !dbUnavailable}
        refreshKey={sessions[0]?.id ?? ''}
      />

      <section
        aria-labelledby="profile-history-title"
        className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-night p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HistoryIcon size={17} className="text-primary-amber" />
            <h3
              id="profile-history-title"
              className="font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
            >
              Historique des parties
            </h3>
          </div>
          {pendingSyncCount > 0 ? (
            <span className="rounded-[8px] border-2 border-ink-outline bg-diff-india px-2 py-0.5 font-mono text-[12px] font-bold text-ink-on-amber tabular-nums">
              {pendingSyncCount} en file
            </span>
          ) : null}
        </div>

        {pendingSyncCount > 0 ? (
          <p className="text-[14px] font-medium text-ink-muted">
            Synchronisation automatique au retour du réseau.
          </p>
        ) : null}

        {sessions.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {sessions.slice(0, 10).map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border-2 border-ink-outline bg-surface-slate-hi px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[14px] font-black text-ink-light uppercase">
                    {GAME_NAME_BY_SLUG.get(session.gameSlug) ?? session.gameSlug}
                  </p>
                  <p className="text-[14px] font-medium text-ink-muted tabular-nums">
                    {getVariantShortLabel(session.difficulty)}
                    {formatSessionDate(session.playedAt)
                      ? ` · ${formatSessionDate(session.playedAt)}`
                      : ''}
                    {session.result ? (session.result === 'won' ? ' · Gagné' : ' · Perdu') : ''}
                    {session.duration_s !== null
                      ? ` · ${Math.max(1, Math.round(session.duration_s / 60))} min`
                      : ''}
                  </p>
                </div>
                <span className="shrink-0 rounded-[8px] border-2 border-ink-outline bg-surface-night px-2 py-0.5 font-mono text-[12px] font-bold text-primary-amber uppercase">
                  {getGameModeBadge(session.mode)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] font-medium text-ink-muted">
            Aucune partie terminée pour le moment.
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={handleSignOutClick}
          disabled={isSigningOut}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase disabled:opacity-60"
        >
          <LogOutIcon size={17} />
          <span>{isSigningOut ? 'Déconnexion...' : 'Se déconnecter'}</span>
        </button>

        <button
          ref={feedbackBtnRef}
          type="button"
          onClick={openFeedbackView}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <MessageSquareIcon size={16} />
          <span>Boîte à idées &amp; bugs</span>
        </button>

        <FakeAdsToggle />

        {onOpenGuide ? (
          <button
            type="button"
            onClick={onOpenGuide}
            className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            <HelpCircleIcon size={16} />
            <span>Revoir le guide d&apos;accueil</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={openLegalView}
          className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          <FileTextIcon size={16} />
          <span>Mentions légales &amp; Confidentialité</span>
        </button>

        {!confirmingDelete ? (
          <button
            type="button"
            disabled={!isOnline || dbUnavailable}
            onClick={() => setConfirmingDelete(true)}
            className="cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border-[2.5px] border-diff-nico bg-surface-night px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase shadow-[0_4px_0_var(--color-ink-outline)] disabled:opacity-50"
          >
            <TrashIcon size={16} />
            <span>Supprimer mon compte</span>
          </button>
        ) : (
          <div className="cel-outline-sm flex flex-col gap-2 rounded-[12px] bg-surface-night p-3">
            <p className="text-[14px] font-semibold text-ink-light">
              Supprimer définitivement ton compte, ton profil, tes favoris, ton historique et tes
              retours de la boîte à idées ?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="cel-outline-sm cel-press min-h-[44px] cursor-pointer rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold text-ink-light uppercase"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="cel-outline-sm cel-press min-h-[44px] cursor-pointer rounded-[12px] bg-diff-nico px-3 font-display text-[14px] font-extrabold text-white uppercase disabled:opacity-60"
              >
                {isDeleting ? 'Suppression...' : 'Confirmer'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
