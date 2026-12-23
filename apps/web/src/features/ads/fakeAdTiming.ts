/** Une pub toutes les 5 minutes, seulement quand la table laisse le téléphone tranquille. */
export const FAKE_AD_INTERVAL_MS = 5 * 60_000;
export const FAKE_AD_CALM_MS = 4_000;
/** Un tap parti juste avant la pub ne doit pas la fermer. */
export const FAKE_AD_GUARD_MS = 700;

export interface FakeAdClock {
  readonly now: number;
  readonly lastAdAt: number;
  readonly lastTouchAt: number;
  readonly isTouching: boolean;
}

export function isFakeAdDue({ now, lastAdAt, lastTouchAt, isTouching }: FakeAdClock): boolean {
  return (
    !isTouching && now - lastAdAt >= FAKE_AD_INTERVAL_MS && now - lastTouchAt >= FAKE_AD_CALM_MS
  );
}
