export type AppRoute =
  | { readonly kind: 'home' }
  | { readonly kind: 'room'; readonly roomCode: string };

const ROOM_PATH_RE = /^\/room\/([^/]+)\/?$/;
const VALID_ROOM_CODE_RE = /^[A-Z0-9]{1,12}$/;

export function normalizeRoomCode(raw: string): string | null {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const normalized = decoded.trim().toUpperCase();
  return VALID_ROOM_CODE_RE.test(normalized) ? normalized : null;
}

export function parseAppRoute(pathname: string): AppRoute {
  const cleanPath = pathname.split('?')[0]?.split('#')[0] ?? '/';
  const match = ROOM_PATH_RE.exec(cleanPath);
  if (match && match[1]) {
    const roomCode = normalizeRoomCode(match[1]);
    if (roomCode) {
      return { kind: 'room', roomCode };
    }
  }
  return { kind: 'home' };
}

export function formatAppRoute(route: AppRoute): string {
  if (route.kind === 'room') {
    return `/room/${encodeURIComponent(route.roomCode)}`;
  }
  return '/';
}
