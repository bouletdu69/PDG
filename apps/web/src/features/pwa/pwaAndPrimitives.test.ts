import { describe, expect, it, vi } from 'vitest';
import {
  cancelGameShellExit,
  confirmGameShellExit,
  createInitialGameShellState,
  GAME_SHELL_GUARD_KEY,
  isGameShellGuardState,
  requestGameShellExit,
} from '../../components/gameShellState.js';
import {
  createHoldToRevealController,
  type DocumentLike,
  type EventTargetLike,
} from '../../components/holdToRevealController.js';
import { createActiveGameRegistry } from './activeGameRegistry.js';
import {
  getInitialOnlineStatus,
  getOfflineBadgeText,
  shouldShowLocalOfflineBadge,
  shouldShowRoomOfflineScreen,
} from './networkState.js';
import {
  canApplyPwaUpdate,
  shouldAutoReload,
  shouldShowUpdateBanner,
} from './pwaUpdateState.js';

function createFakeEventTarget(): EventTargetLike & {
  emit(type: string, event?: unknown): void;
  listenerCount(type: string): number;
} {
  const listeners = new Map<string, Set<(event?: unknown) => void>>();
  return {
    addEventListener(type, listener) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type, event) {
      for (const listener of listeners.get(type) ?? []) {
        listener(event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function createFakeDocument(hidden = false): DocumentLike & {
  hidden: boolean;
  emit(type: string, event?: unknown): void;
  listenerCount(type: string): number;
} {
  const target = createFakeEventTarget();
  return {
    hidden,
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    emit: target.emit,
    listenerCount: target.listenerCount,
  };
}

describe('activeGameRegistry (E01-REQ-14.1 / E01-REQ-16)', () => {
  it('tracks nested locks idempotently and notifies subscribers on active transitions', () => {
    const registry = createActiveGameRegistry();
    const states: boolean[] = [];
    const unsubscribe = registry.subscribe(() => states.push(registry.isActive()));

    const releaseA = registry.acquire();
    const releaseB = registry.acquire();
    expect(registry.isActive()).toBe(true);
    expect(registry.getCount()).toBe(2);

    releaseA();
    releaseA(); // idempotent double release
    expect(registry.isActive()).toBe(true);
    expect(registry.getCount()).toBe(1);

    releaseB();
    expect(registry.isActive()).toBe(false);
    expect(registry.getCount()).toBe(0);
    expect(states).toEqual([true, false]);

    unsubscribe();
  });
});

describe('pwaUpdateState (E01-REQ-14.1)', () => {
  it('shows update banner only outside active games and blocks update while playing', () => {
    expect(shouldShowUpdateBanner({ needRefresh: false, isGameActive: false })).toBe(false);
    expect(shouldShowUpdateBanner({ needRefresh: true, isGameActive: true })).toBe(false);
    expect(shouldShowUpdateBanner({ needRefresh: true, isGameActive: false })).toBe(true);

    expect(
      canApplyPwaUpdate({ needRefresh: true, isGameActive: true, isUpdating: false }),
    ).toBe(false);
    expect(
      canApplyPwaUpdate({ needRefresh: true, isGameActive: false, isUpdating: true }),
    ).toBe(false);
    expect(
      canApplyPwaUpdate({ needRefresh: true, isGameActive: false, isUpdating: false }),
    ).toBe(true);
  });

  it('reloads by itself only on an untouched page, outside games and rooms', () => {
    const opening = {
      needRefresh: true,
      isGameActive: false,
      isRoomRoute: false,
      hasInteracted: false,
    };
    expect(shouldAutoReload(opening)).toBe(true);
    expect(shouldAutoReload({ ...opening, needRefresh: false })).toBe(false);
    expect(shouldAutoReload({ ...opening, isGameActive: true })).toBe(false);
    expect(shouldAutoReload({ ...opening, isRoomRoute: true })).toBe(false);
    expect(shouldAutoReload({ ...opening, hasInteracted: true })).toBe(false);
  });
});

describe('networkState (E01-REQ-15 / ST-3)', () => {
  it('interpolates totalCount dynamically and selects room vs local offline UX', () => {
    expect(getInitialOnlineStatus({ onLine: false })).toBe(false);
    expect(getInitialOnlineStatus({ onLine: true })).toBe(true);
    expect(getInitialOnlineStatus({})).toBe(true);

    expect(getOfflineBadgeText(30)).toBe('Hors-ligne · Les 30 règles et le Bar restent prêts.');
    expect(getOfflineBadgeText(42)).toBe('Hors-ligne · Les 42 règles et le Bar restent prêts.');

    expect(shouldShowRoomOfflineScreen({ isRoomRoute: true, isOnline: false })).toBe(true);
    expect(
      shouldShowRoomOfflineScreen({ isRoomRoute: true, isOnline: false, isGameActive: true }),
    ).toBe(false);
    expect(shouldShowRoomOfflineScreen({ isRoomRoute: true, isOnline: true })).toBe(false);
    expect(shouldShowRoomOfflineScreen({ isRoomRoute: false, isOnline: false })).toBe(false);

    expect(
      shouldShowLocalOfflineBadge({ isRoomRoute: false, isOnline: false, isGameActive: false }),
    ).toBe(true);
    expect(
      shouldShowLocalOfflineBadge({ isRoomRoute: true, isOnline: false, isGameActive: false }),
    ).toBe(false);
    expect(
      shouldShowLocalOfflineBadge({ isRoomRoute: false, isOnline: false, isGameActive: true }),
    ).toBe(false);
  });
});

describe('gameShellState (E01-REQ-16)', () => {
  it('transitions cleanly through exit confirmation and detects history guard state', () => {
    const initial = createInitialGameShellState();
    expect(initial.phase).toBe('playing');

    const asking = requestGameShellExit(initial);
    expect(asking.phase).toBe('confirm_exit');

    const staying = cancelGameShellExit(asking);
    expect(staying.phase).toBe('playing');

    const exited = confirmGameShellExit();
    expect(exited.phase).toBe('exited');
    expect(requestGameShellExit(exited).phase).toBe('exited');
    expect(cancelGameShellExit(exited).phase).toBe('exited');

    expect(isGameShellGuardState({ [GAME_SHELL_GUARD_KEY]: true })).toBe(true);
    expect(isGameShellGuardState({ other: true })).toBe(false);
    expect(isGameShellGuardState(null)).toBe(false);
  });
});

describe('holdToRevealController (E01-REQ-16.1 / ST-5 / INV-4)', () => {
  it('reveals on pointerdown, captures pointer, blocks contextmenu and hides in < 100 ms on pointerup/pointercancel/blur/visibilitychange/keyup', () => {
    const fakeWin = createFakeEventTarget();
    const fakeDoc = createFakeDocument(false);
    const changes: Array<{ revealed: boolean; at: number }> = [];

    const controller = createHoldToRevealController({
      windowTarget: fakeWin,
      documentTarget: fakeDoc,
      onChange: (revealed) => changes.push({ revealed, at: performance.now() }),
    });

    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    const preventDefaultDown = vi.fn();
    const preventDefaultCtx = vi.fn();

    controller.handleContextMenu({ preventDefault: preventDefaultCtx });
    expect(preventDefaultCtx).toHaveBeenCalledTimes(1);

    // pointerdown -> pointerup
    controller.handlePointerDown({
      pointerId: 7,
      preventDefault: preventDefaultDown,
      currentTarget: {
        setPointerCapture,
        releasePointerCapture,
        hasPointerCapture: () => true,
      },
    });
    expect(preventDefaultDown).toHaveBeenCalledTimes(1);
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    expect(controller.isRevealed()).toBe(true);

    const tUp = performance.now();
    fakeWin.emit('pointerup');
    expect(controller.isRevealed()).toBe(false);
    expect(releasePointerCapture).toHaveBeenCalledWith(7);
    expect(performance.now() - tUp).toBeLessThan(100);

    // pointercancel
    controller.handlePointerDown();
    expect(controller.isRevealed()).toBe(true);
    const tCancel = performance.now();
    fakeWin.emit('pointercancel');
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tCancel).toBeLessThan(100);

    // blur
    controller.handlePointerDown();
    expect(controller.isRevealed()).toBe(true);
    const tBlur = performance.now();
    fakeWin.emit('blur');
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tBlur).toBeLessThan(100);

    // visibilitychange -> hidden
    controller.handlePointerDown();
    expect(controller.isRevealed()).toBe(true);
    const tVis = performance.now();
    fakeDoc.hidden = true;
    fakeDoc.emit('visibilitychange');
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tVis).toBeLessThan(100);
    fakeDoc.hidden = false;

    // keyboard Space & Enter
    controller.handleKeyDown({ key: ' ', preventDefault: vi.fn() });
    expect(controller.isRevealed()).toBe(true);
    const tSpace = performance.now();
    fakeWin.emit('keyup', { key: ' ' });
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tSpace).toBeLessThan(100);

    controller.handleKeyDown({ key: 'Enter', preventDefault: vi.fn() });
    expect(controller.isRevealed()).toBe(true);
    const tEnter = performance.now();
    controller.handleKeyUp({ key: 'Enter' });
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tEnter).toBeLessThan(100);

    // element-level blur (intra-window focus loss e.g. Tab or dialog open)
    controller.handleKeyDown({ key: ' ', preventDefault: vi.fn() });
    expect(controller.isRevealed()).toBe(true);
    const tElementBlur = performance.now();
    controller.handleBlur();
    expect(controller.isRevealed()).toBe(false);
    expect(performance.now() - tElementBlur).toBeLessThan(100);

    // listeners cleaned up after hide
    expect(fakeWin.listenerCount('pointerup')).toBe(0);
    expect(fakeWin.listenerCount('pointercancel')).toBe(0);
    expect(fakeWin.listenerCount('blur')).toBe(0);
    expect(fakeDoc.listenerCount('visibilitychange')).toBe(0);

    controller.destroy();
  });

  it('handles missing setPointerCapture gracefully and respects forceHidden', () => {
    const fakeWin = createFakeEventTarget();
    const fakeDoc = createFakeDocument(false);
    const onChange = vi.fn();

    const controller = createHoldToRevealController({
      windowTarget: fakeWin,
      documentTarget: fakeDoc,
      onChange,
    });

    // No setPointerCapture method on target
    controller.handlePointerDown({ pointerId: 1, currentTarget: {} });
    expect(controller.isRevealed()).toBe(true);

    // forceHidden re-masks immediately and blocks new reveals
    controller.setForceHidden(true);
    expect(controller.isRevealed()).toBe(false);

    controller.handlePointerDown({ pointerId: 2, currentTarget: {} });
    controller.handleKeyDown({ key: ' ' });
    expect(controller.isRevealed()).toBe(false);

    controller.setForceHidden(false);
    controller.handlePointerDown({ pointerId: 3, currentTarget: {} });
    expect(controller.isRevealed()).toBe(true);

    controller.destroy();
    expect(controller.isRevealed()).toBe(false);
  });

  it('releases the first captured pointer before capturing a second concurrent pointer', () => {
    const fakeWin = createFakeEventTarget();
    const fakeDoc = createFakeDocument(false);
    const onChange = vi.fn();
    const controller = createHoldToRevealController({
      windowTarget: fakeWin,
      documentTarget: fakeDoc,
      onChange,
    });

    const releaseFirst = vi.fn(() => {
      // Simulate synchronous lostpointercapture fired during handoff release.
      controller.handleLostPointerCapture({ pointerId: 11 });
    });
    const setFirst = vi.fn();
    const firstTarget = {
      setPointerCapture: setFirst,
      releasePointerCapture: releaseFirst,
      hasPointerCapture: (id: number) => id === 11,
    };

    const releaseSecond = vi.fn();
    const setSecond = vi.fn();
    const secondTarget = {
      setPointerCapture: setSecond,
      releasePointerCapture: releaseSecond,
      hasPointerCapture: (id: number) => id === 22,
    };

    controller.handlePointerDown({ pointerId: 11, currentTarget: firstTarget });
    expect(setFirst).toHaveBeenCalledWith(11);
    expect(releaseFirst).not.toHaveBeenCalled();

    // Second pointerdown releases pointer 11 before capturing pointer 22 without hiding/flickering.
    controller.handlePointerDown({ pointerId: 22, currentTarget: secondTarget });
    expect(releaseFirst).toHaveBeenCalledWith(11);
    expect(setSecond).toHaveBeenCalledWith(22);
    expect(controller.isRevealed()).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);

    // Async stale events for pointer 11 must not hide while pointer 22 is active.
    controller.handleLostPointerCapture({ pointerId: 11 });
    controller.handlePointerUp({ pointerId: 11 });
    controller.handlePointerCancel({ pointerId: 11 });
    fakeWin.emit('pointerup', { pointerId: 11 });
    expect(controller.isRevealed()).toBe(true);

    // Active pointer 22 release hides immediately.
    controller.handlePointerUp({ pointerId: 22 });
    expect(controller.isRevealed()).toBe(false);

    // Re-acquire pointer 22, then fail pointer 33 capture: pointer 22 was cleanly released.
    controller.handlePointerDown({ pointerId: 22, currentTarget: secondTarget });
    releaseSecond.mockClear();
    const failingTarget = {
      setPointerCapture: vi.fn(() => {
        throw new Error('InvalidPointerId');
      }),
      releasePointerCapture: vi.fn(),
    };
    controller.handlePointerDown({ pointerId: 33, currentTarget: failingTarget });
    expect(releaseSecond).toHaveBeenCalledWith(22);

    controller.destroy();
  });
});
