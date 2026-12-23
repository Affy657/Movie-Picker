import { useId, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import InlineError from '@/shared/components/InlineError';
import ProgressBar from '@/shared/components/ProgressBar';
import SegmentedRadioGroup from '@/shared/components/SegmentedRadioGroup';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation, type Translate } from '@/shared/i18n';
import AdminSection from './AdminSection';
import {
  ADMIN_USAGE_PERIODS,
  fetchAdminUsage,
  type AdminFunnelStep,
  type AdminUsage,
  type AdminUsagePeriod,
} from './adminApi';
import styles from './AdminPage.module.css';

type Figure = { key: string; label: string; value: number; before: number | null };

function figuresOf(usage: AdminUsage, t: Translate): Figure[] {
  return [
    {
      key: 'active',
      label: t('admin.usage.activeMembers'),
      value: usage.members.activeInPeriod,
      before: null,
    },
    {
      key: 'members',
      label: t('admin.usage.newMembers'),
      value: usage.members.createdInPeriod,
      before: usage.members.createdInPreviousPeriod,
    },
    {
      key: 'events',
      label: t('admin.usage.eventsCreated'),
      value: usage.events.createdInPeriod,
      before: usage.events.createdInPreviousPeriod,
    },
    {
      key: 'arrivals',
      label: t('admin.usage.arrivals'),
      value: usage.arrivals.count,
      before: usage.arrivals.previousCount,
    },
    {
      key: 'ratings',
      label: t('admin.usage.ratings'),
      value: usage.ratings.count,
      before: usage.ratings.previousCount,
    },
  ];
}

const MINUS_SIGN = '\u2212';

function gapOf(difference: number): { text: string; tone: string | undefined } {
  if (difference > 0) return { text: `+${difference}`, tone: styles.gapUp };
  if (difference < 0) return { text: `${MINUS_SIGN}${-difference}`, tone: styles.gapDown };
  return { text: '=', tone: styles.gapSame };
}

function FigureGap({ difference }: Readonly<{ difference: number }>) {
  const { t } = useTranslation();
  const { text, tone } = gapOf(difference);
  return (
    <span className={clsx(styles.gap, tone)}>
      {text}
      <span className="visually-hidden"> {t('admin.usage.comparedToBefore')}</span>
    </span>
  );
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

function UsageBody({ period }: Readonly<{ period: AdminUsagePeriod }>) {
  const { t } = useTranslation();
  const usage = useQuery({
    queryKey: queryKeys.admin.usage(period),
    queryFn: () => fetchAdminUsage(period),
    placeholderData: keepPreviousData,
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
            <span className={styles.figureLine}>
              <span className={styles.figureValue}>{figure.value}</span>
              {figure.before === null ? null : (
                <FigureGap difference={figure.value - figure.before} />
              )}
            </span>
            <span className={styles.figureLabel}>{figure.label}</span>
          </li>
        ))}
      </ul>
      <Funnel usage={usage.data} />
    </>
  );
}

export default function AdminUsageSection() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<AdminUsagePeriod>('30');
  return (
    <AdminSection
      title={t('admin.usage.title')}
      aside={
        <SegmentedRadioGroup
          className={styles.period}
          size="sm"
          options={ADMIN_USAGE_PERIODS.map((days) => ({
            value: days,
            label: t('admin.usage.periodDays', { days }),
          }))}
          value={period}
          onChange={setPeriod}
          ariaLabel={t('admin.usage.periodLabel')}
        />
      }
    >
      <UsageBody period={period} />
    </AdminSection>
  );
}
