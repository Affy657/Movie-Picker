import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ROUTES } from '@/app/routes';
import { StoryShareButton, useStoryFileShare } from '@/features/events/story/storySharePanel';
import { ApiError, getErrorMessage } from '@/shared/api/apiError';
import { buttonClass } from '@/shared/components/Button';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { useTranslation } from '@/shared/i18n';
import YearReviewStory from '@/features/groups/yearReview/YearReviewStory';
import {
  YearReviewEmpty,
  YearReviewLoadError,
  YearReviewLoading,
  YearReviewNotOpen,
} from '@/features/groups/yearReview/YearReviewStates';
import type { YearReviewCards } from '@/features/groups/yearReview/useYearReviewCards';
import { usePersonalYearReview } from '@/features/groups/yearReview/useYearReview';
import { personalYearReviewDeck } from '@/features/groups/yearReview/personalYearReviewSpec';
import { markYearReviewOpened } from '@/features/groups/yearReview/yearReviewOpened';

const YEAR_PATTERN = /^\d{4}$/;
const NOT_OPEN = 'year_review_not_found';

function CardShare({ year, cards }: Readonly<{ year: number; cards: YearReviewCards }>) {
  const fileShare = useStoryFileShare({
    image: cards.image,
    fileName: `movie-picker-mon-bilan-${year}-${cards.index + 1}.jpg`,
    url: globalThis.location.origin,
    surface: 'profile',
  });
  return <StoryShareButton image={cards.image} fileShare={fileShare} />;
}

export default function PersonalYearReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { year = '' } = useParams<{ year: string }>();
  const valid = YEAR_PATTERN.test(year);
  const reviewYear = Number.parseInt(year, 10);
  const query = usePersonalYearReview(reviewYear, { enabled: valid });
  const review = query.data;
  const deck = useMemo(() => (review ? personalYearReviewDeck(review) : null), [review]);
  const title = t('groups.yearReview.mineTitle', { year: valid ? reviewYear : '' });

  usePageSeo({
    title: pageTitle(review ? title : t('groups.yearReview.loading')),
    noindex: true,
  });

  const backHome = (
    <Link to={ROUTES.home} className={buttonClass({ variant: 'primary' })}>
      {t('groups.yearReview.backHome')}
    </Link>
  );

  if (!valid || (ApiError.is(query.error) && query.error.reason === NOT_OPEN)) {
    return (
      <YearReviewNotOpen
        year={valid ? reviewYear : new Date().getFullYear()}
        action={backHome}
        personal
      />
    );
  }
  if (query.isError) {
    return <YearReviewLoadError message={getErrorMessage(query.error)} action={backHome} />;
  }
  if (!review || !deck) return <YearReviewLoading />;
  if (review.filmCount === 0) {
    return <YearReviewEmpty year={review.year} action={backHome} personal />;
  }

  return (
    <PersonalYearReviewStory
      year={review.year}
      deck={deck}
      ariaLabel={title}
      onClose={() => navigate(ROUTES.home)}
    />
  );
}

function PersonalYearReviewStory({
  year,
  deck,
  ariaLabel,
  onClose,
}: Readonly<{
  year: number;
  deck: ReturnType<typeof personalYearReviewDeck>;
  ariaLabel: string;
  onClose: () => void;
}>) {
  useEffect(() => markYearReviewOpened(year), [year]);
  return (
    <YearReviewStory
      deck={deck}
      ariaLabel={ariaLabel}
      onClose={onClose}
      renderActions={(cards) => <CardShare year={year} cards={cards} />}
    />
  );
}
