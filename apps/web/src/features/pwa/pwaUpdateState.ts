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

export interface PwaNeedReloadDecisionInput {
  readonly isGameActive: boolean;
  readonly userRequestedReload: boolean;
}

export function shouldReloadOnNeedReload(input: PwaNeedReloadDecisionInput): boolean {
  return !input.isGameActive && input.userRequestedReload;
}
