export const PROFILE_PSEUDO_MIN = 2;
export const PROFILE_PSEUDO_MAX = 16;
export const DEFAULT_AVATAR_ID = 'chat-nocturne';
export const DEFAULT_GUEST_PSEUDO = 'Invité';

export interface AvatarEntry {
  readonly id: string;
  readonly label: string;
  readonly bgHex: string;
  readonly accentHex: string;
  readonly publicSafe: boolean;
}

export const STATIC_AVATARS: readonly AvatarEntry[] = [
  {
    id: 'chat-nocturne',
    label: 'Chat Nocturne',
    bgHex: '#32294A',
    accentHex: '#FFB800',
    publicSafe: true,
  },
  {
    id: 'renard-bar',
    label: 'Renard du Comptoir',
    bgHex: '#3C2220',
    accentHex: '#E08E1B',
    publicSafe: true,
  },
  {
    id: 'chouette-table',
    label: 'Chouette Stratège',
    bgHex: '#1B5C3E',
    accentHex: '#FDF7EC',
    publicSafe: true,
  },
  {
    id: 'ours-fute',
    label: 'Ours du Coin',
    bgHex: '#2B223D',
    accentHex: '#C87624',
    publicSafe: true,
  },
  {
    id: 'grenouille-de',
    label: 'Grenouille à Dés',
    bgHex: '#1B7A48',
    accentHex: '#FFB800',
    publicSafe: true,
  },
  {
    id: 'corbeau-carte',
    label: 'Corbeau As',
    bgHex: '#181423',
    accentHex: '#C92434',
    publicSafe: true,
  },
  {
    id: 'loutre-mousse',
    label: 'Loutre Mousse',
    bgHex: '#26384B',
    accentHex: '#FFB800',
    publicSafe: true,
  },
  {
    id: 'dragon-feu',
    label: 'Dragon de Cheminée',
    bgHex: '#4A1D28',
    accentHex: '#FFB800',
    publicSafe: true,
  },
] as const;

export type AvatarId = (typeof STATIC_AVATARS)[number]['id'];

const AVATAR_ID_SET = new Set<string>(STATIC_AVATARS.map((avatar) => avatar.id));

export interface ProfileData {
  readonly userId: string;
  readonly pseudo: string;
  readonly avatarId: string;
  readonly status: 'incomplet' | 'actif';
  readonly email: string | null;
  readonly updatedAt: string;
}

export interface ProfileCacheData {
  readonly userId: string;
  readonly pseudo: string;
  readonly avatarId: string;
  readonly status: 'incomplet' | 'actif';
  readonly updatedAt: string;
}

export function isValidAvatarId(value: string): boolean {
  return AVATAR_ID_SET.has(value);
}

export function getAvatarById(avatarId: string): AvatarEntry {
  const found = STATIC_AVATARS.find((avatar) => avatar.id === avatarId);
  return found ?? STATIC_AVATARS[0]!;
}

export function normalizePseudo(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function validatePseudoClient(
  raw: string,
): { readonly ok: true; readonly pseudo: string } | { readonly ok: false; readonly message: string } {
  const normalized = normalizePseudo(raw);
  if (normalized.length < PROFILE_PSEUDO_MIN) {
    return {
      ok: false,
      message: `Le pseudo doit contenir au moins ${PROFILE_PSEUDO_MIN} caractères.`,
    };
  }
  if (normalized.length > PROFILE_PSEUDO_MAX) {
    return {
      ok: false,
      message: `Le pseudo ne doit pas dépasser ${PROFILE_PSEUDO_MAX} caractères.`,
    };
  }
  return { ok: true, pseudo: normalized };
}

/**
 * Valide une route `returnTo` interne (chemins relatifs uniquement, zéro open-redirect).
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (typeof raw !== 'string') {
    return '/';
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || !trimmed.startsWith('/')) {
    return '/';
  }
  // Refuse protocol-relative URLs (//evil.com), backslashes, or control characters.
  if (
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return '/';
  }
  // Also reject /api/* and /socket.io/* redirects after OAuth login.
  const pathname = trimmed.split('?')[0]?.split('#')[0] ?? '/';
  if (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/socket.io' ||
    pathname.startsWith('/socket.io/')
  ) {
    return '/';
  }
  return trimmed;
}

export const OAUTH_ERROR_MESSAGE = 'Connexion impossible pour le moment.';
