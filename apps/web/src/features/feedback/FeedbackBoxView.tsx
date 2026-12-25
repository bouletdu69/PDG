import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FEEDBACK_DETAILS_MAX,
  FEEDBACK_TITLE_MAX,
  validateFeedbackInputClient,
  type FeedbackItem,
  type FeedbackKind,
  type FeedbackStatus,
} from '@cdi/shared/feedback-client';
import type { ProfileData } from '@cdi/shared/profile-client';
import {
  AlertIcon,
  ArrowLeftIcon,
  FlameIcon,
  MessageSquareIcon,
  ShieldIcon,
  TrashIcon,
} from '../../components/Icons.js';
import { AvatarArtwork } from '../profile/AvatarArtwork.js';

export type FeedbackFilter = 'all' | FeedbackKind;

export interface FeedbackBoxViewProps {
  profile: ProfileData | null;
  authLoading: boolean;
  isOnline: boolean;
  dbUnavailable: boolean;
  googleEnabled: boolean;
  onStartGoogleAuth: () => void;
  onBack: () => void;
  initialItems?: readonly FeedbackItem[];
  skipInitialFetch?: boolean;
}

const STATUS_META: Record<FeedbackStatus, { label: string; className: string }> = {
  open: {
    label: 'Nouveau',
    className: 'bg-surface-slate-hi text-ink-light',
  },
  planned: {
    label: 'Prévu',
    className: 'bg-diff-india text-ink-on-amber',
  },
  done: {
    label: 'Fait',
    className: 'bg-diff-souka text-white',
  },
};

function formatFeedbackDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (!Number.isFinite(parsed.getTime())) {
    return '';
  }
  return parsed.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function readApiErrorMessage(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === 'object' &&
    'error' in payload &&
    payload.error &&
    typeof payload.error === 'object' &&
    'message' in payload.error &&
    typeof (payload.error as { message: unknown }).message === 'string'
  ) {
    return (payload.error as { message: string }).message;
  }
  return fallback;
}

