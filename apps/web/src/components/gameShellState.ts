export const GAME_SHELL_GUARD_KEY = 'cdiGameShellGuard';
export const GAME_SHELL_EXIT_TITLE = 'Quitter la partie en cours ?';
export const GAME_SHELL_EXIT_DESC = 'Ta manche sera interrompue.';
export const GAME_SHELL_EXIT_CONFIRM = 'Quitter';
export const GAME_SHELL_EXIT_CANCEL = 'Rester en partie';

export type GameShellPhase = 'playing' | 'confirm_exit' | 'exited';

export interface GameShellState {
  readonly phase: GameShellPhase;
}

export function createInitialGameShellState(): GameShellState {
  return { phase: 'playing' };
}

export function requestGameShellExit(state: GameShellState): GameShellState {
  if (state.phase === 'exited') {
    return state;
  }
  return { phase: 'confirm_exit' };
}

export function cancelGameShellExit(state: GameShellState): GameShellState {
  if (state.phase === 'exited') {
    return state;
  }
  return { phase: 'playing' };
}

export function confirmGameShellExit(): GameShellState {
  return { phase: 'exited' };
}

export function isGameShellGuardState(historyState: unknown): boolean {
  if (!historyState || typeof historyState !== 'object') {
    return false;
  }
  return (historyState as Record<string, unknown>)[GAME_SHELL_GUARD_KEY] === true;
}
