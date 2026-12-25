import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';

export const WELCOME_GUIDE_STORAGE_KEY = 'cdi_welcome_guide_seen_v2';

export interface ShouldAutoOpenWelcomeGuideInput {
  readonly hasSeen: boolean;
  readonly isRoomRoute: boolean;
  readonly isLe99SurfaceOpen: boolean;
  readonly isGameActive: boolean;
  readonly hasActiveLocalGame: boolean;
  readonly hasOAuthError: boolean;
}

export function hasSeenWelcomeGuide(storage: KeyValueStorage = safeStorage): boolean {
  return storage.getItem(WELCOME_GUIDE_STORAGE_KEY) === '1';
}

export function markWelcomeGuideSeen(storage: KeyValueStorage = safeStorage): void {
  storage.setItem(WELCOME_GUIDE_STORAGE_KEY, '1');
}

export function shouldAutoOpenWelcomeGuide(input: ShouldAutoOpenWelcomeGuideInput): boolean {
  if (input.hasSeen) return false;
  if (input.isRoomRoute) return false;
  if (input.isLe99SurfaceOpen) return false;
  if (input.isGameActive) return false;
  if (input.hasActiveLocalGame) return false;
  if (input.hasOAuthError) return false;
  return true;
}

export function hasOAuthErrorInUrl(search?: string): boolean {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!rawSearch) return false;
  const params = new URLSearchParams(rawSearch);
  return Boolean(params.get('auth_error') || params.get('error'));
}
