import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FeedbackItem } from '@cdi/shared/feedback-client';
import type { ProfileData } from '@cdi/shared/profile-client';
import { FeedbackBoxView } from './FeedbackBoxView.js';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const SAMPLE_PROFILE: ProfileData = {
  userId: 'user-1',
  pseudo: 'Sam',
  avatarId: 'chat-nocturne',
  status: 'actif',
  email: null,
  updatedAt: '2026-12-22T12:00:00.000Z',
};

const SAMPLE_ITEMS: readonly FeedbackItem[] = [
  {
    id: '550e8400-e29b-41d4-a716-446655440001',
    kind: 'idea',
    title: 'Mode chrono',
    details: 'Ajouter un minuteur sur les jeux rapides.',
    status: 'planned',
    authorPseudo: 'Sam',
    authorAvatarId: 'chat-nocturne',
    isOwn: true,
    createdAt: '2026-12-22T12:00:00.000Z',
  },
  {
    id: '550e8400-e29b-41d4-a716-446655440002',
    kind: 'bug',
    title: 'Texte tronqué',
    details: 'Le pseudo est coupé sur 375px.',
    status: 'open',
    authorPseudo: 'Léa',
    authorAvatarId: 'renard-bar',
    isOwn: false,
    createdAt: '2026-12-22T12:05:00.000Z',
  },
];

describe('FeedbackBoxView', () => {
  const baseProps = {
    profile: null,
    authLoading: false,
    isOnline: true,
    dbUnavailable: false,
    googleEnabled: true,
    onStartGoogleAuth: vi.fn(),
    onBack: vi.fn(),
    skipInitialFetch: true,
  };

  it('invite les joueurs non connectés à passer par Google sans bloquer le retour', () => {
    const html = renderToStaticMarkup(createElement(FeedbackBoxView, baseProps));
    expect(html).toContain('Boîte à idées');
    expect(html).toContain('Se connecter avec Google');
    expect(html).toContain('Profil');
    expect(html).not.toContain('Envoyer');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('affiche le formulaire et les actions auteur uniquement sur les retours possédés', () => {
    const html = renderToStaticMarkup(
      createElement(FeedbackBoxView, {
        ...baseProps,
        profile: SAMPLE_PROFILE,
        initialItems: SAMPLE_ITEMS,
      }),
    );
    expect(html).toContain('Mode chrono');
    expect(html).toContain('Prévu');
    expect(html).toContain('Texte tronqué');
    expect(html).toContain('Nouveau');
    expect(html).toContain('Supprimer Mode chrono');
    expect(html).not.toContain('Supprimer Texte tronqué');
    expect(html).toContain('Tout (2)');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('désactive lenvoi hors-ligne et quand dbUnavailable est actif', () => {
    const offlineHtml = renderToStaticMarkup(
      createElement(FeedbackBoxView, {
        ...baseProps,
        profile: SAMPLE_PROFILE,
        isOnline: false,
        initialItems: [],
      }),
    );
    expect(offlineHtml).toContain('Connexion internet requise pour envoyer ou lire les retours.');
    expect(offlineHtml).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);

    const dbDownHtml = renderToStaticMarkup(
      createElement(FeedbackBoxView, {
        ...baseProps,
        profile: SAMPLE_PROFILE,
        dbUnavailable: true,
        initialItems: [],
      }),
    );
    expect(dbDownHtml).toContain('Boîte à idées momentanément indisponible.');
    expect(dbDownHtml).not.toContain('Aucun retour dans cette liste pour le moment.');

    const emptyHtml = renderToStaticMarkup(
      createElement(FeedbackBoxView, {
        ...baseProps,
        profile: SAMPLE_PROFILE,
        initialItems: [],
      }),
    );
    expect(emptyHtml).toContain('Aucun retour dans cette liste pour le moment.');
  });
});
