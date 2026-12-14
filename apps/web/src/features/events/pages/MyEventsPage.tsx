import type { ReactNode } from 'react';
import { CalendarPlus } from 'lucide-react';
import { Link } from 'react-router';
import EmptyState from '@/shared/components/EmptyState';
import PageLayout from '@/shared/components/PageLayout';
import MyEventsSkeleton from '@/features/events/pages/MyEventsSkeleton';
import { ApiError, getErrorMessage } from '@/shared/api/apiError';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { useTranslation } from '@/shared/i18n';
import { withReturnTo, ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import ActiveEventsPanel from '@/features/events/pages/my-events/ActiveEventsPanel';
import HistoryEventsPanel from '@/features/events/pages/my-events/HistoryEventsPanel';
import MyEventsConfirmDialogs from '@/features/events/pages/my-events/MyEventsConfirmDialogs';
import { useMyEventsActions } from '@/features/events/pages/my-events/useMyEventsActions';
import { useMyEventsLists } from '@/features/events/pages/my-events/useMyEventsLists';
import { useOpenCreateEvent } from '@/features/events/components/create-event/createEventDialogContext';
import styles from './MyEventsPage.module.css';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';

function MyEventsShell({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <PageLayout className={styles.layout}>
      <h1 className={styles.pageTitle}>{t('events.myEvents.title')}</h1>
      {children}
    </PageLayout>
  );
}

function MyEventsLoadError({ error, onRetry }: Readonly<{ error: unknown; onRetry: () => void }>) {
  const { t } = useTranslation();
  const is401 = ApiError.is(error) && error.code === 401;
  return (
    <MyEventsShell>
      <EmptyState
        icon={<CalendarPlus size={ICON_SIZE['3xl']} aria-hidden />}
        title={t('events.myEvents.loadErrorTitle')}
        message={getErrorMessage(error, t('events.myEvents.fallbackError'))}
        actions={
          is401 ? (
            <Link to={withReturnTo(ROUTES.login, ROUTES.myEvents)}>
              {t('events.myEvents.reconnectLink')}
            </Link>
          ) : (
            <Button type="button" variant="primary" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          )
        }
      />
    </MyEventsShell>
  );
}

function MyEventsGloballyEmpty() {
  const { t } = useTranslation();
  const openCreateEvent = useOpenCreateEvent();
  return (
    <EmptyState
      icon={<CalendarPlus size={ICON_SIZE['3xl']} aria-hidden />}
      title={t('events.myEvents.emptyTitle')}
      message={t('events.myEvents.emptyDescription')}
      actions={
        <Button variant="primary" onClick={() => openCreateEvent()}>
          {t('events.myEvents.createCta')}
        </Button>
      }
    />
  );
}

export default function MyEventsPage() {
  const { t } = useTranslation();
  useNoindexPage(pageTitle(t('events.myEvents.title')), ROUTES.myEvents);
  const { user, isLoading: authLoading } = useAuth();
  const actions = useMyEventsActions();
  const lists = useMyEventsLists({ enabled: !authLoading && !!user });

  if (authLoading || lists.activeQuery.isLoading) {
    return (
      <MyEventsShell>
        <MyEventsSkeleton label={t('events.myEvents.loadingDetail')} />
      </MyEventsShell>
    );
  }

  if (lists.activeQuery.isError) {
    return (
      <MyEventsLoadError
        error={lists.activeQuery.error}
        onRetry={() => void lists.activeQuery.refetch()}
      />
    );
  }

  const isGloballyEmpty = lists.totalActive === 0 && lists.totalFinished === 0;

  return (
    <PageLayout className={styles.layout}>
      <h1 className={styles.pageTitle}>{t('events.myEvents.title')}</h1>

      {isGloballyEmpty ? (
        <MyEventsGloballyEmpty />
      ) : (
        <div className={styles.page}>
          <ActiveEventsPanel
            pendingEvents={lists.pendingEvents}
            upcomingEvents={lists.upcomingEvents}
            actions={actions}
          />
          <HistoryEventsPanel
            totalFinished={lists.totalFinished}
            events={lists.historyEvents}
            query={lists.historyQuery}
            actions={actions}
          />
        </div>
      )}

      <MyEventsConfirmDialogs actions={actions} historyEvents={lists.historyEvents} />
    </PageLayout>
  );
}
