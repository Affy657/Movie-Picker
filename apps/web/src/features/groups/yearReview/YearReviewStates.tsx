import type { ReactNode } from 'react';
import { CalendarClock, Film, Link2Off, AlertCircle } from 'lucide-react';
import ErrorState from '@/shared/components/ErrorState';
import PageLayout from '@/shared/components/PageLayout';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import styles from './YearReviewStates.module.css';

export function YearReviewLoading() {
  const { t } = useTranslation();
  return (
    <PageLayout className="page--centered">
      <output className={styles.loading}>{t('groups.yearReview.loading')}</output>
    </PageLayout>
  );
}

type StateProps = { action: ReactNode };

type YearStateProps = StateProps & { year: number; personal?: boolean };

export function YearReviewNotOpen({ year, action, personal = false }: Readonly<YearStateProps>) {
  const { t } = useTranslation();
  return (
    <ErrorState
      icon={<CalendarClock size={ICON_SIZE['4xl']} />}
      title={t('groups.yearReview.notOpenTitle', { year })}
      message={t(
        personal ? 'groups.yearReview.mineEmptyMessage' : 'groups.yearReview.emptyMessage'
      )}
      actions={action}
    />
  );
}

export function YearReviewEmpty({ year, action, personal = false }: Readonly<YearStateProps>) {
  const { t } = useTranslation();
  return (
    <ErrorState
      icon={<Film size={ICON_SIZE['4xl']} />}
      title={t(personal ? 'groups.yearReview.mineEmptyTitle' : 'groups.yearReview.emptyTitle', {
        year,
      })}
      message={t(
        personal ? 'groups.yearReview.mineEmptyMessage' : 'groups.yearReview.emptyMessage'
      )}
      actions={action}
    />
  );
}

export function YearReviewNotShared({ action }: Readonly<StateProps>) {
  const { t } = useTranslation();
  return (
    <ErrorState
      icon={<Link2Off size={ICON_SIZE['4xl']} />}
      title={t('groups.yearReview.notFoundTitle')}
      message={t('groups.yearReview.notFoundMessage')}
      actions={action}
    />
  );
}

export function YearReviewLoadError({
  message,
  action,
}: Readonly<StateProps & { message: string }>) {
  const { t } = useTranslation();
  return (
    <ErrorState
      icon={<AlertCircle size={ICON_SIZE['4xl']} />}
      title={t('groups.yearReview.loadError')}
      message={message}
      messageRole="alert"
      actions={action}
    />
  );
}
