import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { KeyRound } from 'lucide-react';
import NotFoundPage from '@/app/pages/NotFoundPage';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { usePasskeySignIn } from '@/features/auth/passkeys/usePasskeySignIn';
import { ApiError, isNotFoundError } from '@/shared/api/apiError';
import Button from '@/shared/components/Button';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import PageLayout from '@/shared/components/PageLayout';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useTranslation, type Translate } from '@/shared/i18n';
import AdminAccountsSection from './AdminAccountsSection';
import AdminJournalSection from './AdminJournalSection';
import AdminReportsSection from './AdminReportsSection';
import AdminUsageSection from './AdminUsageSection';
import { fetchAdminSession, type AdminSession } from './adminApi';
import { formatAdminTime } from './adminDates';
import styles from './AdminPage.module.css';

const PASSKEY_REQUIRED = 'admin_passkey_required';

const NAMED_SESSION_METHODS = ['email', 'google', 'github'] as const;

type NamedSessionMethod = (typeof NAMED_SESSION_METHODS)[number];

function isPasskeyRequired(error: unknown): error is ApiError {
  return ApiError.is(error) && error.reason === PASSKEY_REQUIRED;
}

function sessionMethodOf(error: ApiError): NamedSessionMethod | null {
  const method = error.params?.method;
  return NAMED_SESSION_METHODS.find((named) => named === method) ?? null;
}

function openedSentence(error: ApiError, t: Translate): string {
  const method = sessionMethodOf(error);
  return method ? t(`admin.gate.openedBy.${method}`) : t('admin.gate.openedOtherwise');
}

function SessionLine({ session }: Readonly<{ session: AdminSession }>) {
  const { t, locale } = useTranslation();
  return (
    <p className={styles.sessionLine}>
      <KeyRound size={ICON_SIZE.md} aria-hidden className={styles.sessionIcon} />
      {session.writableUntil
        ? t('admin.sessionPasskeyUntil', { time: formatAdminTime(session.writableUntil, locale) })
        : t('admin.sessionPasskey')}
    </p>
  );
}

function PasskeyGate({ refusal }: Readonly<{ refusal: ApiError }>) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const reopenConsole = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
  }, [queryClient]);
  const passkey = usePasskeySignIn(ROUTES.admin, false, reopenConsole);

  return (
    <EmptyState
      frameless
      icon={<KeyRound size={ICON_SIZE['3xl']} aria-hidden />}
      titleTag="h2"
      title={t('admin.gate.title')}
      message={t('admin.gate.message', { opened: openedSentence(refusal, t) })}
      actions={
        <>
          <Button variant="primary" loading={passkey.busy} onClick={() => void passkey.signIn()}>
            {t('admin.gate.action')}
          </Button>
          {passkey.error ? (
            <p className={styles.gateError} role="alert">
              {passkey.error}
            </p>
          ) : null}
        </>
      }
    />
  );
}

function ConsoleLoading() {
  const { t } = useTranslation();
  return (
    <SkeletonScreen label={t('admin.loading')} className={styles.skeleton}>
      <Skeleton variant="text" className={styles.skeletonLine} width="40%" />
      <Skeleton variant="block" className={styles.skeletonBlock} />
      <Skeleton variant="block" className={styles.skeletonBlock} />
    </SkeletonScreen>
  );
}

type SessionQuery = ReturnType<typeof useAdminSession>;

function ConsoleBody({ session }: Readonly<{ session: SessionQuery }>) {
  const { t } = useTranslation();
  if (session.isPending) return <ConsoleLoading />;
  if (isPasskeyRequired(session.error)) return <PasskeyGate refusal={session.error} />;
  if (session.isError) {
    return (
      <InlineError
        message={t('admin.sessionError')}
        retryLabel={t('common.retry')}
        onRetry={() => void session.refetch()}
      />
    );
  }
  return (
    <>
      <AdminReportsSection />
      <AdminUsageSection />
      <AdminAccountsSection />
      <AdminJournalSection />
    </>
  );
}

function AdminConsole({ session }: Readonly<{ session: SessionQuery }>) {
  const { t } = useTranslation();
  useNoindexPage(pageTitle(t('admin.title')), ROUTES.admin);

  return (
    <PageLayout className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerRow}>
          <h1 className={styles.title}>{t('admin.title')}</h1>
          <Link to={ROUTES.serviceStatus} className={styles.headLink}>
            {t('admin.serviceStatus')}
          </Link>
        </div>
        {session.data ? <SessionLine session={session.data} /> : null}
      </header>
      <ConsoleBody session={session} />
    </PageLayout>
  );
}

function useAdminSession(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.session,
    queryFn: fetchAdminSession,
    enabled,
    retry: false,
    staleTime: 0,
  });
}

export default function AdminPage() {
  const { user, isLoading } = useAuth();
  const isAdmin = user?.isAdmin === true;
  const session = useAdminSession(isAdmin);

  if ((!isLoading && !isAdmin) || isNotFoundError(session.error)) return <NotFoundPage />;
  return <AdminConsole session={session} />;
}
