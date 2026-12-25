import { useEffect, useState } from 'react';
import type { ProfileStats as Stats } from '@cdi/shared/session-client';
import { TrophyIcon } from '../../components/Icons.js';
import { formatPlayTime, parseProfileStats } from './statsFormat.js';

interface ProfileStatsProps {
  gameNames: ReadonlyMap<string, string>;
  isOnline: boolean;
  /** Change quand une partie est enregistrée, pour recharger les stats. */
  refreshKey: string;
}

export function ProfileStats({ gameNames, isOnline, refreshKey }: ProfileStatsProps) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!isOnline) return;
    const controller = new AbortController();
    fetch('/api/profile/stats', { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        const next = response.ok ? parseProfileStats(await response.json()) : null;
        if (controller.signal.aborted) return;
        if (next) setStats(next);
        setHasFailed(next === null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasFailed(true);
      });
    return () => controller.abort();
  }, [isOnline, refreshKey]);

  const ranked = stats ? stats.wins + stats.losses : 0;
  const tiles = stats
    ? [
        { label: stats.games > 1 ? 'Parties' : 'Partie', value: String(stats.games) },
        { label: 'Victoires', value: ranked > 0 ? `${stats.wins}/${ranked}` : '–' },
        { label: 'Temps de jeu', value: formatPlayTime(stats.durationS) },
      ]
    : [];

  return (
    <section
      aria-labelledby="profile-stats-title"
      className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-night p-3.5"
    >
      <div className="flex items-center gap-2">
        <TrophyIcon size={17} className="text-primary-amber" />
        <h3
          id="profile-stats-title"
          className="font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          Mes stats
        </h3>
      </div>

      {stats && stats.games > 0 ? (
        <>
          <dl className="m-0 grid grid-cols-3 gap-2">
            {tiles.map(({ label, value }) => (
              <div
                key={label}
                className="flex min-w-0 flex-col-reverse items-center rounded-[10px] border-2 border-ink-outline bg-surface-slate-hi px-1 py-2 text-center"
              >
                <dt className="text-[12px] font-bold text-ink-muted">{label}</dt>
                <dd className="m-0 font-display text-[20px] font-black text-primary-amber tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-[14px] font-extrabold text-ink-light">Tes jeux préférés</p>
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {stats.byGame.slice(0, 3).map((game) => (
              <li
                key={game.gameSlug}
                className="flex items-center justify-between gap-2 text-[14px] font-semibold text-ink-light"
              >
                <span className="truncate">{gameNames.get(game.gameSlug) ?? game.gameSlug}</span>
                <span className="shrink-0 text-ink-muted tabular-nums">
                  {game.games} partie{game.games > 1 ? 's' : ''}
                  {game.wins > 0 ? ` · ${game.wins} gagnée${game.wins > 1 ? 's' : ''}` : ''}
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
        {!stats
          ? !isOnline
            ? 'Tes stats reviennent avec le réseau.'
            : hasFailed
              ? 'Impossible de charger tes stats pour le moment.'
              : 'Chargement…'
          : stats.games === 0
            ? 'Finis une partie avec « Terminer » pour lancer tes stats.'
            : 'Une victoire, c’est avoir le moins bu, gagné la course ou la manche. Touche « Terminer » en fin de partie pour qu’elle compte.'}
      </p>
    </section>
  );
}
