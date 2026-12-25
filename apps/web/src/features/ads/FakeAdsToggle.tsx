import { setFakeAdsEnabled, useFakeAdsEnabled } from './fakeAdsSetting.js';

export function FakeAdsToggle() {
  const enabled = useFakeAdsEnabled();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => setFakeAdsEnabled(!enabled)}
      className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] bg-surface-slate-hi px-3.5 text-left font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
    >
      <span>Fausses pubs en partie</span>
      <span
        className={`shrink-0 rounded-[8px] border-2 border-ink-outline px-2 py-0.5 font-mono text-[12px] font-bold ${
          enabled ? 'bg-diff-souka text-white' : 'bg-surface-night text-ink-muted'
        }`}
      >
        {enabled ? 'Oui' : 'Non'}
      </span>
    </button>
  );
}
