import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_DETAILS_MAX,
  FEEDBACK_TITLE_MAX,
  createFeedbackSchema,
  feedbackIdSchema,
  validateFeedbackInputClient,
} from './feedback.js';

describe('feedback contracts', () => {
  it('valide une idée ou un bug et normalise les espaces/retours ligne', () => {
    const parsed = createFeedbackSchema.safeParse({
      kind: 'idea',
      title: '   Nouveau   mode rapide   ',
      details: '  Ligne 1\r\nLigne 2  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        kind: 'idea',
        title: 'Nouveau mode rapide',
        details: 'Ligne 1\nLigne 2',
      });
    }

    const clientCheck = validateFeedbackInputClient({
      kind: 'bug',
      title: 'Bouton coupé',
      details: 'Le bouton bas déborde sur petit écran.',
    });
    expect(clientCheck.ok).toBe(true);
  });

  it('rejette les bornes invalides, catégories inconnues et champs supplémentaires', () => {
    expect(
      createFeedbackSchema.safeParse({
        kind: 'other',
        title: 'Test',
        details: 'Détails valides',
      }).success,
    ).toBe(false);

    expect(
      createFeedbackSchema.safeParse({
        kind: 'idea',
        title: 'Ab',
        details: 'Détails valides',
      }).success,
    ).toBe(false);

    expect(
      createFeedbackSchema.safeParse({
        kind: 'idea',
        title: 'a'.repeat(FEEDBACK_TITLE_MAX + 1),
        details: 'Détails valides',
      }).success,
    ).toBe(false);

    expect(
      createFeedbackSchema.safeParse({
        kind: 'bug',
        title: 'Titre ok',
        details: '1234',
      }).success,
    ).toBe(false);

    expect(
      createFeedbackSchema.safeParse({
        kind: 'bug',
        title: 'Titre ok',
        details: 'x'.repeat(FEEDBACK_DETAILS_MAX + 1),
      }).success,
    ).toBe(false);

    expect(
      createFeedbackSchema.safeParse({
        kind: 'idea',
        title: 'Titre ok',
        details: 'Détails valides',
        extra: 'nope',
      }).success,
    ).toBe(false);

    expect(validateFeedbackInputClient({ kind: 'idea', title: 'ok', details: '12345' }).ok).toBe(
      false,
    );
  });

  it('valide les UUID pour suppression', () => {
    expect(feedbackIdSchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(true);
    expect(feedbackIdSchema.safeParse('not-a-uuid').success).toBe(false);
  });
});
