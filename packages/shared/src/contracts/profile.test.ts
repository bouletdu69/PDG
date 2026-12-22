import { describe, expect, it } from 'vitest';
import {
  OAUTH_ERROR_MESSAGE,
  PROFILE_PSEUDO_MAX,
  PROFILE_PSEUDO_MIN,
  STATIC_AVATARS,
  isValidAvatarId,
  normalizePseudo,
  profileResponseSchema,
  sanitizeReturnTo,
  updateProfileSchema,
  validatePseudoClient,
} from './profile.js';

describe('profile contract and helpers (E02-REQ-04, E02-REQ-05, INV-7)', () => {
  it('exposes static avatars marked publicSafe with unique ids', () => {
    expect(STATIC_AVATARS.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(STATIC_AVATARS.map((a) => a.id));
    expect(ids.size).toBe(STATIC_AVATARS.length);
    for (const avatar of STATIC_AVATARS) {
      expect(avatar.publicSafe).toBe(true);
      expect(avatar.label.trim().length).toBeGreaterThan(0);
      expect(isValidAvatarId(avatar.id)).toBe(true);
    }
    expect(isValidAvatarId('unknown-avatar')).toBe(false);
    expect(OAUTH_ERROR_MESSAGE).toBe('Connexion impossible pour le moment.');
  });

  it('normalizes and validates pseudos between 2 and 16 characters', () => {
    expect(normalizePseudo('  Sam   le  Chat  ')).toBe('Sam le Chat');

    expect(validatePseudoClient('  Sam  ')).toEqual({ ok: true, pseudo: 'Sam' });
    expect(validatePseudoClient('A').ok).toBe(false);
    expect(validatePseudoClient('   ').ok).toBe(false);
    expect(validatePseudoClient('x'.repeat(PROFILE_PSEUDO_MAX + 1)).ok).toBe(false);
    expect(validatePseudoClient('x'.repeat(PROFILE_PSEUDO_MIN)).ok).toBe(true);
    expect(validatePseudoClient('x'.repeat(PROFILE_PSEUDO_MAX)).ok).toBe(true);

    const parsed = updateProfileSchema.parse({
      pseudo: '  Sam  ',
      avatarId: STATIC_AVATARS[0]!.id,
    });
    expect(parsed).toEqual({
      pseudo: 'Sam',
      avatarId: STATIC_AVATARS[0]!.id,
    });

    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ pseudo: 'A' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ avatarId: 'evil-avatar' }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ pseudo: 'Sam', extraField: true }).success,
    ).toBe(false);
  });

  it('validates profileResponseSchema strictly', () => {
    const valid = profileResponseSchema.safeParse({
      userId: '11111111-1111-4111-8111-111111111111',
      pseudo: 'Sam',
      avatarId: STATIC_AVATARS[0]!.id,
      status: 'actif',
      email: 'sam@example.com',
      updatedAt: '2026-12-22T00:00:00.000Z',
    });
    expect(valid.success).toBe(true);

    const invalid = profileResponseSchema.safeParse({
      userId: '11111111-1111-4111-8111-111111111111',
      pseudo: 'Sam',
      avatarId: 'nope',
      status: 'actif',
      email: null,
      updatedAt: 'not-a-date',
    });
    expect(invalid.success).toBe(false);
  });

  it('sanitizes returnTo strictly to internal relative paths (anti open-redirect)', () => {
    expect(sanitizeReturnTo('/room/ABCD')).toBe('/room/ABCD');
    expect(sanitizeReturnTo('/?tab=games')).toBe('/?tab=games');
    expect(sanitizeReturnTo('/')).toBe('/');
    expect(sanitizeReturnTo(undefined)).toBe('/');
    expect(sanitizeReturnTo('')).toBe('/');
    expect(sanitizeReturnTo('   ')).toBe('/');
    expect(sanitizeReturnTo('https://evil.test/phish')).toBe('/');
    expect(sanitizeReturnTo('http://evil.test')).toBe('/');
    expect(sanitizeReturnTo('//evil.test/phish')).toBe('/');
    expect(sanitizeReturnTo('/\\evil.test')).toBe('/');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/');
    expect(sanitizeReturnTo('/room/ABCD\nSet-Cookie:x=1')).toBe('/');
    expect(sanitizeReturnTo('/api/profile')).toBe('/');
    expect(sanitizeReturnTo('/socket.io/test')).toBe('/');
  });
});
