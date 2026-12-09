import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Share2 } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { ApiError, getErrorMessage } from '@/shared/api/apiError';
import Button, { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { useTranslation } from '@/shared/i18n';
import YearReviewShareDialog from '@/features/groups/yearReview/YearReviewShareDialog';
import GroupYearReviewStory from '@/features/groups/yearReview/GroupYearReviewStory';
import {
  YearReviewEmpty,
  YearReviewLoadError,
  YearReviewLoading,
  YearReviewNotOpen,
} from '@/features/groups/yearReview/YearReviewStates';
import type { YearReviewCards } from '@/features/groups/yearReview/useYearReviewCards';
import type { GroupYearReview } from '@/features/groups/yearReview/yearReviewApi';
import {
  useGroupYearReview,
  useShareGroupYearReview,
  useStopSharingGroupYearReview,
} from '@/features/groups/yearReview/useYearReview';
import styles from '@/features/groups/yearReview/YearReviewStory.module.css';

const YEAR_PATTERN = /^\d{4}$/;
const NOT_OPEN = 'year_review_not_found';

type ShareProps = { groupId: string; review: GroupYearReview; cards: YearReviewCards };

function MemberShare({ groupId, review, cards }: Readonly<ShareProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const share = useShareGroupYearReview(groupId, review.year);
  const stop = useStopSharingGroupYearReview(groupId, review.year);
  const slug = review.shareSlug;

  const openShare = () => {
    stop.reset();
    if (slug) {
      setOpen(true);
      return;
    }
    share.mutate(undefined, { onSuccess: () => setOpen(true) });
  };

  const stopSharing = () =>
    stop.mutate(undefined, {
      onSuccess: () => setOpen(false),
    });

  return (
    <>
      {share.isError ? (
        <output className={styles.notice}>{t('groups.yearReview.shareError')}</output>
      ) : null}
      <Button
        type="button"
        variant="primary"
        size="sm"
        onClick={openShare}
        loading={share.isPending}
      >
        <Share2 size={ICON_SIZE.md} aria-hidden />
        {t('groups.yearReview.share')}
      </Button>
      {slug ? (
        <YearReviewShareDialog
          open={open}
          onClose={() => setOpen(false)}
          review={review}
          slug={slug}
          cards={cards}
          stopSharing={{ pending: stop.isPending, failed: stop.isError, run: stopSharing }}
        />
      ) : null}
    </>
  );
}

export default function GroupYearReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { groupId = '', year = '' } = useParams<{ groupId: string; year: string }>();
  const valid = YEAR_PATTERN.test(year);
  const reviewYear = Number.parseInt(year, 10);
  const query = useGroupYearReview(groupId, reviewYear, { enabled: valid });
  const review = query.data;

  usePageSeo({
    title: pageTitle(
      review
        ? t('groups.yearReview.viewerAria', { name: review.groupName, year: review.year })
        : t('groups.yearReview.loading')
    ),
    noindex: true,
  });

  const backToGroup = (
    <Link to={ROUTES.group(groupId)} className={buttonClass({ variant: 'primary' })}>
      {t('groups.yearReview.backToGroup')}
    </Link>
  );

  if (!valid || (ApiError.is(query.error) && query.error.reason === NOT_OPEN)) {
    return (
      <YearReviewNotOpen
        year={valid ? reviewYear : new Date().getFullYear()}
        action={backToGroup}
      />
    );
  }
  if (query.isError) {
    return <YearReviewLoadError message={getErrorMessage(query.error)} action={backToGroup} />;
  }
  if (!review) return <YearReviewLoading />;
  if (review.filmCount === 0) return <YearReviewEmpty year={review.year} action={backToGroup} />;

  return (
    <GroupYearReviewStory
      review={review}
      onClose={() => navigate(ROUTES.group(groupId))}
      renderActions={(cards) => <MemberShare groupId={groupId} review={review} cards={cards} />}
    />
  );
}
