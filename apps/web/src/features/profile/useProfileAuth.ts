import { useCallback, useEffect, useRef, useState } from 'react';
import {
  OAUTH_ERROR_MESSAGE,
  sanitizeReturnTo,
  type ProfileData,
} from '@cdi/shared/profile-client';
import type {
  ArchivedGameSession,
  GameSessionInput,
} from '@cdi/shared/session-client';
import {
  enqueueFavoriteMutation,
  enqueueFinishedSession,
  flushOfflineQueue,
  readOfflineQueue,
} from '../../lib/offline-queue.js';
import { recordAuthState } from '../../lib/telemetry.js';
import {
  consumePendingReturnTo,
  purgeAccountLocalCache,
  readCachedFavorites,
  readCachedProfile,
  savePendingReturnTo,
  writeCachedFavorites,
  writeCachedProfile,
} from './profileCache.js';

export interface UseProfileAuthOptions {
  readonly isOnline: boolean;
  readonly onRestoreReturnTo?: (path: string) => void;
  readonly onOAuthError?: () => void;
}

export interface ProfileAuthState {
  readonly profile: ProfileData | null;
  readonly favorites: readonly string[];
  readonly sessions: readonly ArchivedGameSession[];
  readonly pendingSyncCount: number;
  readonly authLoading: boolean;
  readonly dbUnavailable: boolean;
  readonly googleEnabled: boolean;
  readonly oauthError: string | null;
  readonly clearOAuthError: () => void;
  readonly startGoogleAuth: () => Promise<void>;
  readonly saveProfile: (input: {
    pseudo: string;
    avatarId: string;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  readonly toggleFavorite: (
    gameSlug: string,
  ) => Promise<{ ok: true; queued: boolean; active: boolean } | { ok: false; message: string }>;
  readonly recordGameSession: (
    session: GameSessionInput,
  ) => Promise<{ ok: true; queued: boolean; archived: boolean } | { ok: false; message: string }>;
  readonly syncOfflineQueue: (
    forceOnline?: boolean,
  ) => Promise<'ok' | 'busy' | 'offline' | 'db_unavailable' | 'unauthenticated' | 'skipped'>;
  readonly signOut: () => Promise<void>;
  readonly deleteAccount: () => Promise<{ ok: true } | { ok: false; message: string }>;
  readonly refresh: () => Promise<void>;
}

function readErrorMessage(payload: unknown, fallback: string): string {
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

function hasInitialOAuthError(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const url = new URL(window.location.href);
  return Boolean(url.searchParams.get('auth_error') ?? url.searchParams.get('error'));
}

function stripOAuthErrorParamsFromUrl(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has('auth_error') && !url.searchParams.has('error')) {
    return;
  }
  url.searchParams.delete('auth_error');
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl || '/');
}

export function useProfileAuth(options: UseProfileAuthOptions): ProfileAuthState {
  const { isOnline, onRestoreReturnTo, onOAuthError } = options;

  const [profile, setProfile] = useState<ProfileData | null>(() => {
    const cached = readCachedProfile();
    if (!cached) return null;
    return {
      userId: cached.userId,
      pseudo: cached.pseudo,
      avatarId: cached.avatarId,
      status: cached.status,
      email: null,
      updatedAt: cached.updatedAt,
    };
  });
  const [authLoading, setAuthLoading] = useState(isOnline);
  const [favorites, setFavorites] = useState<readonly string[]>(() =>
    readCachedProfile() ? readCachedFavorites() : [],
  );
  const favoritesRef = useRef<readonly string[]>(favorites);
  favoritesRef.current = favorites;
  const [sessions, setSessions] = useState<readonly ArchivedGameSession[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    readCachedProfile() ? readOfflineQueue().length : 0,
  );
  const [dbUnavailable, setDbUnavailable] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [oauthError, setOAuthError] = useState<string | null>(() =>
    hasInitialOAuthError() ? OAUTH_ERROR_MESSAGE : null,
  );

  const authStateRecordedRef = useRef(false);
  const oauthErrorNotifiedRef = useRef(false);
  const onRestoreRef = useRef(onRestoreReturnTo);
  const onOAuthErrorRef = useRef(onOAuthError);
  onRestoreRef.current = onRestoreReturnTo;
  onOAuthErrorRef.current = onOAuthError;

  const emitAuthStateOnce = useCallback((state: 'guest' | 'connecte') => {
    if (authStateRecordedRef.current) return;
    authStateRecordedRef.current = true;
    recordAuthState(state);
  }, []);

  useEffect(() => {
    stripOAuthErrorParamsFromUrl();
  }, []);

  useEffect(() => {
    if (oauthError && !oauthErrorNotifiedRef.current) {
      oauthErrorNotifiedRef.current = true;
      onOAuthErrorRef.current?.();
    }
  }, [oauthError]);

  const clearAccountState = useCallback(() => {
    purgeAccountLocalCache();
    favoritesRef.current = [];
    setProfile(null);
    setFavorites([]);
    setSessions([]);
    setPendingSyncCount(0);
  }, []);

  const syncOfflineQueue = useCallback(
    async (
      forceOnline = false,
    ): Promise<'ok' | 'busy' | 'offline' | 'db_unavailable' | 'unauthenticated' | 'skipped'> => {
      if (!forceOnline && !isOnline) {
        setPendingSyncCount(readOfflineQueue().length);
        return 'offline';
      }
      const result = await flushOfflineQueue({
        isOnline: true,
        onFavoriteSynced: (slugs) => {
          const pendingFavOps = readOfflineQueue().filter(
            (item) => item.kind === 'favorite_add' || item.kind === 'favorite_remove',
          );
          // Avoid clobbering newer optimistic toggles still waiting in the queue.
          if (pendingFavOps.length === 0) {
            favoritesRef.current = slugs;
            setFavorites(slugs);
            writeCachedFavorites(slugs);
          }
        },
        onSessionSynced: (session) => {
          setSessions((prev) => {
            const withoutDup = prev.filter((item) => item.id !== session.id);
            return [session, ...withoutDup].sort(
              (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt),
            );
          });
        },
      });
      if (result.status === 'db_unavailable') {
        setDbUnavailable(true);
      } else if (result.status === 'unauthenticated') {
        clearAccountState();
        return 'unauthenticated';
      }
      setPendingSyncCount(result.remaining);
      return result.status;
    },
    [isOnline, clearAccountState],
  );

  const loadAccountCollections = useCallback(async () => {
    const syncStatus = await syncOfflineQueue();
    if (syncStatus === 'unauthenticated' || syncStatus === 'db_unavailable') {
      return;
    }

    const [favRes, sessionsRes] = await Promise.all([
      fetch('/api/profile/favorites', { credentials: 'include' }).catch(() => null),
      fetch('/api/profile/sessions', { credentials: 'include' }).catch(() => null),
    ]);

    if (favRes?.status === 401 || sessionsRes?.status === 401) {
      clearAccountState();
      return;
    }

    if (favRes?.status === 503 || sessionsRes?.status === 503) {
      setDbUnavailable(true);
      return;
    }

    if (favRes && favRes.ok) {
      const payload = (await favRes.json().catch(() => null)) as { favorites?: unknown } | null;
      if (payload && Array.isArray(payload.favorites)) {
        const slugs = payload.favorites.filter((s): s is string => typeof s === 'string');
        const pendingFavOps = readOfflineQueue().filter(
          (item) => item.kind === 'favorite_add' || item.kind === 'favorite_remove',
        );
        if (pendingFavOps.length === 0) {
          favoritesRef.current = slugs;
          setFavorites(slugs);
          writeCachedFavorites(slugs);
        }
      }
    }

    if (sessionsRes && sessionsRes.ok) {
      const payload = (await sessionsRes.json().catch(() => null)) as { sessions?: unknown } | null;
      if (payload && Array.isArray(payload.sessions)) {
        setSessions(payload.sessions as ArchivedGameSession[]);
      }
    }
  }, [syncOfflineQueue, clearAccountState]);

  const refresh = useCallback(async () => {
    if (!isOnline) {
      setAuthLoading(false);
      const cached = readCachedProfile();
      if (cached) {
        setFavorites(readCachedFavorites());
        setPendingSyncCount(readOfflineQueue().length);
      }
      emitAuthStateOnce(cached ? 'connecte' : 'guest');
      return;
    }

    setAuthLoading(true);
    try {
      const [providersRes, profileRes] = await Promise.all([
        fetch('/api/auth/providers', { credentials: 'include' }).catch(() => null),
        fetch('/api/profile', { credentials: 'include' }).catch(() => null),
      ]);

      if (providersRes && providersRes.ok) {
        const providersJson = (await providersRes.json().catch(() => null)) as {
          google?: unknown;
        } | null;
        setGoogleEnabled(Boolean(providersJson?.google));
      }

      if (!profileRes) {
        emitAuthStateOnce(readCachedProfile() ? 'connecte' : 'guest');
        return;
      }

      if (profileRes.status === 503) {
        setDbUnavailable(true);
        emitAuthStateOnce(readCachedProfile() ? 'connecte' : 'guest');
        return;
      }

      setDbUnavailable(false);

      if (profileRes.status === 401) {
        clearAccountState();
        emitAuthStateOnce('guest');
        return;
      }

      if (profileRes.ok) {
        const data = (await profileRes.json()) as ProfileData;
        setProfile(data);
        writeCachedProfile(data);
        emitAuthStateOnce('connecte');
        void loadAccountCollections();

        const pendingReturnTo = consumePendingReturnTo();
        if (pendingReturnTo) {
          const safeTarget = sanitizeReturnTo(pendingReturnTo);
          const currentPath = `${window.location.pathname}${window.location.search}`;
          if (safeTarget !== currentPath && onRestoreRef.current) {
            onRestoreRef.current(safeTarget);
          }
        }
        return;
      }

      emitAuthStateOnce(readCachedProfile() ? 'connecte' : 'guest');
    } finally {
      setAuthLoading(false);
    }
  }, [isOnline, emitAuthStateOnce, clearAccountState, loadAccountCollections]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startGoogleAuth = useCallback(async () => {
    setOAuthError(null);
    const currentReturnTo = savePendingReturnTo(
      `${window.location.pathname}${window.location.search}`,
    );

    try {
      const response = await fetch('/api/auth/sign-in/social', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider: 'google',
          callbackURL: currentReturnTo,
          errorCallbackURL: '/?auth_error=oauth_failed',
        }),
      });

      if (response.status === 503) {
        setDbUnavailable(true);
        setOAuthError(OAUTH_ERROR_MESSAGE);
        return;
      }

      if (!response.ok) {
        setOAuthError(OAUTH_ERROR_MESSAGE);
        return;
      }

      const payload = (await response.json().catch(() => null)) as { url?: unknown } | null;
      if (payload && typeof payload.url === 'string' && payload.url.length > 0) {
        const target = payload.url;
        if (target.startsWith('https://accounts.google.com/')) {
          window.location.assign(target);
          return;
        }
        window.location.assign(sanitizeReturnTo(target));
        return;
      }

      setOAuthError(OAUTH_ERROR_MESSAGE);
    } catch {
      setOAuthError(OAUTH_ERROR_MESSAGE);
    }
  }, []);

  const saveProfile = useCallback(
    async (input: {
      pseudo: string;
      avatarId: string;
    }): Promise<{ ok: true } | { ok: false; message: string }> => {
      try {
        const response = await fetch('/api/profile', {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(input),
        });

        const payload = await response.json().catch(() => null);

        if (response.status === 503) {
          setDbUnavailable(true);
          return {
            ok: false,
            message: readErrorMessage(
              payload,
              'Base de données momentanément indisponible. Réessaie plus tard.',
            ),
          };
        }

        if (response.status === 401) {
          clearAccountState();
          return {
            ok: false,
            message: 'Ta session a expiré. Reconnecte-toi.',
          };
        }

        if (!response.ok || !payload) {
          return {
            ok: false,
            message: readErrorMessage(payload, 'Impossible de sauvegarder ton profil.'),
          };
        }

        const updated = payload as ProfileData;
        setProfile(updated);
        writeCachedProfile(updated);
        return { ok: true };
      } catch {
        return { ok: false, message: 'Connexion perdue. Réessaie dans un instant.' };
      }
    },
    [],
  );

  const toggleFavorite = useCallback(
    async (
      gameSlug: string,
    ): Promise<{ ok: true; queued: boolean; active: boolean } | { ok: false; message: string }> => {
      if (!profile) {
        return { ok: false, message: 'Connecte-toi pour enregistrer tes favoris.' };
      }
      const current = favoritesRef.current;
      const isCurrentlyFav = current.includes(gameSlug);
      const nextActive = !isCurrentlyFav;
      const optimistic = nextActive
        ? [gameSlug, ...current.filter((slug) => slug !== gameSlug)]
        : current.filter((slug) => slug !== gameSlug);

      favoritesRef.current = optimistic;
      setFavorites(optimistic);
      writeCachedFavorites(optimistic);

      if (!isOnline || dbUnavailable) {
        const queued = enqueueFavoriteMutation(gameSlug, nextActive ? 'add' : 'remove');
        setPendingSyncCount(queued.length);
        return { ok: true, queued: true, active: nextActive };
      }

      try {
        const response = await fetch(`/api/profile/favorites/${encodeURIComponent(gameSlug)}`, {
          method: nextActive ? 'PUT' : 'DELETE',
          credentials: 'include',
        });

        if (response.status === 503) {
          setDbUnavailable(true);
          const queued = enqueueFavoriteMutation(gameSlug, nextActive ? 'add' : 'remove');
          setPendingSyncCount(queued.length);
          return { ok: true, queued: true, active: nextActive };
        }

        if (response.status === 401) {
          clearAccountState();
          return { ok: false, message: 'Ta session a expiré. Reconnecte-toi.' };
        }

        if (!response.ok) {
          // Roll back only this slug so concurrent toggles on other games are preserved.
          const latest = favoritesRef.current;
          const rolledBack = nextActive
            ? latest.filter((slug) => slug !== gameSlug)
            : [gameSlug, ...latest.filter((slug) => slug !== gameSlug)];
          favoritesRef.current = rolledBack;
          setFavorites(rolledBack);
          writeCachedFavorites(rolledBack);
          const payload = await response.json().catch(() => null);
          return {
            ok: false,
            message: readErrorMessage(payload, 'Impossible de mettre à jour ce favori.'),
          };
        }

        const payload = (await response.json().catch(() => null)) as { favorites?: unknown } | null;
        if (payload && Array.isArray(payload.favorites)) {
          const synced = payload.favorites.filter((s): s is string => typeof s === 'string');
          const pendingFavOps = readOfflineQueue().filter(
            (item) => item.kind === 'favorite_add' || item.kind === 'favorite_remove',
          );
          if (pendingFavOps.length === 0) {
            favoritesRef.current = synced;
            setFavorites(synced);
            writeCachedFavorites(synced);
          }
        }
        return { ok: true, queued: false, active: nextActive };
      } catch {
        const queued = enqueueFavoriteMutation(gameSlug, nextActive ? 'add' : 'remove');
        setPendingSyncCount(queued.length);
        return { ok: true, queued: true, active: nextActive };
      }
    },
    [profile, isOnline, dbUnavailable, clearAccountState],
  );

  const recordGameSession = useCallback(
    async (
      session: GameSessionInput,
    ): Promise<{ ok: true; queued: boolean; archived: boolean } | { ok: false; message: string }> => {
      if (!profile || session.status !== 'terminee') {
        return { ok: true, queued: false, archived: false };
      }

      if (!isOnline || dbUnavailable) {
        const queued = enqueueFinishedSession(session);
        setPendingSyncCount(queued.length);
        return { ok: true, queued: true, archived: false };
      }

      try {
        const response = await fetch('/api/profile/sessions', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(session),
        });

        if (response.status === 503) {
          setDbUnavailable(true);
          const queued = enqueueFinishedSession(session);
          setPendingSyncCount(queued.length);
          return { ok: true, queued: true, archived: false };
        }

        if (response.status === 401) {
          clearAccountState();
          return { ok: false, message: 'Ta session a expiré. Reconnecte-toi.' };
        }

        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          return {
            ok: false,
            message: readErrorMessage(payload, "Impossible d'enregistrer la partie."),
          };
        }

        const payload = (await response.json().catch(() => null)) as {
          archived?: unknown;
          session?: ArchivedGameSession;
        } | null;
        if (payload?.archived === true && payload.session) {
          const archivedSession = payload.session;
          setSessions((prev) => {
            const withoutDup = prev.filter((item) => item.id !== archivedSession.id);
            return [archivedSession, ...withoutDup].sort(
              (a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt),
            );
          });
          return { ok: true, queued: false, archived: true };
        }
        return { ok: true, queued: false, archived: false };
      } catch {
        const queued = enqueueFinishedSession(session);
        setPendingSyncCount(queued.length);
        return { ok: true, queued: true, archived: false };
      }
    },
    [profile, isOnline, dbUnavailable, clearAccountState],
  );

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Best effort: always purge local profile/favorites cache on shared device.
    } finally {
      clearAccountState();
      setOAuthError(null);
    }
  }, [clearAccountState]);

  const deleteAccount = useCallback(async (): Promise<
    { ok: true } | { ok: false; message: string }
  > => {
    try {
      const response = await fetch('/api/profile', {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.status === 503) {
        setDbUnavailable(true);
        return {
          ok: false,
          message: 'Base de données momentanément indisponible.',
        };
      }

      if (response.status === 401) {
        clearAccountState();
        return {
          ok: false,
          message: 'Ta session a expiré. Reconnecte-toi pour supprimer ton compte.',
        };
      }

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        return {
          ok: false,
          message: readErrorMessage(payload, 'Impossible de supprimer le compte.'),
        };
      }

      clearAccountState();
      setOAuthError(null);
      return { ok: true };
    } catch {
      return { ok: false, message: 'Connexion perdue. Réessaie dans un instant.' };
    }
  }, [clearAccountState]);

  const clearOAuthError = useCallback(() => {
    setOAuthError(null);
  }, []);

  return {
    profile,
    favorites,
    sessions,
    pendingSyncCount,
    authLoading,
    dbUnavailable,
    googleEnabled,
    oauthError,
    clearOAuthError,
    startGoogleAuth,
    saveProfile,
    toggleFavorite,
    recordGameSession,
    syncOfflineQueue,
    signOut,
    deleteAccount,
    refresh,
  };
}
