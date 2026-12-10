import { useMemo } from 'react';
import { ROUTES } from '@/app/routes';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { usePersonalYearReview } from './useYearReview';
import YearReviewEntryCard from './YearReviewEntryCard';
import { reviewYearShownOn } from './yearReviewWindow';

export default function PersonalYearReviewCard({ className }: Readonly<{ className?: string }>) {
  const { t } = useTranslation();
  const year = useMemo(() => reviewYearShownOn(new Date()), []);
  const { data: review } = usePersonalYearReview(year ?? 0, { enabled: year !== null });
  if (year === null || !review || review.filmCount === 0) return null;

  return (
    <YearReviewEntryCard
      title={t('groups.yearReview.mineTitle', { year })}
      detail={pluralizeCount(
        review.filmCount,
        'groups.yearReview.mineEntryDetailOne',
        'groups.yearReview.mineEntryDetail',
        t
      )}
      action={t('groups.yearReview.mineEntryAction')}
      to={ROUTES.personalYearReview(year)}
      films={review.films}
      className={className}
    />
  );
}
