import { useCallback, useEffect, useRef, useState } from 'react';
import {
  OAUTH_ERROR_MESSAGE,
  sanitizeReturnTo,
  type ProfileData,
} from '@cdi/shared/profile-client';
import { recordAuthState } from '../../lib/telemetry.js';
import {
  consumePendingReturnTo,
  purgeAccountLocalCache,
  readCachedProfile,
  savePendingReturnTo,
  writeCachedProfile,
} from './profileCache.js';

export interface UseProfileAuthOptions {
  readonly isOnline: boolean;
  readonly onRestoreReturnTo?: (path: string) => void;
  readonly onOAuthError?: () => void;
}

export interface ProfileAuthState {
  readonly profile: ProfileData | null;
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

  const refresh = useCallback(async () => {
    if (!isOnline) {
      setAuthLoading(false);
      emitAuthStateOnce(readCachedProfile() ? 'connecte' : 'guest');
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
        purgeAccountLocalCache();
        setProfile(null);
        emitAuthStateOnce('guest');
        return;
      }

      if (profileRes.ok) {
        const data = (await profileRes.json()) as ProfileData;
        setProfile(data);
        writeCachedProfile(data);
        emitAuthStateOnce('connecte');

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
  }, [isOnline, emitAuthStateOnce]);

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
          purgeAccountLocalCache();
          setProfile(null);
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

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Best effort: always purge local profile/favorites cache on shared device.
    } finally {
      purgeAccountLocalCache();
      setProfile(null);
      setOAuthError(null);
    }
  }, []);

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
        purgeAccountLocalCache();
        setProfile(null);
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

      purgeAccountLocalCache();
      setProfile(null);
      setOAuthError(null);
      return { ok: true };
    } catch {
      return { ok: false, message: 'Connexion perdue. Réessaie dans un instant.' };
    }
  }, []);

  const clearOAuthError = useCallback(() => {
    setOAuthError(null);
  }, []);

  return {
    profile,
    authLoading,
    dbUnavailable,
    googleEnabled,
    oauthError,
    clearOAuthError,
    startGoogleAuth,
    saveProfile,
    signOut,
    deleteAccount,
    refresh,
  };
}
