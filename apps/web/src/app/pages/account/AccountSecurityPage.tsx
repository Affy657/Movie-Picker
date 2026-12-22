import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { KeyRound, Mail, TriangleAlert } from 'lucide-react';
import { API_ERROR_REASONS, ApiError } from '@/shared/api/apiError';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { useTranslation } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { ROUTES } from '@/app/routes';
import ActiveSessionsCard from './ActiveSessionsCard';
import AssistantConnectionsCard from './AssistantConnectionsCard';
import PasskeysCard from './PasskeysCard';
import OAuthConnectionsCard from './OAuthConnectionsCard';
import { patchChangePassword, postEmailVerificationResend } from '@/features/auth/api/authApi';
import type { UserProfile } from '@/features/auth/types';
import { isRegisterPasswordCompliant } from '@/shared/utils/authPasswordRules';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import styles from './AccountSecurityPage.module.css';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import { ICON_SIZE } from '@/shared/components/iconSize';
import Field from '@/shared/components/Field';
import TwoFactorRow from './twoFactor/TwoFactorRow';

const PROVIDER_LABELS: Record<string, string> = { google: 'Google', github: 'GitHub' };
const POST_PASSWORD_CHANGE_REDIRECT_MS = 4000;

function passwordSubmitLabel(
  changing: boolean,
  hasPassword: boolean,
  t: (key: TranslationKey) => string
): string {
  if (changing) {
    return t(
      hasPassword ? 'auth.account.changePasswordSubmitting' : 'auth.account.setPasswordSubmitting'
    );
  }
  return t(hasPassword ? 'auth.account.changePasswordSubmit' : 'auth.account.setPasswordSubmit');
}

function passwordRowHint(
  user: UserProfile,
  t: (key: TranslationKey, params?: Record<string, string>) => string
) {
  if (user.hasPassword) return t('auth.account.passwordSetHint');
  const firstProvider = user.linkedProviders[0];
  if (!firstProvider) return t('auth.account.passwordPasskeyHint');
  return t('auth.account.passwordNotSetHint', {
    provider: PROVIDER_LABELS[firstProvider] ?? firstProvider,
  });
}

function PasswordRow({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { endSession } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const redirectTimerRef = useRef<number | undefined>(undefined);
  const endSessionRef = useRef(endSession);

  useEffect(() => {
    endSessionRef.current = endSession;
  }, [endSession]);

  useEffect(
    () => () => {
      if (redirectTimerRef.current === undefined) return;
      globalThis.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = undefined;
      void endSessionRef.current();
    },
    []
  );

  const changeAction = useCallback(async () => {
    await patchChangePassword(user.hasPassword ? currentPassword : '', newPassword);
    setSucceeded(true);
    globalThis.clearTimeout(redirectTimerRef.current);
    redirectTimerRef.current = globalThis.setTimeout(() => {
      redirectTimerRef.current = undefined;
      void endSession();
      void navigate(ROUTES.login, { replace: true });
    }, POST_PASSWORD_CHANGE_REDIRECT_MS);
  }, [user.hasPassword, currentPassword, newPassword, endSession, navigate]);

  const {
    run: runChange,
    loading: changing,
    error: apiError,
    clearError,
  } = useAsyncAction(
    changeAction,
    t(
      user.hasPassword
        ? 'auth.account.changePasswordFallbackError'
        : 'auth.account.setPasswordFallbackError'
    )
  );

  const cancel = () => {
    setExpanded(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setValidationError(null);
    clearError();
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    clearError();

    if (newPassword !== confirmPassword) {
      setValidationError(t('auth.account.changePasswordMustMatch'));
      return;
    }
    if (!isRegisterPasswordCompliant(newPassword)) {
      setValidationError(t('auth.account.changePasswordRulesError'));
      return;
    }
    void runChange();
  };

  const errorMsg = validationError ?? apiError;
  if (succeeded) {
    return (
      <div className={sharedStyles.row}>
        <KeyRound size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>{t('auth.account.passwordRowLabel')}</p>
          <p className={sharedStyles.rowSub} role="status" aria-live="polite">
            {t(
              user.hasPassword
                ? 'auth.account.changePasswordSuccess'
                : 'auth.account.setPasswordSuccess'
            )}
          </p>
        </div>
      </div>
    );
  }

  if (!expanded) {
    return (
      <div className={sharedStyles.row}>
        <KeyRound size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>{t('auth.account.passwordRowLabel')}</p>
          <p className={sharedStyles.rowSub}>{passwordRowHint(user, t)}</p>
        </div>
        <Button type="button" onClick={() => setExpanded(true)}>
          {t(
            user.hasPassword
              ? 'auth.account.changePasswordRowButton'
              : 'auth.account.setPasswordRowButton'
          )}
        </Button>
      </div>
    );
  }

  return (
    <div className={sharedStyles.field}>
      <form onSubmit={handleSubmit} className="form" autoComplete="off">
        {errorMsg && (
          <p id="change-pw-error" className="error" role="alert">
            {errorMsg}
          </p>
        )}

        {user.hasPassword && (
          <Field label={t('auth.account.changePasswordCurrentLabel')} htmlFor="change-pw-current">
            {({ id }) => (
              <input
                id={id}
                type="password"
                className="input"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setValidationError(null);
                  clearError();
                }}
                required
                aria-describedby={errorMsg ? 'change-pw-error' : undefined}
              />
            )}
          </Field>
        )}

        <Field
          label={t('auth.account.changePasswordNewLabel')}
          htmlFor="change-pw-new"
          hint={t('auth.account.changePasswordNewHint')}
        >
          {({ id, describedBy }) => (
            <input
              id={id}
              type="password"
              className="input"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setValidationError(null);
              }}
              required
              aria-describedby={describedBy}
            />
          )}
        </Field>

        <Field
          label={t('auth.account.changePasswordConfirmLabel')}
          htmlFor="change-pw-confirm"
          hint={t('auth.account.passwordChangeLogoutWarning')}
        >
          {({ id, describedBy }) => (
            <input
              id={id}
              type="password"
              className="input"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setValidationError(null);
              }}
              required
              aria-describedby={describedBy}
            />
          )}
        </Field>

        <div className="nav-actions">
          <Button type="submit" variant="primary" disabled={changing}>
            {passwordSubmitLabel(changing, user.hasPassword, t)}
          </Button>
          <Button type="button" onClick={cancel} disabled={changing}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </div>
  );
}