export function FeedbackBoxView({
  profile,
  authLoading,
  isOnline,
  dbUnavailable,
  googleEnabled,
  onStartGoogleAuth,
  onBack,
  initialItems,
  skipInitialFetch = false,
}: FeedbackBoxViewProps) {
  const userId = profile?.userId ?? null;
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [filter, setFilter] = useState<FeedbackFilter>('all');
  const [items, setItems] = useState<readonly FeedbackItem[]>(initialItems ?? []);
  const [loading, setLoading] = useState<boolean>(
    Boolean(userId && isOnline && !dbUnavailable && !skipInitialFetch && !initialItems),
  );
  const [submitting, setSubmitting] = useState(false);
  const [deletingIds, setDeletingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const backBtnRef = useRef<HTMLButtonElement | null>(null);
  const loadGenRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const prevUserIdRef = useRef<string | null>(userId);

  const canAttemptAuth = isOnline && !dbUnavailable && googleEnabled;
  const canUseApi = Boolean(userId) && isOnline && !dbUnavailable;

  useEffect(() => {
    backBtnRef.current?.focus();
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      loadGenRef.current += 1;
      activeAbortRef.current?.abort();
      setItems([]);
      setListError(null);
      setFeedback(null);
      setDeletingIds(new Set());
    }
  }, [userId]);

  const loadItems = useCallback(async () => {
    if (!userId || !isOnline || dbUnavailable) {
      setLoading(false);
      return;
    }
    loadGenRef.current += 1;
    const gen = loadGenRef.current;
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setLoading(true);
    setListError(null);
    try {
      const response = await fetch('/api/feedback', {
        credentials: 'include',
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as {
        items?: FeedbackItem[];
      } | null;
      if (loadGenRef.current !== gen) return;
      if (response.status === 401) {
        setListError('Ta session a expiré. Reconnecte-toi pour voir les retours.');
        return;
      }
      if (response.status === 503) {
        setListError('Boîte à idées momentanément indisponible. Réessaie plus tard.');
        return;
      }
      if (!response.ok || !Array.isArray(payload?.items)) {
        setListError(readApiErrorMessage(payload, 'Impossible de charger les retours.'));
        return;
      }
      setItems(payload.items);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (loadGenRef.current !== gen) return;
      setListError('Connexion perdue. Impossible de charger les retours.');
    } finally {
      if (loadGenRef.current === gen) {
        setLoading(false);
      }
    }
  }, [userId, isOnline, dbUnavailable]);

  useEffect(() => {
    if (skipInitialFetch) return;
    void loadItems();
  }, [loadItems, skipInitialFetch]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    if (!canUseApi) {
      setFeedback({
        kind: 'error',
        message: !isOnline
          ? 'Connexion internet requise pour envoyer un retour.'
          : 'Service momentanément indisponible.',
      });
      return;
    }
    const checked = validateFeedbackInputClient({ kind, title, details });
    if (!checked.ok) {
      setFeedback({ kind: 'error', message: checked.message });
      return;
    }
    const submitUserId = userId;
    setSubmitting(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(checked.data),
      });
      const payload = (await response.json().catch(() => null)) as {
        item?: FeedbackItem;
      } | null;
      if (prevUserIdRef.current !== submitUserId) return;
      if (response.status === 401) {
        setFeedback({
          kind: 'error',
          message: 'Ta session a expiré. Reconnecte-toi pour envoyer ton retour.',
        });
        return;
      }
      if (response.status === 429) {
        setFeedback({
          kind: 'error',
          message: 'Trop de messages envoyés. Réessaie dans quelques minutes.',
        });
        return;
      }
      if (!response.ok || !payload?.item) {
        setFeedback({
          kind: 'error',
          message: readApiErrorMessage(payload, "Impossible d'envoyer ton retour."),
        });
        return;
      }
      const created = payload.item;
      loadGenRef.current += 1;
      activeAbortRef.current?.abort();
      setItems((prev) => [created, ...prev.filter((entry) => entry.id !== created.id)]);
      setTitle('');
      setDetails('');
      setFeedback({
        kind: 'ok',
        message: created.kind === 'idea' ? 'Idée ajoutée à la boîte.' : 'Bug signalé, merci.',
      });
    } catch {
      if (prevUserIdRef.current !== submitUserId) return;
      setFeedback({ kind: 'error', message: 'Connexion perdue. Réessaie dans un instant.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    if (!canUseApi || deletingIds.has(id)) return;
    const deleteUserId = userId;
    setDeletingIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    try {
      const response = await fetch(`/api/feedback/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const payload = await response.json().catch(() => null);
      if (prevUserIdRef.current !== deleteUserId) return;
      if (response.status === 401) {
        setFeedback({
          kind: 'error',
          message: 'Ta session a expiré. Reconnecte-toi pour supprimer ce retour.',
        });
        return;
      }
      if (!response.ok) {
        setFeedback({
          kind: 'error',
          message: readApiErrorMessage(payload, 'Impossible de supprimer ce retour.'),
        });
        return;
      }
      loadGenRef.current += 1;
      activeAbortRef.current?.abort();
      setItems((prev) => prev.filter((entry) => entry.id !== id));
    } catch {
      if (prevUserIdRef.current !== deleteUserId) return;
      setFeedback({ kind: 'error', message: 'Connexion perdue. Réessaie dans un instant.' });
    } finally {
      setDeletingIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const filteredItems =
    filter === 'all' ? items : items.filter((entry) => entry.kind === filter);

  return (
    <div className="flex flex-col gap-3">
      <button
        ref={backBtnRef}
        type="button"
        onClick={onBack}
        className="cel-outline-sm cel-press inline-flex min-h-[44px] self-start cursor-pointer items-center gap-1.5 rounded-[12px] bg-surface-slate-hi px-3 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
      >
        <ArrowLeftIcon size={16} />
        <span>Profil</span>
      </button>

      <div className="cel-outline-sm rounded-[14px] bg-surface-night p-3.5">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-ink-outline bg-primary-amber text-ink-on-amber">
            <MessageSquareIcon size={17} />
          </span>
          <h3 className="font-display text-[17px] font-black text-primary-amber uppercase">
            Boîte à idées &amp; bugs
          </h3>
        </div>
        <p className="mt-1.5 text-[14px] font-medium leading-[1.4] text-ink-muted">
          Propose une nouveauté ou signale un souci pour les prochaines mises à jour de La Taverne.
        </p>
      </div>

      {!profile ? (
        <div className="flex flex-col gap-2.5">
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

          <div className="cel-outline-sm rounded-[14px] bg-surface-slate-hi p-3.5">
            <p className="text-[14px] font-medium leading-[1.45] text-ink-light">
              Connecte-toi avec Google pour proposer une idée, signaler un bug et voir ceux de la
              bande.
            </p>
          </div>

          <button
            type="button"
            disabled={authLoading || !canAttemptAuth}
            onClick={onStartGoogleAuth}
            className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-surface-paper px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-paper uppercase disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ShieldIcon size={18} />
            <span>Se connecter avec Google</span>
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
        </div>
      ) : (
        <>
          {!isOnline ? (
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
                <span>Connexion internet requise pour envoyer ou lire les retours.</span>
              </div>
            </div>
          ) : dbUnavailable ? (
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
                <span>Boîte à idées momentanément indisponible.</span>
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

          <form
            onSubmit={handleSubmit}
            className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-night p-3.5"
          >
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type de retour">
              <button
                type="button"
                aria-pressed={kind === 'idea'}
                onClick={() => setKind('idea')}
                className={`cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-3 font-display text-[14px] font-extrabold uppercase ${
                  kind === 'idea'
                    ? 'bg-primary-amber text-ink-on-amber'
                    : 'bg-surface-slate-hi text-ink-light'
                }`}
              >
                <FlameIcon size={16} />
                <span>Idée</span>
              </button>
              <button
                type="button"
                aria-pressed={kind === 'bug'}
                onClick={() => setKind('bug')}
                className={`cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-3 font-display text-[14px] font-extrabold uppercase ${
                  kind === 'bug'
                    ? 'bg-diff-nico text-white'
                    : 'bg-surface-slate-hi text-ink-light'
                }`}
              >
                <AlertIcon size={16} />
                <span>Bug</span>
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="feedback-title"
                className="font-display text-[14px] font-extrabold text-ink-light"
              >
                Titre court
              </label>
              <input
                id="feedback-title"
                type="text"
                maxLength={FEEDBACK_TITLE_MAX}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder={
                  kind === 'idea' ? 'Ex. Ajouter un mode rapide' : 'Ex. Bouton coupé en bas'
                }
                className="h-12 w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate px-3 text-[15px] font-medium text-ink-light placeholder:text-ink-muted/70"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="feedback-details"
                  className="font-display text-[14px] font-extrabold text-ink-light"
                >
                  Détails
                </label>
                <span className="font-mono text-[12px] font-bold text-ink-muted tabular-nums">
                  {details.length}/{FEEDBACK_DETAILS_MAX}
                </span>
              </div>
              <textarea
                id="feedback-details"
                rows={3}
                maxLength={FEEDBACK_DETAILS_MAX}
                value={details}
                onChange={(event) => {
                  setDetails(event.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder={
                  kind === 'idea'
                    ? 'Explique ce que tu aimerais voir dans La Taverne.'
                    : 'Où est-ce arrivé et comment le reproduire ?'
                }
                className="w-full resize-none rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate px-3 py-2.5 text-[15px] font-medium leading-[1.4] text-ink-light placeholder:text-ink-muted/70"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !canUseApi}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Envoi...' : 'Envoyer'}
            </button>
          </form>

          <section className="flex flex-col gap-2" aria-label="Liste des idées et bugs">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Filtrer les retours">
              {(
                [
                  { id: 'all', label: `Tout (${items.length})` },
                  { id: 'idea', label: 'Idées' },
                  { id: 'bug', label: 'Bugs' },
                ] as const
              ).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={filter === entry.id}
                  onClick={() => setFilter(entry.id)}
                  className={`cel-outline-sm cel-press inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] px-2 font-mono text-[12px] font-bold tracking-[0.2px] tabular-nums ${
                    filter === entry.id
                      ? 'bg-primary-amber text-ink-on-amber'
                      : 'bg-surface-slate-hi text-ink-light'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            {listError ? (
              <div
                role="alert"
                className="cel-outline-sm flex flex-col gap-2 rounded-[12px] bg-surface-slate-hi px-3.5 py-2.5 text-[14px] font-semibold text-ink-light"
              >
                <p>{listError}</p>
                {canUseApi ? (
                  <button
                    type="button"
                    onClick={() => void loadItems()}
                    className="cel-outline-sm cel-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-surface-night px-3 font-display text-[14px] font-extrabold text-primary-amber uppercase"
                  >
                    Réessayer maintenant
                  </button>
                ) : null}
              </div>
            ) : loading ? (
              <p className="py-3 text-center text-[14px] font-medium text-ink-muted">
                Chargement des retours...
              </p>
            ) : filteredItems.length === 0 ? (
              canUseApi ? (
                <div className="cel-outline-sm rounded-[14px] bg-surface-night p-3.5 text-center">
                  <p className="text-[14px] font-medium text-ink-muted">
                    Aucun retour dans cette liste pour le moment.
                  </p>
                </div>
              ) : null
            ) : (
              <ul className="flex flex-col gap-2">
                {filteredItems.map((entry) => {
                  const statusMeta = STATUS_META[entry.status];
                  return (
                    <li
                      key={entry.id}
                      className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-paper p-3 text-ink-paper"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-[8px] border-2 border-ink-outline px-2 py-0.5 font-mono text-[12px] font-bold uppercase ${
                              entry.kind === 'idea'
                                ? 'bg-primary-amber text-ink-on-amber'
                                : 'bg-diff-nico text-white'
                            }`}
                          >
                            {entry.kind === 'idea' ? 'Idée' : 'Bug'}
                          </span>
                          <span
                            className={`rounded-[8px] border-2 border-ink-outline px-2 py-0.5 font-mono text-[12px] font-bold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        {entry.isOwn ? (
                          <button
                            type="button"
                            disabled={deletingIds.has(entry.id) || !canUseApi}
                            onClick={() => void handleDelete(entry.id)}
                            aria-label={`Supprimer ${entry.title}`}
                            className="cel-outline-sm cel-press grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] bg-surface-paper-deep text-ink-paper disabled:opacity-50"
                          >
                            <TrashIcon size={16} />
                          </button>
                        ) : null}
                      </div>

                      <div>
                        <p className="font-display text-[15px] font-black leading-[1.25] text-ink-paper">
                          {entry.title}
                        </p>
                        <p className="mt-1 whitespace-pre-line text-[14px] font-medium leading-[1.4] text-ink-paper-soft">
                          {entry.details}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t-2 border-ink-outline/15 pt-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <AvatarArtwork avatarId={entry.authorAvatarId} size={22} />
                          <span className="truncate font-display text-[14px] font-extrabold text-ink-paper">
                            {entry.authorPseudo}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[12px] font-bold text-ink-paper-soft tabular-nums">
                          {formatFeedbackDate(entry.createdAt)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
