import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from '@/shared/i18n';
import type { GroupYearReview } from './yearReviewApi';
import YearReviewStory from './YearReviewStory';
import { groupYearReviewDeck, type GroupYearReviewCardKind } from './yearReviewSpec';

type Props = Omit<
  ComponentProps<typeof YearReviewStory<GroupYearReviewCardKind>>,
  'deck' | 'ariaLabel'
> & {
  review: GroupYearReview;
};

export default function GroupYearReviewStory({ review, ...story }: Readonly<Props>) {
  const { t } = useTranslation();
  const deck = useMemo(() => groupYearReviewDeck(review), [review]);
  return (
    <YearReviewStory
      deck={deck}
      ariaLabel={t('groups.yearReview.viewerAria', { name: review.groupName, year: review.year })}
      {...story}
    />
  );
}
