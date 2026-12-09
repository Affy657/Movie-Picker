import { useMemo } from 'react';
import { ROUTES } from '@/app/routes';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useGroupYearReview } from './useYearReview';
import YearReviewEntryCard from './YearReviewEntryCard';
import { reviewYearShownOn } from './yearReviewWindow';

export default function GroupYearReviewCard({ groupId }: Readonly<{ groupId: string }>) {
  const { t } = useTranslation();
  const year = useMemo(() => reviewYearShownOn(new Date()), []);
  const { data: review } = useGroupYearReview(groupId, year ?? 0, { enabled: year !== null });
  if (year === null || !review || review.filmCount === 0) return null;

  return (
    <YearReviewEntryCard
      title={t('groups.yearReview.entryTitle', { year })}
      detail={pluralizeCount(
        review.filmCount,
        'groups.yearReview.entryDetailOne',
        'groups.yearReview.entryDetail',
        t
      )}
      action={t('groups.yearReview.entryAction')}
      to={ROUTES.groupYearReview(groupId, year)}
      films={review.films}
    />
  );
}
