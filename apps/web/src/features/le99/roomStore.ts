import type {
  Le99Card,
  Le99ErrorCode,
  Le99ExpiryWarningPayload,
  Le99PublicRoomState,
  Le99ScoreContestedPayload,
} from '@cdi/shared/le99-client';

export const TERMINAL_ERROR_CODES: ReadonlySet<Le99ErrorCode> = new Set([
  'ROOM_NOT_FOUND',
  'ROOM_EXPIRED',
  'ROOM_ALREADY_STARTED',
  'ROOM_FULL',
  'ROOM_CAPACITY_REACHED',
  'SESSION_EXPIRED',
]);

export interface Le99TerminalError {
  readonly code: Le99ErrorCode;
  readonly title: string;
  readonly message: string;
  readonly canCreateRoom: boolean;
}

export function mapTerminalError(code: Le99ErrorCode, fallbackMessage: string): Le99TerminalError {
  switch (code) {
    case 'ROOM_NOT_FOUND':
    case 'ROOM_EXPIRED':
      return {
        code,
        title: "Ce salon n'est plus actif.",
        message: 'Le code a expiré ou le serveur a été redémarré.',
        canCreateRoom: true,
      };
    case 'ROOM_ALREADY_STARTED':
      return {
        code,
        title: 'Partie déjà lancée',
        message: 'Impossible de rejoindre cette manche en cours.',
        canCreateRoom: true,
      };
    case 'ROOM_FULL':
      return {
        code,
        title: 'Salon complet',
        message: 'Ce salon a déjà atteint les 10 joueurs maximum.',
        canCreateRoom: true,
      };
    case 'ROOM_CAPACITY_REACHED':
      return {
        code,
        title: 'Taverne complète',
        message: 'Trop de salons sont ouverts en même temps. Réessaie dans un instant.',
        canCreateRoom: false,
      };
    default:
      return {
        code,
        title: 'Salon indisponible',
        message: fallbackMessage,
        canCreateRoom: true,
      };
  }
}

export function createActionId(prefix = 'act'): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}:${suffix}`.slice(0, 80);
}

export interface Le99ClientViewState {
  readonly status: 'prompt' | 'connecting' | 'active' | 'terminal_error';
  readonly playerId: string | null;
  readonly pseudo: string;
  readonly roomState: Le99PublicRoomState | null;
  readonly hand: readonly Le99Card[];
  readonly lastContested: Le99ScoreContestedPayload | null;
  readonly expiryWarning: Le99ExpiryWarningPayload | null;
  readonly inlineError: string | null;
  readonly terminalError: Le99TerminalError | null;
}

export function createInitialLe99ViewState(initialPseudo = ''): Le99ClientViewState {
  return {
    status: 'prompt',
    playerId: null,
    pseudo: initialPseudo,
    roomState: null,
    hand: [],
    lastContested: null,
    expiryWarning: null,
    inlineError: null,
    terminalError: null,
  };
}
