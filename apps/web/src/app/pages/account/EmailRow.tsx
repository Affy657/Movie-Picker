import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Mail, TriangleAlert } from 'lucide-react';
import {
  deleteEmailChange,
  postEmailChange,
  postEmailChangeResend,
  postEmailVerificationResend,
} from '@/features/auth/api/authApi';
import type { UserProfile } from '@/features/auth/types';
import { API_ERROR_REASONS, ApiError } from '@/shared/api/apiError';
import Button from '@/shared/components/Button';
import Field from '@/shared/components/Field';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useTranslation } from '@/shared/i18n';
import styles from './EmailRow.module.css';

const ERROR_ID = 'change-email-error';

function isEmailJustSent(error: unknown): error is ApiError {
  return ApiError.is(error) && error.reason === API_ERROR_REASONS.emailConfirmationJustSent;
}

function useRefreshProfile() {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.auth.me }),
    [queryClient]
  );
}

function useResend(
  address: string,
  send: (locale: string) => Promise<void>,
  setStatus: (status: string | null) => void
) {
  const { t, locale } = useTranslation();
  const resendAction = useCallback(async () => {
    setStatus(null);
    try {
      await send(locale);
      setStatus(t('auth.account.emailConfirmationSent', { email: address }));
    } catch (error) {
      if (!isEmailJustSent(error)) throw error;
      setStatus(error.message);
    }
  }, [address, locale, send, setStatus, t]);
  return useAsyncAction(resendAction, t('auth.account.emailConfirmationResendError'));
}

function EmailChangeForm({
  hasPassword,
  onSent,
  onCancel,
}: Readonly<{ hasPassword: boolean; onSent: (newEmail: string) => void; onCancel: () => void }>) {
  const { t, locale } = useTranslation();
  const refreshProfile = useRefreshProfile();
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const sendAction = useCallback(async () => {
    const address = newEmail.trim();
    await postEmailChange({
      newEmail: address,
      currentPassword: hasPassword ? currentPassword : null,
      locale,
    });
    await refreshProfile();
    onSent(address);
  }, [newEmail, currentPassword, hasPassword, locale, refreshProfile, onSent]);
  const { run, loading, error, clearError } = useAsyncAction(
    sendAction,
    t('auth.account.emailConfirmationResendError')
  );

  return (
    <div className={sharedStyles.field}>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        {error && (
          <p id={ERROR_ID} className="error" role="alert">
            {error}
          </p>
        )}
        <Field
          label={t('auth.account.emailChangeNewLabel')}
          htmlFor="change-email-new"
          hint={t('auth.account.emailChangeNewHint')}
        >
          {({ id, describedBy }) => (
            <input
              id={id}
              type="email"
              className="input"
              autoComplete="email"
              maxLength={254}
              value={newEmail}
              onChange={(event) => {
                setNewEmail(event.target.value);
                clearError();
              }}
              required
              aria-describedby={describedBy}
            />
          )}
        </Field>
        {hasPassword && (
          <Field
            label={t('auth.account.changePasswordCurrentLabel')}
            htmlFor="change-email-password"
          >
            {({ id }) => (
              <input
                id={id}
                type="password"
                className="input"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  clearError();
                }}
                required
                aria-describedby={error ? ERROR_ID : undefined}
              />
            )}
          </Field>
        )}
        <div className="nav-actions">
          <Button type="submit" variant="primary" disabled={loading}>
            {loading
              ? t('auth.account.emailConfirmationResending')
              : t('auth.account.emailChangeSubmit')}
          </Button>
          <Button type="button" onClick={onCancel} disabled={loading}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}

function notice(
  pendingEmail: string | null,
  unconfirmed: boolean,
  t: ReturnType<typeof useTranslation>['t']
): string | null {
  if (pendingEmail) return t('auth.account.emailChangePending', { email: pendingEmail });
  return unconfirmed ? t('auth.account.emailUnconfirmed') : null;
}

export default function EmailRow({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const refreshProfile = useRefreshProfile();
  const [changing, setChanging] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const email = user.email ?? user.emailMasked;
  const pendingEmail = user.pendingEmail ?? null;
  const unconfirmed = user.emailVerifiedAt === null;
  const {
    run: resend,
    loading: resending,
    error: resendError,
    clearError: clearResendError,
  } = useResend(
    pendingEmail ?? email,
    pendingEmail ? postEmailChangeResend : postEmailVerificationResend,
    setStatus
  );
  const cancelAction = useCallback(async () => {
    setStatus(null);
    await deleteEmailChange();
    await refreshProfile();
  }, [refreshProfile]);
  const {
    run: cancel,
    loading: cancelling,
    error: cancelError,
  } = useAsyncAction(cancelAction, t('auth.account.emailChangeCancelError'));
  const message = notice(pendingEmail, unconfirmed, t);
  const error = resendError ?? cancelError;

  if (changing) {
    return (
      <EmailChangeForm
        hasPassword={user.hasPassword}
        onCancel={() => setChanging(false)}
        onSent={(newEmail) => {
          setStatus(t('auth.account.emailConfirmationSent', { email: newEmail }));
          setChanging(false);
        }}
      />
    );
  }

  return (
    <>
      <div className={sharedStyles.row}>
        <Mail size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>{t('auth.account.emailLabel')}</p>
          <p className={sharedStyles.rowSub}>{email}</p>
          {message ? (
            <p className={styles.notice}>
              <TriangleAlert size={ICON_SIZE.sm} aria-hidden className={styles.noticeIcon} />
              <span>{message}</span>
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          {message ? (
            <Button type="button" size="sm" loading={resending} onClick={() => void resend()}>
              {resending
                ? t('auth.account.emailConfirmationResending')
                : t('auth.account.emailConfirmationResend')}
            </Button>
          ) : null}
          {pendingEmail ? (
            <Button type="button" size="sm" loading={cancelling} onClick={() => void cancel()}>
              {t('common.cancel')}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              aria-label={t('auth.account.emailChangeButtonLabel')}
              onClick={() => {
                setStatus(null);
                clearResendError();
                setChanging(true);
              }}
            >
              {t('auth.account.changePasswordRowButton')}
            </Button>
          )}
        </div>
      </div>
      <output className={styles.status}>{status}</output>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
