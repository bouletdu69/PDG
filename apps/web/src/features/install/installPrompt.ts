import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/** `prompt` : le navigateur sait installer. `ios` : il faut passer par le menu Partager. */
export type InstallMode = 'prompt' | 'ios' | null;

const listeners = new Set<() => void>();
let deferredPrompt: InstallPromptEvent | null = null;
let isInstalled = false;

const notify = () => listeners.forEach((listener) => listener());

export function resolveInstallMode(env: {
  readonly hasPrompt: boolean;
  readonly isStandalone: boolean;
  readonly userAgent: string;
  readonly maxTouchPoints: number;
}): InstallMode {
  if (env.isStandalone) return null;
  if (env.hasPrompt) return 'prompt';
  // Un iPad récent se présente comme un Mac, mais avec un écran tactile.
  const isIos =
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
  return isIos ? 'ios' : null;
}

function readInstallMode(): InstallMode {
  if (typeof window === 'undefined') return null;
  return resolveInstallMode({
    hasPrompt: deferredPrompt !== null,
    isStandalone:
      isInstalled ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

/** À appeler avant le rendu : Chrome n'envoie l'événement qu'une fois, très tôt. */
export function listenForInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    isInstalled = true;
    notify();
  });
}

export async function promptInstall(): Promise<void> {
  const event = deferredPrompt;
  // Un même événement ne sert qu'une fois ; Chrome en renvoie un si on refuse.
  deferredPrompt = null;
  notify();
  await event?.prompt().catch(() => undefined);
}

export function useInstallMode(): InstallMode {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    readInstallMode,
    () => null,
  );
}
