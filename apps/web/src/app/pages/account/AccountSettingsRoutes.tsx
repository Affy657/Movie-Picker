import { Navigate, Route, Routes, useLocation } from 'react-router';
import PageLayout from '@/shared/components/PageLayout';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import type { UserProfile } from '@/features/auth/types';
import {
  OAUTH_ERROR_QUERY_PARAM,
  OAUTH_LINKED_QUERY_PARAM,
} from '@/features/auth/oauthQueryParams';
import AccountLayout from '@/app/pages/account/AccountLayout';
import AccountIndexPage from '@/app/pages/account/AccountIndexPage';
import ProfileEditPage from '@/app/pages/account/ProfileEditPage';
import AccountAppearancePage from '@/app/pages/account/AccountAppearancePage';
import AccountNotificationsPage from '@/app/pages/account/AccountNotificationsPage';
import AccountSensitiveContentPage from '@/app/pages/account/AccountSensitiveContentPage';
import AccountSecurityPage from '@/app/pages/account/AccountSecurityPage';
import AccountLetterboxdPage from '@/app/pages/account/AccountLetterboxdPage';
import AccountDataPage from '@/app/pages/account/AccountDataPage';
import styles from './AccountPage.module.css';

function FormerIntegrationsRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const carriesOAuthOutcome =
    params.has(OAUTH_LINKED_QUERY_PARAM) || params.has(OAUTH_ERROR_QUERY_PARAM);
  const target = carriesOAuthOutcome ? ROUTES.accountSecurity : ROUTES.accountLetterboxd;
  return <Navigate to={`${target}${search}`} replace />;
}

export default function AccountSettingsRoutes({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const titleNamedByBackLink = isMobile && pathname.replace(/\/$/, '') !== ROUTES.account;

  return (
    <PageLayout className={styles.layoutWide}>
      <h1 className={titleNamedByBackLink ? 'visually-hidden' : styles.settingsTitle}>
        {t('auth.account.title')}
      </h1>
      <Routes>
        <Route index element={<AccountIndexPage user={user} />} />
        <Route element={<AccountLayout user={user} />}>
          <Route path="profil" element={<ProfileEditPage user={user} />} />
          <Route path="apparence" element={<AccountAppearancePage />} />
          <Route path="notifications" element={<AccountNotificationsPage />} />
          <Route path="contenu" element={<AccountSensitiveContentPage />} />
          <Route path="securite" element={<AccountSecurityPage user={user} />} />
          <Route path="letterboxd" element={<AccountLetterboxdPage />} />
          <Route path="donnees" element={<AccountDataPage user={user} />} />
        </Route>
        <Route
          path={ROUTES.accountFormerPreferences.slice(ROUTES.account.length + 1)}
          element={<Navigate to={ROUTES.accountAppearance} replace />}
        />
        <Route
          path={ROUTES.accountFormerIntegrations.slice(ROUTES.account.length + 1)}
          element={<FormerIntegrationsRedirect />}
        />
        <Route path="*" element={<Navigate to={ROUTES.accountProfile} replace />} />
      </Routes>
    </PageLayout>
  );
}
