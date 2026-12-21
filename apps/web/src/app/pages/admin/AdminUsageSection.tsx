import { useId } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ROUTES } from '@/app/routes';
import InlineError from '@/shared/components/InlineError';
import ProgressBar from '@/shared/components/ProgressBar';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import AdminSection from './AdminSection';
import {
  ADMIN_USAGE_DAYS,
  fetchAdminUsage,
  type AdminFunnelStep,
  type AdminUsage,
} from './adminApi';
import styles from './AdminPage.module.css';

type Figure = { key: string; value: number; label: string; sub: string };

function figuresOf(usage: AdminUsage, t: Translate): Figure[] {
  const people = (count: number) =>
    pluralizeCount(count, 'admin.usage.peopleOne', 'admin.usage.peopleMany', t);
  return [
    {
      key: 'accounts',
      value: usage.accounts.total,
      label: t('admin.usage.accounts'),
      sub: pluralizeCount(
        usage.accounts.createdInPeriod,
        'admin.usage.accountsCreatedOne',
        'admin.usage.accountsCreatedMany',
        t
      ),
    },
    {
      key: 'events',
      value: usage.events.createdInPeriod,
      label: t('admin.usage.eventsCreated'),
      sub: pluralizeCount(
        usage.events.finishedInPeriod,
        'admin.usage.eventsFinishedOne',
        'admin.usage.eventsFinishedMany',
        t
      ),
    },
    {
      key: 'arrivals',
      value: usage.arrivals.count,
      label: t('admin.usage.arrivals'),
      sub: people(usage.arrivals.people),
    },
    {
      key: 'ratings',
      value: usage.ratings.count,
      label: t('admin.usage.ratings'),
      sub: people(usage.ratings.people),
    },
  ];
}

function shareOf(step: AdminFunnelStep, largest: number): number {
  return largest > 0 ? (step.value / largest) * 100 : 0;
}

function Funnel({ usage }: Readonly<{ usage: AdminUsage }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const largest = Math.max(0, ...usage.funnel.map((step) => step.value));
  return (
    <div className={styles.funnel}>
      <p id={titleId} className={styles.funnelTitle}>
        {t('admin.usage.funnelTitle')}
      </p>
      {usage.hasCounts ? (
        <ol className={styles.funnelSteps} aria-labelledby={titleId}>
          {usage.funnel.map((step) => (
            <li key={step.step} className={styles.funnelStep}>
              <span className={styles.funnelLabel}>
                {t(`admin.usage.funnelSteps.${step.step}`)}
              </span>
              <ProgressBar
                className={styles.funnelBar}
                tone="primary"
                value={shareOf(step, largest)}
              />
              <strong className={styles.funnelValue}>{step.value}</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.funnelEmpty}>{t('admin.usage.funnelEmpty')}</p>
      )}
    </div>
  );
}

function UsageBody() {
  const { t } = useTranslation();
  const usage = useQuery({
    queryKey: queryKeys.admin.usage(ADMIN_USAGE_DAYS),
    queryFn: () => fetchAdminUsage(ADMIN_USAGE_DAYS),
  });

  if (usage.isPending) {
    return (
      <SkeletonScreen label={t('admin.loading')} className={styles.skeleton}>
        <Skeleton variant="block" className={styles.skeletonBlock} />
      </SkeletonScreen>
    );
  }
  if (usage.isError) {
    return (
      <InlineError
        message={t('admin.usage.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => void usage.refetch()}
      />
    );
  }

  return (
    <>
      <ul className={styles.figures} aria-label={t('admin.usage.figuresLabel')}>
        {figuresOf(usage.data, t).map((figure) => (
          <li key={figure.key} className={styles.figure}>
            <span className={styles.figureValue}>{figure.value}</span>
            <span className={styles.figureLabel}>{figure.label}</span>
            <span className={styles.figureSub}>{figure.sub}</span>
          </li>
        ))}
      </ul>
      <Funnel usage={usage.data} />
    </>
  );
}

export default function AdminUsageSection() {
  const { t } = useTranslation();
  return (
    <AdminSection
      title={t('admin.usage.title', { days: ADMIN_USAGE_DAYS })}
      aside={
        <Link to={ROUTES.serviceStatus} className={styles.headLink}>
          {t('admin.usage.serviceStatus')}
        </Link>
      }
    >
      <UsageBody />
    </AdminSection>
  );
}
