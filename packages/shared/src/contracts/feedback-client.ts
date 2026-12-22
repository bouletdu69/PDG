export const FEEDBACK_TITLE_MIN = 3;
export const FEEDBACK_TITLE_MAX = 80;
export const FEEDBACK_DETAILS_MIN = 5;
export const FEEDBACK_DETAILS_MAX = 600;
export const FEEDBACK_LIST_LIMIT = 50;

export const FEEDBACK_KINDS = ['idea', 'bug'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_STATUSES = ['open', 'planned', 'done'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export interface FeedbackItem {
  readonly id: string;
  readonly kind: FeedbackKind;
  readonly title: string;
  readonly details: string;
  readonly status: FeedbackStatus;
  readonly authorPseudo: string;
  readonly authorAvatarId: string;
  readonly isOwn: boolean;
  readonly createdAt: string;
}

export interface CreateFeedbackInput {
  readonly kind: FeedbackKind;
  readonly title: string;
  readonly details: string;
}

export function normalizeFeedbackText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim();
}

export function validateFeedbackInputClient(
  input: { kind: string; title: string; details: string },
): { ok: true; data: CreateFeedbackInput } | { ok: false; message: string } {
  if (input.kind !== 'idea' && input.kind !== 'bug') {
    return { ok: false, message: 'Choisis une catégorie : Idée ou Bug.' };
  }

  const title = input.title.trim().replace(/\s+/g, ' ');
  if (title.length < FEEDBACK_TITLE_MIN) {
    return {
      ok: false,
      message: `Le titre doit contenir au moins ${FEEDBACK_TITLE_MIN} caractères.`,
    };
  }
  if (title.length > FEEDBACK_TITLE_MAX) {
    return {
      ok: false,
      message: `Le titre ne peut pas dépasser ${FEEDBACK_TITLE_MAX} caractères.`,
    };
  }

  const details = normalizeFeedbackText(input.details);
  if (details.length < FEEDBACK_DETAILS_MIN) {
    return {
      ok: false,
      message: `Ajoute au moins ${FEEDBACK_DETAILS_MIN} caractères de détails.`,
    };
  }
  if (details.length > FEEDBACK_DETAILS_MAX) {
    return {
      ok: false,
      message: `Les détails ne peuvent pas dépasser ${FEEDBACK_DETAILS_MAX} caractères.`,
    };
  }

  return {
    ok: true,
    data: {
      kind: input.kind,
      title,
      details,
    },
  };
}
