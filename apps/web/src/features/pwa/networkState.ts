export const OFFLINE_ROOM_TITLE = '4G requise pour le salon QR';
export const OFFLINE_ROOM_MESSAGE =
  '4G requise pour le salon QR. Les jeux locaux restent ouverts.';
export const OFFLINE_RETRY_LABEL = 'Réessayer maintenant';
export const OFFLINE_HOME_LABEL = 'Retour à la Taverne';
export const RECONNECTED_BANNER_TEXT = '4G revenue · Salons QR disponibles.';

export function getInitialOnlineStatus(nav?: { onLine?: boolean } | null): boolean {
  const target =
    nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : undefined;
  if (!target || typeof target.onLine !== 'boolean') {
    return true;
  }
  return target.onLine;
}

export function getOfflineBadgeText(totalCount: number): string {
  return `Hors-ligne · Les ${totalCount} règles et le Bar restent prêts.`;
}

export function shouldShowRoomOfflineScreen(input: {
  readonly isRoomRoute: boolean;
  readonly isOnline: boolean;
  readonly isGameActive?: boolean;
}): boolean {
  return input.isRoomRoute && !input.isOnline && !input.isGameActive;
}

export function shouldShowLocalOfflineBadge(input: {
  readonly isRoomRoute: boolean;
  readonly isOnline: boolean;
  readonly isGameActive: boolean;
}): boolean {
  return !input.isOnline && !input.isRoomRoute && !input.isGameActive;
}
