import { useCallback, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import AuthPageShell, { authPageShellStyles } from '@/features/auth/components/AuthPageShell';
import GuestKeptNotice from '@/features/auth/components/GuestKeptNotice';
import AuthScreenLayout from '@/features/auth/components/AuthScreenLayout';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  DEV_QUICK_LOGIN_EMAIL,
  DEV_QUICK_LOGIN_PASSWORD,
} from '@/features/auth/devQuickLoginCredentials';
import OAuthProviderButtons from '@/features/auth/components/OAuthProviderButtons';
import TwoFactorLoginStep from '@/features/auth/components/TwoFactorLoginStep';
import TwoFactorSignedInNotice from '@/features/auth/components/TwoFactorSignedInNotice';
import PasskeyPromptStep from '@/features/auth/components/PasskeyPromptStep';
import PasskeySignInButton from '@/features/auth/components/PasskeySignInButton';
import { usePasskeySignIn } from '@/features/auth/passkeys/usePasskeySignIn';
import { passkeyPromptDue } from '@/features/auth/passkeys/passkeyPrompt';
import type { UserProfile } from '@/features/auth/types';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { resolveOAuthErrorKey } from '@/features/auth/utils/oauthErrors';
import {
  OAUTH_ERROR_QUERY_PARAM,
  TWO_FACTOR_QUERY_PARAM,
  TWO_FACTOR_REQUIRED_VALUE,
} from '@/features/auth/oauthQueryParams';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { safeReturnTo } from '@/shared/utils/returnTo';
import { withReturnTo, ROUTES } from '@/app/routes';
import { useTranslation } from '@/shared/i18n';
import styles from './LoginPage.module.css';
import Button from '@/shared/components/Button';
import Field from '@/shared/components/Field';
import PasswordInput from '@/shared/components/PasswordInput';
import { looksLikeEmail } from '@/features/auth/utils/authFormValidation';

type LoginSubmitMode = 'form' | 'devQuick';

type LoginStep = 'password' | 'code' | 'passkey';

type LoginFieldErrors = { email?: string; password?: string };

