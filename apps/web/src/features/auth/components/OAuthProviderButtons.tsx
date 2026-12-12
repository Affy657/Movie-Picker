import type { ReactNode } from 'react';
import { oauthStartUrl } from '@/features/auth/api/authApi';
import { useOAuthProviders } from '@/features/auth/hooks/useOAuthProviders';
import { useTranslation } from '@/shared/i18n';
import styles from './OAuthProviderButtons.module.css';
import { buttonClass, withNudgedText } from '@/shared/components/Button';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84c-.21 1.13-.85 2.09-1.81 2.73v2.26h2.92c1.7-1.57 2.69-3.88 2.69-6.63z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33C2.44 15.98 5.48 18 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.71c-.18-.54-.28-1.11-.28-1.71s.1-1.17.28-1.71V4.96H.96C.35 6.17 0 7.55 0 9s.35 2.83.96 4.04l3.01-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

const PROVIDER_ICONS: Record<string, () => React.ReactElement> = {
  google: GoogleIcon,
  github: GitHubIcon,
};

const PROVIDER_LABELS: Record<string, string> = {
  google: 'Google',
  github: 'GitHub',
};

type OAuthProviderButtonsProps = {
  returnTo: string;
  placement?: 'before' | 'after';
  leading?: ReactNode;
};

export default function OAuthProviderButtons({
  returnTo,
  placement = 'after',
  leading,
}: Readonly<OAuthProviderButtonsProps>) {
  const { t } = useTranslation();
  const providers = useOAuthProviders();

  if (providers.length === 0 && !leading) return null;

  const divider = (
    <div className={styles.divider}>
      <span>{t('auth.oauth.divider')}</span>
    </div>
  );

  return (
    <div className={placement === 'before' ? styles.wrapperBefore : styles.wrapper}>
      {placement === 'after' ? divider : null}
      <div className={styles.buttons}>
        {leading}
        {providers.map((provider) => {
          const Icon = PROVIDER_ICONS[provider];
          return (
            <a
              key={provider}
              href={oauthStartUrl(provider, returnTo)}
              className={buttonClass({ className: styles.providerButton })}
            >
              {Icon ? <Icon /> : null}
              {withNudgedText(
                t('auth.oauth.continueWith', { provider: PROVIDER_LABELS[provider] ?? provider })
              )}
            </a>
          );
        })}
      </div>
      {placement === 'before' ? divider : null}
    </div>
  );
}
