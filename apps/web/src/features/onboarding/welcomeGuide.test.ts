import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OAUTH_ERROR_MESSAGE, type ProfileData } from '@cdi/shared/profile-client';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { WelcomeGuideDrawer } from './WelcomeGuideDrawer.js';
import {
  WELCOME_GUIDE_STORAGE_KEY,
  hasOAuthErrorInUrl,
  hasSeenWelcomeGuide,
  markWelcomeGuideSeen,
  shouldAutoOpenWelcomeGuide,
} from './welcomeGuideState.js';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createFailingStorage(): KeyValueStorage {
  return {
    getItem() {
      throw new Error('storage blocked');
    },
    setItem() {
      throw new Error('storage blocked');
    },
    removeItem() {
      throw new Error('storage blocked');
    },
  };
}

const SAMPLE_PROFILE: ProfileData = {
  userId: 'user-1',
  pseudo: 'Chloé',
  avatarId: 'chat-nocturne',
  status: 'actif',
  email: null,
  updatedAt: '2026-12-22T10:00:00.000Z',
};

describe('welcomeGuideState', () => {
  it('mémorise la lecture du guide y compris si localStorage et sessionStorage sont bloqués', () => {
    const storage = createSafeStorage({
      local: createFailingStorage(),
      session: createFailingStorage(),
    });
    expect(hasSeenWelcomeGuide(storage)).toBe(false);
    markWelcomeGuideSeen(storage);
    expect(storage.getItem(WELCOME_GUIDE_STORAGE_KEY)).toBe('1');
    expect(hasSeenWelcomeGuide(storage)).toBe(true);
    expect(storage.getActiveTier()).toBe('memory');
  });

  it("ouvre automatiquement le guide uniquement sur la 1re visite au QG", () => {
    const base = {
      hasSeen: false,
      isRoomRoute: false,
      isLe99SurfaceOpen: false,
      isGameActive: false,
      hasActiveLocalGame: false,
      hasOAuthError: false,
    };

    expect(shouldAutoOpenWelcomeGuide(base)).toBe(true);
    expect(shouldAutoOpenWelcomeGuide({ ...base, hasSeen: true })).toBe(false);
    expect(shouldAutoOpenWelcomeGuide({ ...base, isRoomRoute: true })).toBe(false);
    expect(shouldAutoOpenWelcomeGuide({ ...base, isLe99SurfaceOpen: true })).toBe(false);
    expect(shouldAutoOpenWelcomeGuide({ ...base, isGameActive: true })).toBe(false);
    expect(shouldAutoOpenWelcomeGuide({ ...base, hasActiveLocalGame: true })).toBe(false);
    expect(shouldAutoOpenWelcomeGuide({ ...base, hasOAuthError: true })).toBe(false);
  });

  it('détecte les erreurs OAuth dans la query string même si auth_error est vide', () => {
    expect(hasOAuthErrorInUrl('')).toBe(false);
    expect(hasOAuthErrorInUrl('?tab=bar')).toBe(false);
    expect(hasOAuthErrorInUrl('?auth_error=oauth_failed')).toBe(true);
    expect(hasOAuthErrorInUrl('?error=access_denied')).toBe(true);
    expect(hasOAuthErrorInUrl('?auth_error=&error=access_denied')).toBe(true);
  });
});

describe('WelcomeGuideDrawer', () => {
  const baseProps = {
    totalCount: 30,
    playableCount: 8,
    profile: null,
    authLoading: false,
    isOnline: true,
    dbUnavailable: false,
    googleEnabled: true,
    oauthError: null,
    onStartGoogleAuth: vi.fn(),
    onContinueAsGuest: vi.fn(),
    onFinish: vi.fn(),
    onSkip: vi.fn(),
  };

  it('affiche étape 1 avec compteurs dynamiques et variantes Souka/India/Nico', () => {
    const html = renderToStaticMarkup(createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 0 }));
    expect(html).toContain('Bienvenue dans La Taverne');
    expect(html).toContain('30 règles maison prêtes');
    expect(html).toContain('Souka');
    expect(html).toContain('India');
    expect(html).toContain('Nico');
    expect(html).toContain('Passer');
    expect(html).toContain('Suivant');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('affiche étape 2 avec les modes 1 téléphone (incluant Chifoudoigt v2) et Le 99 Multi QR', () => {
    const html = renderToStaticMarkup(createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 1 }));
    expect(html).toContain('8 jeux interactifs');
    expect(html).toContain('Sur 1 téléphone (hors-ligne)');
    expect(html).toContain('Chifoudoigt v2');
    expect(html).toContain('Le 99 en Multi QR');
    expect(html).toContain('120 s');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('affiche étape 3 invité avec Google OAuth et Continuer en Invité', () => {
    const html = renderToStaticMarkup(createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 2 }));
    expect(html).toContain('Connecte-toi pour garder ton perso et tes favoris');
    expect(html).toContain('Se connecter avec Google');
    expect(html).toContain('Continuer en Invité');
    expect(html).not.toMatch(/disabled=""/);
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('désactive Google proprement hors-ligne sans désactiver Continuer en Invité', () => {
    const html = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 2, isOnline: false }),
    );
    expect(html).toContain('Connexion internet requise pour Google.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Se connecter avec Google/);
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Continuer en Invité<\/button>/);
  });

  it('gère dbUnavailable, googleEnabled=false, authLoading et oauthError', () => {
    const dbHtml = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 2, dbUnavailable: true }),
    );
    expect(dbHtml).toContain('Comptes momentanément indisponibles');
    expect(dbHtml).toMatch(/<button[^>]*disabled=""[^>]*>.*Se connecter avec Google/);
    expect(dbHtml).toMatch(/<button(?![^>]*disabled)[^>]*>Continuer en Invité<\/button>/);

    const disabledHtml = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 2, googleEnabled: false }),
    );
    expect(disabledHtml).toContain('Connexion Google indisponible pour le moment.');

    const loadingHtml = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, { ...baseProps, initialStep: 2, authLoading: true }),
    );
    expect(loadingHtml).toMatch(/<button[^>]*disabled=""[^>]*>.*Se connecter avec Google/);

    const errHtml = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, {
        ...baseProps,
        initialStep: 2,
        oauthError: 'oauth_failed',
      }),
    );
    expect(errHtml).toContain(OAUTH_ERROR_MESSAGE);
    expect(errHtml).toContain('Réessayer maintenant');
  });

  it('affiche une confirmation directe quand le joueur est déjà connecté', () => {
    const html = renderToStaticMarkup(
      createElement(WelcomeGuideDrawer, {
        ...baseProps,
        initialStep: 2,
        profile: SAMPLE_PROFILE,
      }),
    );
    expect(html).toContain('Chloé');
    expect(html).toContain('Entrer dans La Taverne');
    expect(html).not.toContain('Se connecter avec Google');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });
});
