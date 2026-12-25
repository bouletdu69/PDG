import type { ProfileStats } from '@cdi/shared/session-client';

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function parseProfileStats(value: unknown): ProfileStats | null {
  const stats = value as Partial<ProfileStats> | null;
  if (!stats || typeof stats !== 'object') return null;
  const { games, wins, losses, durationS, byGame } = stats;
  if (!isCount(games) || !isCount(wins) || !isCount(losses) || !isCount(durationS)) return null;
  if (!Array.isArray(byGame)) return null;
  const isValid = byGame.every(
    (game) => typeof game?.gameSlug === 'string' && isCount(game.games) && isCount(game.wins),
  );
  return isValid ? { games, wins, losses, durationS, byGame } : null;
}

export function formatPlayTime(durationS: number): string {
  const minutes = Math.round(durationS / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}