function isEmailJustSent(error: unknown): error is ApiError {
  return ApiError.is(error) && error.reason === API_ERROR_REASONS.emailConfirmationJustSent;
}

function useConfirmationResend(email: string) {
  const { t, locale } = useTranslation();
  const [status, setStatus] = useState<string | null>(null);
  const resendAction = useCallback(async () => {
    setStatus(null);
    try {
      await postEmailVerificationResend(locale);
      setStatus(t('auth.account.emailConfirmationSent', { email }));
    } catch (error) {
      if (!isEmailJustSent(error)) throw error;
      setStatus(error.message);
    }
  }, [email, locale, t]);
  const { run, loading, error } = useAsyncAction(
    resendAction,
    t('auth.account.emailConfirmationResendError')
  );
  return { status, resend: run, resending: loading, resendError: error };
}

function EmailRow({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const email = user.email ?? user.emailMasked;
  const unconfirmed = user.emailVerifiedAt === null;
  const { status, resend, resending, resendError } = useConfirmationResend(email);

  return (
    <>
      <div className={sharedStyles.row}>
        <Mail size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
        <div className={sharedStyles.rowMain}>
          <p className={sharedStyles.rowLabel}>{t('auth.account.emailLabel')}</p>
          <p className={sharedStyles.rowSub}>{email}</p>
          {unconfirmed ? (
            <p className={styles.unconfirmed}>
              <TriangleAlert size={ICON_SIZE.sm} aria-hidden className={styles.unconfirmedIcon} />
              <span>{t('auth.account.emailUnconfirmed')}</span>
            </p>
          ) : null}
        </div>
        {unconfirmed ? (
          <Button type="button" size="sm" loading={resending} onClick={() => void resend()}>
            {resending
              ? t('auth.account.emailConfirmationResending')
              : t('auth.account.emailConfirmationResend')}
          </Button>
        ) : null}
      </div>
      {unconfirmed ? <output className={styles.resendStatus}>{status}</output> : null}
      {resendError && (
        <p className="error" role="alert">
          {resendError}
        </p>
      )}
    </>
  );
}

export default function AccountSecurityPage({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();

  return (
    <>
      <div className={sharedStyles.panelHead}>
        <h2 id="account-security-heading" className={sharedStyles.panelHeading}>
          {t('auth.account.securityTitle')}
        </h2>
      </div>

      <Card padding="none" elevation="sm" className={sharedStyles.card}>
        <EmailRow user={user} />

        <PasswordRow user={user} />
        <TwoFactorRow user={user} />
      </Card>

      <PasskeysCard user={user} />

      <OAuthConnectionsCard user={user} />

      <ActiveSessionsCard />

      <AssistantConnectionsCard />
    </>
  );
}
