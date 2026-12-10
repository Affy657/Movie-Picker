import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Share2 } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { getErrorMessage, isNotFoundError } from '@/shared/api/apiError';
import AccountChoiceLinks from '@/shared/components/AccountChoiceLinks';
import Button, { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import YearReviewShareDialog from '@/features/groups/yearReview/YearReviewShareDialog';
import GroupYearReviewStory from '@/features/groups/yearReview/GroupYearReviewStory';
import {
  YearReviewLoadError,
  YearReviewLoading,
  YearReviewNotShared,
} from '@/features/groups/yearReview/YearReviewStates';
import type { YearReviewCards } from '@/features/groups/yearReview/useYearReviewCards';
import type { GroupYearReview } from '@/features/groups/yearReview/yearReviewApi';
import { useSharedYearReview } from '@/features/groups/yearReview/useYearReview';
import styles from '@/features/groups/yearReview/YearReviewStory.module.css';

function VisitorShare({
  slug,
  review,
  cards,
}: Readonly<{ slug: string; review: GroupYearReview; cards: YearReviewCards }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="primary" size="sm" onClick={() => setOpen(true)}>
        <Share2 size={ICON_SIZE.md} aria-hidden />
        {t('groups.yearReview.share')}
      </Button>
      <YearReviewShareDialog
        open={open}
        onClose={() => setOpen(false)}
        review={review}
        slug={slug}
        cards={cards}
      />
    </>
  );
}

function VisitorInvite({ slug }: Readonly<{ slug: string }>) {
  const { t } = useTranslation();
  return (
    <div className={styles.visitor}>
      <p className={styles.visitorTitle}>{t('groups.yearReview.visitorTitle')}</p>
      <div className={styles.visitorLinks}>
        <AccountChoiceLinks returnTo={ROUTES.yearReview(slug)} />
      </div>
    </div>
  );
}

export default function SharedYearReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, isLoading } = useAuth();
  const { slug = '' } = useParams<{ slug: string }>();
  const query = useSharedYearReview(slug);
  const review = query.data;

  usePageSeo({
    title: pageTitle(
      review
        ? t('groups.yearReview.viewerAria', { name: review.groupName, year: review.year })
        : t('groups.yearReview.loading')
    ),
    noindex: true,
    canonical: slug ? absoluteUrl(ROUTES.yearReview(slug)) : undefined,
  });

  const home = (
    <Link to={ROUTES.home} className={buttonClass({ variant: 'primary' })}>
      {t('errors.backHome')}
    </Link>
  );

  if (isNotFoundError(query.error)) return <YearReviewNotShared action={home} />;
  if (query.isError)
    return <YearReviewLoadError message={getErrorMessage(query.error)} action={home} />;
  if (!review) return <YearReviewLoading />;

  const invite = !isLoading && !user;

  return (
    <GroupYearReviewStory
      review={review}
      onClose={() => navigate(user ? ROUTES.groups : ROUTES.home)}
      renderActions={(cards) => <VisitorShare slug={slug} review={review} cards={cards} />}
      renderFooter={(cards) =>
        invite && cards.index === cards.slides.length - 1 ? <VisitorInvite slug={slug} /> : null
      }
    />
  );
}
