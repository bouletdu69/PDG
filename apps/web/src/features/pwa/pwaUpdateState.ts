export const UPDATE_BANNER_TEXT = 'Nouvelle version prête';
export const UPDATE_BANNER_CTA = 'Actualiser';

export interface PwaUpdateVisibilityInput {
  readonly needRefresh: boolean;
  readonly isGameActive: boolean;
}

export interface PwaUpdateActionInput extends PwaUpdateVisibilityInput {
  readonly isUpdating: boolean;
}

export function shouldShowUpdateBanner(input: PwaUpdateVisibilityInput): boolean {
  return input.needRefresh && !input.isGameActive;
}

export function canApplyPwaUpdate(input: PwaUpdateActionInput): boolean {
  return input.needRefresh && !input.isGameActive && !input.isUpdating;
}

export interface PwaAutoReloadInput extends PwaUpdateVisibilityInput {
  readonly isRoomRoute: boolean;
  readonly hasInteracted: boolean;
}

/** Seulement à l'ouverture : rien n'est commencé, donc rien ne peut être perdu. */
export function shouldAutoReload(input: PwaAutoReloadInput): boolean {
  return (
    input.needRefresh && !input.isGameActive && !input.isRoomRoute && !input.hasInteracted
  );
}

const UPDATE_RELOAD_KEY = 'cdi_update_reload_v1';

export function reloadForUpdate(): void {
  try {
    window.sessionStorage.setItem(UPDATE_RELOAD_KEY, '1');
  } catch {
    // Stockage bloqué : la session sera seulement comptée deux fois.
  }
  window.location.reload();
}

/** Vrai une seule fois après un rechargement de mise à jour : même session pour les mesures. */
export function consumeUpdateReload(): boolean {
  try {
    const isUpdateReload = window.sessionStorage.getItem(UPDATE_RELOAD_KEY) !== null;
    window.sessionStorage.removeItem(UPDATE_RELOAD_KEY);
    return isUpdateReload;
  } catch {
    return false;
  }
}
