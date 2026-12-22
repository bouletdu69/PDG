import { useEffect, useRef } from 'react';
import { AGE_GATE_LEGAL_TEXT, type AgeGateState } from './ageGateState.js';
import { ShieldIcon } from '../../components/Icons.js';

interface AgeGateProps {
  state: Exclude<AgeGateState, 'verified'>;
  roomCode: string | null;
  onConfirm: () => void;
  onDecline: () => void;
  onReturnToGate: () => void;
}

export function AgeGate({
  state,
  roomCode,
  onConfirm,
  onDecline,
  onReturnToGate,
}: AgeGateProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const returnBtnRef = useRef<HTMLButtonElement | null>(null);
  const pushedByMountRef = useRef(false);
  const confirmingRef = useRef(false);

  useEffect(() => {
    const targetUrl = window.location.href;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      if (event.key === 'Tab' && cardRef.current) {
        const focusable = cardRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (!cardRef.current.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const handlePopState = () => {
      if (confirmingRef.current) return;
      window.history.pushState({ cdiAgeGateGuard: true }, '', targetUrl);
      pushedByMountRef.current = true;
    };

    const historyState = window.history.state as { cdiAgeGateGuard?: boolean } | null;
    if (!historyState?.cdiAgeGateGuard) {
      window.history.pushState({ cdiAgeGateGuard: true }, '', targetUrl);
      pushedByMountRef.current = true;
    }
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const handleConfirmClick = () => {
    if (confirmingRef.current) return;
    const historyState = window.history.state as { cdiAgeGateGuard?: boolean } | null;
    if (pushedByMountRef.current && historyState?.cdiAgeGateGuard) {
      confirmingRef.current = true;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('popstate', finish);
        window.clearTimeout(fallbackTimer);
        onConfirm();
      };
      const fallbackTimer = window.setTimeout(finish, 120);
      window.addEventListener('popstate', finish);
      window.history.back();
      return;
    }
    if (historyState?.cdiAgeGateGuard) {
      window.history.replaceState(null, '', window.location.href);
    }
    onConfirm();
  };

  useEffect(() => {
    if (state === 'ask') {
      confirmBtnRef.current?.focus();
    } else {
      returnBtnRef.current?.focus();
    }
  }, [state]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-surface-night"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex min-h-full w-full max-w-[480px] flex-col justify-center px-4 py-4">
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="age-gate-title"
          aria-describedby="age-gate-desc"
          className="cel-outline-drawer flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
        >
          {state === 'ask' ? (
            <>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-[8px] border-[2.5px] border-ink-outline bg-diff-nico px-2.5 py-1 font-display text-[12px] font-black tracking-[0.04em] text-white">
                  <ShieldIcon size={15} />
                  18+ · MAJEURS UNIQUEMENT
                </span>
              </div>

              <h1
                id="age-gate-title"
                className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
              >
                Bienvenue à La Taverne
              </h1>

              <p
                id="age-gate-desc"
                className="text-[15px] font-medium leading-[1.46] text-ink-muted"
              >
                Réservé aux majeurs (18+). {AGE_GATE_LEGAL_TEXT}
              </p>

              {roomCode ? (
                <p className="rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate-hi px-3 py-2 font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber tabular-nums">
                  Salon QR détecté : {roomCode} · Ouverture directe après validation.
                </p>
              ) : null}

              <div className="mt-1 flex flex-col gap-3">
                <button
                  ref={confirmBtnRef}
                  type="button"
                  onClick={handleConfirmClick}
                  className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-extrabold tracking-[0.02em] text-ink-on-amber uppercase"
                >
                  J&apos;ai 18 ans — Entrer
                </button>

                <button
                  type="button"
                  onClick={onDecline}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[15px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
                >
                  Moins de 18 ans
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="self-start rounded-[8px] border-[2.5px] border-ink-outline bg-diff-nico px-2.5 py-1 font-display text-[12px] font-black tracking-[0.04em] text-white">
                ACCÈS REFUSÉ
              </span>

              <h1
                id="age-gate-title"
                className="font-display text-[22px] font-black leading-[1.18] tracking-[-0.2px] text-ink-light uppercase"
              >
                Réservé aux majeurs
              </h1>

              <p
                id="age-gate-desc"
                className="text-[15px] font-medium leading-[1.46] text-ink-muted"
              >
                La Taverne n&apos;est pas accessible aux moins de 18 ans.
              </p>

              <button
                ref={returnBtnRef}
                type="button"
                onClick={onReturnToGate}
                className="cel-outline-sm cel-press mt-2 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-muted uppercase"
              >
                Revenir à la vérification
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
