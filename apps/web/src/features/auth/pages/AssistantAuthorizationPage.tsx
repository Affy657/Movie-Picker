import { useCallback, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Eye, PenLine, TriangleAlert } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { hasSessionHint } from '@/features/auth/session-hint';
import SessionCheckErrorState from '@/features/auth/components/SessionCheckErrorState';
import { authPageShellStyles } from '@/features/auth/components/AuthPageShell';
import {
  approveAssistantAuthorization,
  denyAssistantAuthorization,
  fetchAssistantAuthorization,
  type AssistantAuthorization,
} from '@/features/auth/api/assistantApi';
import { leaveFor } from '@/features/auth/utils/leaveFor';
import type { UserProfile } from '@/features/auth/types';
import { ROUTES, withReturnTo } from '@/app/routes';
import { getErrorMessage, isNotFoundError } from '@/shared/api/apiError';
import { useAsyncAction } from '@/shared/hooks/useAsyncAction';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import { returnToOf } from '@/shared/utils/returnTo';
import Avatar from '@/shared/components/Avatar';
import Button, { buttonClass } from '@/shared/components/Button';
import FormPageShell from '@/shared/components/FormPageShell';
import PageLayout from '@/shared/components/PageLayout';
import PersonRow from '@/shared/components/PersonRow';
import Spinner from '@/shared/components/Spinner';
import ToggleRow from '@/shared/components/ToggleRow';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './AssistantAuthorizationPage.module.css';

type Decision = 'approve' | 'deny';

function Consent({
  request,
  user,
}: Readonly<{ request: AssistantAuthorization; user: UserProfile }>) {
  const { t } = useTranslation();
  const name = request.clientName;
  const [allowActions, setAllowActions] = useState(true);
  const [leaving, setLeaving] = useState<Decision | null>(null);

  const decide = useCallback(
    async (decision: Decision) => {
      const redirectUrl =
        decision === 'approve'
          ? await approveAssistantAuthorization(request.id, request.requestsActions && allowActions)
          : await denyAssistantAuthorization(request.id);
      setLeaving(decision);
      leaveFor(redirectUrl);
    },
    [request.id, request.requestsActions, allowActions]
  );
  const { run, loading, error } = useAsyncAction(
    decide,
    t('auth.assistantAuthorization.fallbackError')
  );
  const busy = loading || leaving !== null;

  return (
    <>
      <ul className={styles.account}>
        <PersonRow
          avatar={
            <Avatar
              avatarId={user.avatarId}
              pseudo={user.displayName}
              size="md"
              frame={user.avatarFrame}
            />
          }
          name={user.displayName}
          detail={user.handle ? `@${user.handle}` : undefined}
        />
      </ul>

      <p className={styles.permissionsLabel}>
        {t('auth.assistantAuthorization.permissionsLabel', { name })}
      </p>
      <div className={styles.permission}>
        <Eye size={ICON_SIZE.lg} aria-hidden className={styles.permissionIcon} />
        <span className={styles.permissionText}>
          <span className={styles.permissionTitle}>
            {t('auth.assistantAuthorization.readTitle')}
          </span>
          <span className={styles.permissionDetail}>
            {t('auth.assistantAuthorization.readDetail')}
          </span>
        </span>
      </div>
      {request.requestsActions ? (
        <div className={styles.permission}>
          <PenLine size={ICON_SIZE.lg} aria-hidden className={styles.permissionIcon} />
          <ToggleRow
            className={styles.permissionToggle}
            title={t('auth.assistantAuthorization.actTitle')}
            description={t('auth.assistantAuthorization.actDetail')}
            checked={allowActions}
            onChange={setAllowActions}
            disabled={busy}
          />
        </div>
      ) : null}

      {request.returnsToThisDevice ? (
        <p className={styles.warning}>
          <TriangleAlert size={ICON_SIZE.sm} aria-hidden className={styles.warningIcon} />
          <span>{t('auth.assistantAuthorization.localWarning', { host: request.returnHost })}</span>
        </p>
      ) : null}
      <p className={styles.returnHost}>
        {t('auth.assistantAuthorization.returnHost', { host: request.returnHost })}
      </p>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={leaving === 'approve' || (loading && leaving === null)}
          disabled={busy}
          onClick={() => void run('approve')}
        >
          {t('auth.assistantAuthorization.approve')}
        </Button>
        <Button size="lg" fullWidth disabled={busy} onClick={() => void run('deny')}>
          {t('auth.assistantAuthorization.deny')}
        </Button>
      </div>
    </>
  );
}

function AuthorizationRequest({
  requestId,
  user,
}: Readonly<{ requestId: string; user: UserProfile }>) {
  const { t } = useTranslation();
  const back = { to: ROUTES.home, label: t('nav.home') };
  const requestQuery = useQuery({
    queryKey: queryKeys.auth.assistantAuthorization(requestId),
    queryFn: () => fetchAssistantAuthorization(requestId),
    retry: false,
    staleTime: Infinity,
  });

  if (requestQuery.isPending) {
    return (
      <FormPageShell title={t('auth.assistantAuthorization.pageTitle')} back={back}>
        <Spinner />
      </FormPageShell>
    );
  }

  if (requestQuery.isError) {
    const expired = isNotFoundError(requestQuery.error);
    return (
      <FormPageShell
        title={t(
          expired
            ? 'auth.assistantAuthorization.expiredTitle'
            : 'auth.assistantAuthorization.pageTitle'
        )}
        description={
          expired
            ? t('auth.assistantAuthorization.expiredDescription')
            : getErrorMessage(requestQuery.error, t('auth.assistantAuthorization.fallbackError'))
        }
        back={back}
      >
        <Link
          className={buttonClass({ variant: 'primary', size: 'lg', fullWidth: true })}
          to={ROUTES.home}
        >
          {t('nav.home')}
        </Link>
      </FormPageShell>
    );
  }

  const name = requestQuery.data.clientName;
  return (
    <FormPageShell
      title={t('auth.assistantAuthorization.title', { name })}
      description={t('auth.assistantAuthorization.lead', { name })}
      back={back}
    >
      <Consent request={requestQuery.data} user={user} />
    </FormPageShell>
  );
}

export default function AssistantAuthorizationPage() {
  const { t } = useTranslation();
  const { requestId = '' } = useParams<{ requestId: string }>();
  const location = useLocation();
  const { user, isLoading, authCheckFailed } = useAuth();
  useNoindexPage(pageTitle(t('auth.assistantAuthorization.pageTitle')), location.pathname);

  if (user) {
    return (
      <PageLayout className={authPageShellStyles.layout}>
        <AuthorizationRequest requestId={requestId} user={user} />
      </PageLayout>
    );
  }
  const sessionPossible = hasSessionHint();
  if (sessionPossible && authCheckFailed) return <SessionCheckErrorState />;
  if (sessionPossible && isLoading) {
    return (
      <PageLayout className={authPageShellStyles.layout}>
        <Spinner />
      </PageLayout>
    );
  }
  return <Navigate to={withReturnTo(ROUTES.login, returnToOf(location))} replace />;
}
