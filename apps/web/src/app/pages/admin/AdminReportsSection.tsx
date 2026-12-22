import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { CircleCheck } from 'lucide-react';
import clsx from 'clsx';
import { ROUTES } from '@/app/routes';
import { apiUrl } from '@/shared/api/client';
import Button from '@/shared/components/Button';
import CountBadge from '@/shared/components/CountBadge';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import AdminConfirmDialog from './AdminConfirmDialog';
import AdminDecisionDialog from './AdminDecisionDialog';
import AdminSection from './AdminSection';
import { formatAdminDay } from './adminDates';
import {
  PHOTO_RULES,
  dismissReport,
  fetchAdminReports,
  removeReportedPhoto,
  type AdminPhotoReport,
} from './adminApi';
import styles from './AdminPage.module.css';

type ReportDecision = { kind: 'remove' | 'dismiss'; report: AdminPhotoReport };

type ReportsQuery = ReturnType<typeof useAdminReports>;

const COPY = {
  avatar: {
    owner: 'admin.reports.avatarOf',
    remove: 'admin.reports.removeAvatar',
    removeTitle: 'admin.reports.removeAvatarTitle',
    removeIntroOne: 'admin.reports.removeAvatarIntroOne',
    removeIntroMany: 'admin.reports.removeAvatarIntroMany',
    dismissMessage: 'admin.reports.dismissAvatarMessage',
  },
  banner: {
    owner: 'admin.reports.bannerOf',
    remove: 'admin.reports.removeBanner',
    removeTitle: 'admin.reports.removeBannerTitle',
    removeIntroOne: 'admin.reports.removeBannerIntroOne',
    removeIntroMany: 'admin.reports.removeBannerIntroMany',
    dismissMessage: 'admin.reports.dismissBannerMessage',
  },
} as const;

function useAdminReports() {
  return useQuery({ queryKey: queryKeys.admin.reports, queryFn: fetchAdminReports });
}

function handleOf(report: AdminPhotoReport): string {
  return `@${report.ownerHandle}`;
}

type ReportRowProps = {
  report: AdminPhotoReport;
  onDecide: (decision: ReportDecision) => void;
};

function ReportRow({ report, onDecide }: Readonly<ReportRowProps>) {
  const { t, locale } = useTranslation();
  const copy = COPY[report.photo];
  const date = formatAdminDay(report.lastReportedAt, locale);
  return (
    <li className={styles.todoItem}>
      <span className={styles.thumbSlot}>
        <img
          src={apiUrl(report.imagePath)}
          alt=""
          loading="lazy"
          className={clsx(
            styles.thumb,
            report.photo === 'avatar' ? styles.thumbRound : styles.thumbWide
          )}
        />
      </span>
      <div className={styles.todoMain}>
        <p className={styles.todoTitle}>
          {t(copy.owner)}{' '}
          <Link to={ROUTES.profile(report.ownerHandle)} className={styles.todoOwner}>
            {handleOf(report)}
          </Link>
        </p>
        <p className={styles.todoSub}>
          {pluralizeCount(
            report.reportCount,
            'admin.reports.reportedOnce',
            'admin.reports.reportedMany',
            t,
            { date }
          )}
        </p>
      </div>
      <div className={styles.todoActions}>
        <Button
          variant="ghost"
          size="sm"
          aria-haspopup="dialog"
          onClick={() => onDecide({ kind: 'dismiss', report })}
        >
          {t('admin.reports.dismiss')}
        </Button>
        <Button
          tone="danger"
          size="sm"
          aria-haspopup="dialog"
          onClick={() => onDecide({ kind: 'remove', report })}
        >
          {t(copy.remove)}
        </Button>
      </div>
    </li>
  );
}

function ReportsBody({
  reports,
  onDecide,
}: Readonly<{ reports: ReportsQuery; onDecide: (decision: ReportDecision) => void }>) {
  const { t } = useTranslation();
  if (reports.isPending) {
    return (
      <SkeletonScreen label={t('admin.loading')} className={styles.skeleton}>
        <Skeleton variant="text" className={styles.skeletonLine} />
      </SkeletonScreen>
    );
  }
  if (reports.isError) {
    return (
      <InlineError
        message={t('admin.reports.loadError')}
        retryLabel={t('common.retry')}
        onRetry={() => void reports.refetch()}
      />
    );
  }
  if (reports.data.items.length === 0) {
    return (
      <p className={styles.todoEmpty}>
        <CircleCheck size={ICON_SIZE.md} aria-hidden className={styles.todoEmptyIcon} />
        {t('admin.reports.empty')}
      </p>
    );
  }
  return (
    <ul className={styles.todoList} aria-label={t('admin.reports.title')}>
      {reports.data.items.map((report) => (
        <ReportRow key={report.id} report={report} onDecide={onDecide} />
      ))}
    </ul>
  );
}

function DecisionDialog({
  decision,
  onClose,
}: Readonly<{ decision: ReportDecision; onClose: () => void }>) {
  const { t } = useTranslation();
  const { report } = decision;
  const copy = COPY[report.photo];
  if (decision.kind === 'dismiss') {
    return (
      <AdminConfirmDialog
        title={t('admin.reports.dismissTitle')}
        message={t(copy.dismissMessage)}
        confirmLabel={t('admin.reports.dismiss')}
        write={() => dismissReport(report.id)}
        onClose={onClose}
      />
    );
  }
  return (
    <AdminDecisionDialog
      title={t(copy.removeTitle, { handle: handleOf(report) })}
      intro={pluralizeCount(report.reportCount, copy.removeIntroOne, copy.removeIntroMany, t, {
        handle: handleOf(report),
      })}
      rules={PHOTO_RULES}
      confirmLabel={t(copy.remove)}
      write={(chosen) => removeReportedPhoto(report.id, chosen)}
      onClose={onClose}
    />
  );
}

export default function AdminReportsSection() {
  const { t } = useTranslation();
  const reports = useAdminReports();
  const [decision, setDecision] = useState<ReportDecision | null>(null);
  const count = reports.data?.items.length ?? 0;

  return (
    <AdminSection
      title={t('admin.reports.title')}
      badge={count > 0 ? <CountBadge value={count} /> : null}
    >
      <ReportsBody reports={reports} onDecide={setDecision} />
      {decision ? <DecisionDialog decision={decision} onClose={() => setDecision(null)} /> : null}
    </AdminSection>
  );
}
