import { describe, expect, it } from 'vitest';
import { resolveInstallMode } from './installPrompt.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

describe('installer l’appli', () => {
  it('offers the right path, and nothing once installed', () => {
    const base = { hasPrompt: false, isStandalone: false, userAgent: IPHONE, maxTouchPoints: 5 };
    expect(resolveInstallMode(base)).toBe('ios');
    expect(resolveInstallMode({ ...base, isStandalone: true })).toBeNull();
    expect(resolveInstallMode({ ...base, userAgent: MAC })).toBe('ios');
    expect(resolveInstallMode({ ...base, userAgent: MAC, maxTouchPoints: 0 })).toBeNull();
    expect(resolveInstallMode({ ...base, userAgent: 'Android', hasPrompt: true })).toBe('prompt');
    expect(resolveInstallMode({ ...base, userAgent: 'Android' })).toBeNull();
  });
});
