import type { Translate } from '@/shared/i18n';

export const AGE_LIMITS = [16, 12, 10, 0] as const;

export type AgeLimit = (typeof AGE_LIMITS)[number];

export function isAgeLimit(value: unknown): value is AgeLimit {
  return AGE_LIMITS.includes(value as AgeLimit);
}

export function readAgeLimit(raw: unknown): AgeLimit | null {
  return isAgeLimit(raw) ? raw : null;
}

export function ageLimitLabel(limit: number, t: Translate): string {
  return limit === 0
    ? t('events.ageLimit.allAudiences')
    : t('events.ageLimit.upTo', { age: limit });
}

export function ageRatingLabel(rating: number, t: Translate): string {
  return rating === 0
    ? t('events.ageLimit.allAudiences')
    : t('events.ageLimit.rated', { age: rating });
}
