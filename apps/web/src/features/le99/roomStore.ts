import type {
  Le99Card,
  Le99ErrorCode,
  Le99ExpiryWarningPayload,
  Le99HostTransferReason,
  Le99PublicPlayer,
  Le99PublicRoomState,
  Le99ScoreContestedPayload,
} from '@cdi/shared/le99-client';

export type Le99ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export const MANUAL_RETRY_DELAY_MS = 5_000;
export const STATUS_TOAST_DURATION_MS = 2_000;
export const HOST_TRANSFER_NOTICE_MS = 5_000;

export const ST4_COPY = {
  selfReconnecting: 'Connexion perdue — Reconnexion en cours… Ta main reste au chaud.',
  retryNow: 'Réessayer maintenant',
  playerReconnecting: (pseudo: string) => `${pseudo} se reconnecte… Sa main reste au chaud.`,
  skipTurn: 'Passer son tour',
  kickPlayer: 'Retirer du salon',
  reconnectedToast: (reconnectMs: number) =>
    `De retour en ligne (${formatReconnectSeconds(reconnectMs)} s).`,
  playerBackToast: (pseudo: string) => `${pseudo} est de retour à la table.`,
  hostTransferred: (newHostPseudo: string, reason: Le99HostTransferReason) =>
    reason === 'leave'
      ? `${newHostPseudo} reprend le rôle d'hôte.`
      : `Relais automatique : ${newHostPseudo} est maintenant l'hôte.`,
  multiTabEvictedTitle: 'Session reprise ailleurs',
  multiTabEvictedMessage: 'Cette partie est maintenant ouverte sur un autre onglet ou appareil.',
  kickedTitle: 'Retiré du salon',
  kickedMessage: "Tu as été retiré du salon par l'hôte.",
} as const;

export function formatReconnectSeconds(ms: number): string {
  const safeMs = Math.max(0, ms);
  return (safeMs / 1000).toFixed(1).replace('.', ',');
}

export function shouldClearRoomTokenOnFinished(state: Le99PublicRoomState): boolean {
  if (state.phase !== 'finished') {
    return false;
  }
  return state.players.length < state.minPlayers;
}

export function getHostRescueTargets(
  roomState: Le99PublicRoomState,
  currentPlayerId: string,
): Le99PublicPlayer[] {
  if (roomState.phase !== 'playing' || roomState.hostPlayerId !== currentPlayerId) {
    return [];
  }
  return roomState.players.filter(
    (player) =>
      !player.isConnected && player.hostRescueReady && player.playerId !== currentPlayerId,
  );
}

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
    case 'SESSION_EXPIRED':
      return {
        code,
        title: 'Session expirée',
        message: "Tu es resté absent trop longtemps (120 s) ou tu as été retiré du salon.",
        canCreateRoom: true,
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
  readonly connectionStatus: Le99ConnectionStatus;
  readonly showManualRetry: boolean;
  readonly statusToast: string | null;
  readonly hostTransferNotice: string | null;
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
    connectionStatus: 'connected',
    showManualRetry: false,
    statusToast: null,
    hostTransferNotice: null,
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
