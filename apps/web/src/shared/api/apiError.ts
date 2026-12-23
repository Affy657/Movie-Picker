import type { Locale } from '@/shared/i18n/locales';

export const API_ERROR_REASONS = {
  voteLimitReached: 'vote-limit-reached',
  concurrentUpdate: 'concurrent_update',
  invalidResetToken: 'invalid_reset_token',
  invalidEmailVerificationToken: 'invalid_email_verification_token',
  emailConfirmationJustSent: 'email_confirmation_just_sent',
  letterboxdWatchlistIncomplete: 'letterboxd_watchlist_incomplete',
  letterboxdWatchedIncomplete: 'letterboxd_watched_incomplete',
  letterboxdExportUnreadable: 'letterboxd_export_unreadable',
  favoritesLimitReached: 'favorites_limit_reached',
  letterboxdSyncUnavailable: 'letterboxd_sync_unavailable',
  letterboxdSyncFailed: 'letterboxd_sync_failed',
  ratingNotFound: 'rating_not_found',
  watchedNotFound: 'watched_not_found',
  watchlistNotFound: 'watchlist_not_found',
  listNameTaken: 'list_name_taken',
} as const satisfies Record<string, keyof Locale['apiErrors']>;

export type ApiErrorParams = Readonly<Record<string, string | number>>;

export class ApiError extends Error {
  readonly code?: number;

  readonly reason?: string;

  readonly params?: ApiErrorParams;

  readonly retryAfterMs?: number;

  constructor(
    message: string,
    options?: {
      code?: number;
      reason?: string;
      params?: ApiErrorParams;
      retryAfterMs?: number;
      cause?: unknown;
    }
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ApiError';
    this.code = options?.code;
    this.reason = options?.reason;
    this.params = options?.params;
    this.retryAfterMs = options?.retryAfterMs;
  }

  static is(e: unknown): e is ApiError {
    return e instanceof ApiError;
  }
}

export function isNotFoundError(error: unknown): boolean {
  return ApiError.is(error) && error.code === 404;
}

export function getErrorMessage(e: unknown, fallback = 'Une erreur est survenue.'): string {
  if (ApiError.is(e)) return e.message;
  if (e instanceof Error) return e.message;
  return fallback;
}
