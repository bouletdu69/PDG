export interface EventTargetLike {
  addEventListener(type: string, listener: (event?: unknown) => void): void;
  removeEventListener(type: string, listener: (event?: unknown) => void): void;
}

export interface DocumentLike extends EventTargetLike {
  readonly hidden?: boolean;
}

export interface PointerTargetLike {
  setPointerCapture?(pointerId: number): void;
  releasePointerCapture?(pointerId: number): void;
  hasPointerCapture?(pointerId: number): boolean;
}

export interface PointerEventLike {
  readonly pointerId?: number;
  readonly currentTarget?: PointerTargetLike | null;
  preventDefault?(): void;
}

export interface KeyEventLike {
  readonly key?: string;
  readonly repeat?: boolean;
  preventDefault?(): void;
}

export interface ContextMenuEventLike {
  preventDefault?(): void;
}

export interface HoldToRevealControllerOptions {
  onChange: (revealed: boolean) => void;
  forceHidden?: boolean;
  windowTarget?: EventTargetLike | null;
  documentTarget?: DocumentLike | null;
}

export interface HoldToRevealController {
  handlePointerDown(event?: PointerEventLike): void;
  handlePointerUp(event?: PointerEventLike): void;
  handlePointerCancel(event?: PointerEventLike): void;
  handleLostPointerCapture(event?: PointerEventLike): void;
  handleKeyDown(event?: KeyEventLike): void;
  handleKeyUp(event?: KeyEventLike): void;
  handleBlur(): void;
  handleContextMenu(event?: ContextMenuEventLike): void;
  setForceHidden(nextForceHidden: boolean): void;
  hide(): void;
  isRevealed(): boolean;
  destroy(): void;
}

const REVEAL_KEYS = new Set([' ', 'Spacebar', 'Enter']);

export function createHoldToRevealController(
  options: HoldToRevealControllerOptions,
): HoldToRevealController {
  const win: EventTargetLike | null =
    options.windowTarget !== undefined
      ? options.windowTarget
      : typeof window !== 'undefined'
        ? window
        : null;
  const doc: DocumentLike | null =
    options.documentTarget !== undefined
      ? options.documentTarget
      : typeof document !== 'undefined'
        ? document
        : null;

  let revealed = false;
  let forceHidden = options.forceHidden === true;
  let capturedPointerId: number | null = null;
  let capturedTarget: PointerTargetLike | null = null;
  let isHandingOffCapture = false;
  let listenersAttached = false;

  const isStalePointerEvent = (event?: unknown): boolean => {
    const pointerId = (event as PointerEventLike | undefined)?.pointerId;
    return (
      capturedPointerId !== null &&
      typeof pointerId === 'number' &&
      pointerId !== capturedPointerId
    );
  };

  const releaseCapture = () => {
    if (capturedTarget && capturedPointerId !== null) {
      try {
        if (
          typeof capturedTarget.releasePointerCapture === 'function' &&
          (typeof capturedTarget.hasPointerCapture !== 'function' ||
            capturedTarget.hasPointerCapture(capturedPointerId))
        ) {
          capturedTarget.releasePointerCapture(capturedPointerId);
        }
      } catch {
        // Ignore capture release errors on detached or unsupported targets.
      }
    }
    capturedPointerId = null;
    capturedTarget = null;
  };

  const handleGlobalHide = () => {
    hide();
  };

  const handleGlobalPointerEnd = (event?: unknown) => {
    if (isStalePointerEvent(event)) {
      return;
    }
    hide();
  };

  const handleGlobalKeyUp = (event?: unknown) => {
    const key = (event as KeyEventLike | undefined)?.key;
    if (key && REVEAL_KEYS.has(key)) {
      hide();
    }
  };

  const handleVisibilityChange = () => {
    if (!doc || doc.hidden !== false) {
      hide();
    }
  };

  const attachGlobalListeners = () => {
    if (listenersAttached) return;
    listenersAttached = true;
    win?.addEventListener('pointerup', handleGlobalPointerEnd);
    win?.addEventListener('pointercancel', handleGlobalPointerEnd);
    win?.addEventListener('keyup', handleGlobalKeyUp);
    win?.addEventListener('blur', handleGlobalHide);
    doc?.addEventListener('visibilitychange', handleVisibilityChange);
  };

  const detachGlobalListeners = () => {
    if (!listenersAttached) return;
    listenersAttached = false;
    win?.removeEventListener('pointerup', handleGlobalPointerEnd);
    win?.removeEventListener('pointercancel', handleGlobalPointerEnd);
    win?.removeEventListener('keyup', handleGlobalKeyUp);
    win?.removeEventListener('blur', handleGlobalHide);
    doc?.removeEventListener('visibilitychange', handleVisibilityChange);
  };

  function reveal(): void {
    if (forceHidden) {
      return;
    }
    attachGlobalListeners();
    if (!revealed) {
      revealed = true;
      options.onChange(true);
    }
  }

  function hide(): void {
    releaseCapture();
    detachGlobalListeners();
    if (revealed) {
      revealed = false;
      options.onChange(false);
    }
  }

  function handlePointerDown(event?: PointerEventLike): void {
    event?.preventDefault?.();
    if (forceHidden) {
      return;
    }

    const target = event?.currentTarget ?? null;
    const pointerId = event?.pointerId;
    if (target && typeof pointerId === 'number' && typeof target.setPointerCapture === 'function') {
      if (capturedPointerId !== null && (capturedPointerId !== pointerId || capturedTarget !== target)) {
        isHandingOffCapture = true;
        try {
          releaseCapture();
        } finally {
          isHandingOffCapture = false;
        }
      }
      try {
        target.setPointerCapture(pointerId);
        capturedTarget = target;
        capturedPointerId = pointerId;
      } catch {
        // Fallback gracefully if pointer capture is rejected by the browser.
        capturedTarget = null;
        capturedPointerId = null;
      }
    }

    reveal();
  }

  function handlePointerUp(event?: PointerEventLike): void {
    if (isStalePointerEvent(event)) {
      return;
    }
    hide();
  }

  function handlePointerCancel(event?: PointerEventLike): void {
    if (isStalePointerEvent(event)) {
      return;
    }
    hide();
  }

  function handleLostPointerCapture(event?: PointerEventLike): void {
    if (isHandingOffCapture || isStalePointerEvent(event)) {
      return;
    }
    hide();
  }

  function handleKeyDown(event?: KeyEventLike): void {
    if (!event?.key || !REVEAL_KEYS.has(event.key)) {
      return;
    }
    event.preventDefault?.();
    if (forceHidden || event.repeat) {
      return;
    }
    reveal();
  }

  function handleKeyUp(event?: KeyEventLike): void {
    if (!event?.key || !REVEAL_KEYS.has(event.key)) {
      return;
    }
    hide();
  }

  function handleBlur(): void {
    hide();
  }

  function handleContextMenu(event?: ContextMenuEventLike): void {
    event?.preventDefault?.();
  }

  function setForceHidden(nextForceHidden: boolean): void {
    forceHidden = nextForceHidden;
    if (nextForceHidden) {
      hide();
    }
  }

  function isRevealed(): boolean {
    return revealed;
  }

  function destroy(): void {
    hide();
  }

  return {
    handlePointerDown,
    handlePointerUp,
    handlePointerCancel,
    handleLostPointerCapture,
    handleKeyDown,
    handleKeyUp,
    handleBlur,
    handleContextMenu,
    setForceHidden,
    hide,
    isRevealed,
    destroy,
  };
}
