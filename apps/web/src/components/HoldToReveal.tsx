import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EyeIcon, EyeOffIcon } from './Icons.js';
import {
  createHoldToRevealController,
  type HoldToRevealController,
} from './holdToRevealController.js';

export const HOLD_TO_REVEAL_HIDDEN_LABEL = 'Maintenir pour voir la main';
export const HOLD_TO_REVEAL_ACTIVE_LABEL = 'Relâche pour cacher';

export interface HoldToRevealProps {
  children: ReactNode | ((revealed: boolean) => ReactNode);
  hiddenLabel?: string;
  revealedLabel?: string;
  forceHidden?: boolean;
  className?: string;
  buttonClassName?: string;
  onRevealChange?: (revealed: boolean) => void;
}

const ANTI_PEEK_SURFACE_STYLE = {
  touchAction: 'none' as const,
  userSelect: 'none' as const,
  WebkitUserSelect: 'none' as const,
  WebkitTouchCallout: 'none' as const,
};

export function HoldToReveal({
  children,
  hiddenLabel = HOLD_TO_REVEAL_HIDDEN_LABEL,
  revealedLabel = HOLD_TO_REVEAL_ACTIVE_LABEL,
  forceHidden = false,
  className = '',
  buttonClassName = '',
  onRevealChange,
}: HoldToRevealProps) {
  const [revealed, setRevealed] = useState(false);
  const onRevealChangeRef = useRef(onRevealChange);
  const forceHiddenRef = useRef(forceHidden);
  const controllerRef = useRef<HoldToRevealController | null>(null);

  useEffect(() => {
    onRevealChangeRef.current = onRevealChange;
  }, [onRevealChange]);

  useEffect(() => {
    forceHiddenRef.current = forceHidden;
  }, [forceHidden]);

  useEffect(() => {
    const controller = createHoldToRevealController({
      forceHidden: forceHiddenRef.current,
      onChange: (next) => {
        setRevealed(next);
        onRevealChangeRef.current?.(next);
      },
    });
    controller.setForceHidden(forceHiddenRef.current);
    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setForceHidden(forceHidden);
  }, [forceHidden]);

  const isVisible = revealed && !forceHidden;

  return (
    <div
      className={`flex flex-col gap-3 ${className}`}
      style={ANTI_PEEK_SURFACE_STYLE}
      onContextMenu={(event) => controllerRef.current?.handleContextMenu(event)}
    >
      <div
        onPointerDown={(event) => controllerRef.current?.handlePointerDown(event)}
        onPointerUp={(event) => controllerRef.current?.handlePointerUp(event)}
        onPointerCancel={(event) => controllerRef.current?.handlePointerCancel(event)}
        onLostPointerCapture={(event) => controllerRef.current?.handleLostPointerCapture(event)}
        style={ANTI_PEEK_SURFACE_STYLE}
      >
        {typeof children === 'function' ? children(isVisible) : children}
      </div>

      <button
        type="button"
        disabled={forceHidden}
        aria-pressed={isVisible}
        onPointerDown={(event) => controllerRef.current?.handlePointerDown(event)}
        onPointerUp={(event) => controllerRef.current?.handlePointerUp(event)}
        onPointerCancel={(event) => controllerRef.current?.handlePointerCancel(event)}
        onLostPointerCapture={(event) => controllerRef.current?.handleLostPointerCapture(event)}
        onKeyDown={(event) => controllerRef.current?.handleKeyDown(event)}
        onKeyUp={(event) => controllerRef.current?.handleKeyUp(event)}
        onBlur={() => controllerRef.current?.handleBlur()}
        onContextMenu={(event) => controllerRef.current?.handleContextMenu(event)}
        style={ANTI_PEEK_SURFACE_STYLE}
        className={`cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-4 font-display text-[15px] font-black tracking-[0.02em] uppercase disabled:cursor-not-allowed disabled:opacity-65 ${
          isVisible
            ? 'bg-primary-amber text-ink-on-amber'
            : 'bg-surface-slate-hi text-ink-light'
        } ${buttonClassName}`}
      >
        {isVisible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
        <span>{isVisible ? revealedLabel : hiddenLabel}</span>
      </button>
    </div>
  );
}
