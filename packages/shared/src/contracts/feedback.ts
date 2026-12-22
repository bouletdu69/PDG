import { z } from 'zod';
import {
  FEEDBACK_DETAILS_MAX,
  FEEDBACK_DETAILS_MIN,
  FEEDBACK_KINDS,
  FEEDBACK_TITLE_MAX,
  FEEDBACK_TITLE_MIN,
  normalizeFeedbackText,
} from './feedback-client.js';

export * from './feedback-client.js';

export const feedbackKindSchema = z.enum(FEEDBACK_KINDS, {
  error: 'Choisis une catégorie : Idée ou Bug.',
});

export const createFeedbackSchema = z
  .object({
    kind: feedbackKindSchema,
    title: z
      .string({ error: 'Titre invalide.' })
      .transform((value) => value.trim().replace(/\s+/g, ' '))
      .pipe(
        z
          .string()
          .min(
            FEEDBACK_TITLE_MIN,
            `Le titre doit contenir au moins ${FEEDBACK_TITLE_MIN} caractères.`,
          )
          .max(
            FEEDBACK_TITLE_MAX,
            `Le titre ne peut pas dépasser ${FEEDBACK_TITLE_MAX} caractères.`,
          ),
      ),
    details: z
      .string({ error: 'Détails invalides.' })
      .transform((value) => normalizeFeedbackText(value))
      .pipe(
        z
          .string()
          .min(
            FEEDBACK_DETAILS_MIN,
            `Ajoute au moins ${FEEDBACK_DETAILS_MIN} caractères de détails.`,
          )
          .max(
            FEEDBACK_DETAILS_MAX,
            `Les détails ne peuvent pas dépasser ${FEEDBACK_DETAILS_MAX} caractères.`,
          ),
      ),
  })
  .strict();

export const feedbackIdSchema = z.string().uuid({
  error: 'Identifiant invalide.',
});