export default function LoginPage({ backdrop }: Readonly<{ backdrop?: ReactNode }>) {
  const { t } = useTranslation();
  useNoindexPage(pageTitle(t('auth.login.title')), ROUTES.login, t('auth.login.seoDescription'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const [step, setStep] = useState<LoginStep>(() =>
    params.get(TWO_FACTOR_QUERY_PARAM) === TWO_FACTOR_REQUIRED_VALUE ? 'code' : 'password'
  );
  const [holdRedirect, setHoldRedirect] = useState(false);
  const [backupCodesLeft, setBackupCodesLeft] = useState<number | null>(null);

  const { login, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const oauthErrorKey = resolveOAuthErrorKey(params.get(OAUTH_ERROR_QUERY_PARAM));

  const goToDestination = useCallback(
    () => void navigate(returnTo, { replace: true }),
    [navigate, returnTo]
  );

  const finishSignIn = useCallback(() => {
    const profile = queryClient.getQueryData<UserProfile | null>(queryKeys.auth.me);
    if (passkeyPromptDue(profile)) setStep('passkey');
    else goToDestination();
  }, [goToDestination, queryClient]);

  const passkey = usePasskeySignIn(returnTo, step === 'password', goToDestination);

  const loginAction = useCallback(
    async (mode: LoginSubmitMode) => {
      setHoldRedirect(true);
      try {
        const result =
          mode === 'devQuick'
            ? await login(DEV_QUICK_LOGIN_EMAIL, DEV_QUICK_LOGIN_PASSWORD, returnTo)
            : await login(email.trim(), password, returnTo);
        if (result.twoFactorRequired) {
          setStep('code');
          return;
        }
        finishSignIn();
      } catch (error_) {
        setHoldRedirect(false);
        throw error_;
      }
    },
    [email, password, login, returnTo, finishSignIn]
  );

  const {
    run: submit,
    loading,
    error,
  } = useAsyncAction(loginAction, t('auth.login.fallbackError'));

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    passkey.clearError();
    const errors: LoginFieldErrors = {
      email: looksLikeEmail(email) ? undefined : t('auth.register.emailInvalid'),
      password: password ? undefined : t('auth.login.passwordRequired'),
    };
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    void submit('form');
  };

  const handleDevQuickLogin = () => {
    setEmail(DEV_QUICK_LOGIN_EMAIL);
    setPassword(DEV_QUICK_LOGIN_PASSWORD);
    void submit('devQuick');
  };

  const backToPassword = () => {
    setStep('password');
    setHoldRedirect(false);
    setPassword('');
    if (params.has(TWO_FACTOR_QUERY_PARAM)) {
      const next = new URLSearchParams(params);
      next.delete(TWO_FACTOR_QUERY_PARAM);
      setParams(next, { replace: true });
    }
  };

  const handleCodeAccepted = (codesLeft: number | null) => {
    if (codesLeft === null) finishSignIn();
    else setBackupCodesLeft(codesLeft);
  };

  const formError = error || passkey.error || (oauthErrorKey ? t(oauthErrorKey) : null);

  if (user && !holdRedirect) return <Navigate to={returnTo} replace />;

  const overPosters = Boolean(backdrop);

  if (step === 'passkey') {
    return (
      <AuthScreenLayout backdrop={backdrop}>
        <AuthPageShell
          title={t('auth.passkeys.promptTitle')}
          returnTo={returnTo}
          overPosters={overPosters}
        >
          <PasskeyPromptStep onDone={goToDestination} />
        </AuthPageShell>
      </AuthScreenLayout>
    );
  }

  if (step === 'code') {
    return (
      <AuthScreenLayout backdrop={backdrop}>
        <AuthPageShell
          title={t('auth.twoFactor.loginTitle')}
          returnTo={returnTo}
          overPosters={overPosters}
        >
          {backupCodesLeft === null ? (
            <TwoFactorLoginStep
              returnTo={returnTo}
              onVerifying={() => setHoldRedirect(true)}
              onSignedIn={handleCodeAccepted}
              onBack={backToPassword}
            />
          ) : (
            <TwoFactorSignedInNotice codesLeft={backupCodesLeft} onContinue={finishSignIn} />
          )}
        </AuthPageShell>
      </AuthScreenLayout>
    );
  }

  return (
    <AuthScreenLayout backdrop={backdrop}>
      <AuthPageShell title={t('auth.login.title')} returnTo={returnTo} overPosters={overPosters}>
        <GuestKeptNotice />
        <form
          onSubmit={handleSubmit}
          className="form"
          noValidate
          aria-describedby={formError ? 'login-form-error' : undefined}
        >
          {formError && (
            <p id="login-form-error" className="error" role="alert">
              {formError}
            </p>
          )}
          <Field label={t('auth.login.emailLabel')} htmlFor="login-email" error={fieldErrors.email}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="email"
                className="input"
                autoComplete={passkey.supported ? 'username webauthn' : 'email'}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((current) => ({ ...current, email: undefined }));
                }}
                required
                aria-describedby={describedBy}
                aria-invalid={invalid || error ? true : undefined}
              />
            )}
          </Field>
          <Field
            label={t('auth.login.passwordLabel')}
            htmlFor="login-password"
            error={fieldErrors.password}
          >
            {({ id, describedBy, invalid }) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((current) => ({ ...current, password: undefined }));
                }}
                required
                aria-describedby={describedBy}
                aria-invalid={invalid || error ? true : undefined}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" fullWidth loading={loading}>
            {loading ? t('auth.login.submitting') : t('auth.login.submit')}
          </Button>
          {import.meta.env.DEV ? (
            <div className={styles.devQuickLogin}>
              <Button
                type="button"
                disabled={loading}
                onClick={handleDevQuickLogin}
                aria-label={t('auth.login.devQuickAriaLabel')}
              >
                {t('auth.login.devQuickButton')}
              </Button>
              <p className={`muted ${styles.devQuickLoginHint}`}>{t('auth.login.devQuickHint')}</p>
            </div>
          ) : null}
        </form>
        <OAuthProviderButtons
          returnTo={returnTo}
          leading={
            passkey.supported ? (
              <PasskeySignInButton busy={passkey.busy} onClick={() => void passkey.signIn()} />
            ) : null
          }
        />
        <p className={authPageShellStyles.note}>
          <Link to={withReturnTo(ROUTES.forgotPassword, returnTo)}>
            {t('auth.login.forgotPasswordLink')}
          </Link>
        </p>
        <p className={authPageShellStyles.note}>
          {t('auth.login.registerPrompt')}{' '}
          <Link to={withReturnTo(ROUTES.register, returnTo)}>{t('auth.login.registerLink')}</Link>
        </p>
      </AuthPageShell>
    </AuthScreenLayout>
  );
}
