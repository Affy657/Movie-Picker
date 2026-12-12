import { Image as ImageIcon } from 'lucide-react';
import StoryCarousel from '@/features/events/story/StoryCarousel';
import { qrCardFileName, useQrCardImage } from '@/features/events/story/qrCardImage';
import {
  StoryImageError,
  StoryPreview,
  StoryShareButton,
  useStoryFileShare,
} from '@/features/events/story/storySharePanel';
import storyStyles from '@/features/events/story/Story.module.css';
import Button from '@/shared/components/Button';
import ShareDialog from '@/shared/components/ShareDialog';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { yearReviewFrontendUrl, type GroupYearReview } from './yearReviewApi';
import type { YearReviewCards } from './useYearReviewCards';
import styles from './YearReviewShareDialog.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  review: GroupYearReview;
  slug: string;
  cards: YearReviewCards;
  stopSharing?: { pending: boolean; failed: boolean; run: () => void };
};

function useStoryTab(review: GroupYearReview, cards: YearReviewCards, url: string) {
  const { t } = useTranslation();
  const fileShare = useStoryFileShare({
    image: cards.image,
    fileName: `movie-picker-bilan-${review.year}-${cards.index + 1}.jpg`,
    url,
    surface: 'group',
  });
  if (cards.image.status === 'error') {
    return {
      body: <StoryImageError image={cards.image} message={t('groups.yearReview.storyErrorText')} />,
      actions: null,
    };
  }
  return {
    body: (
      <div className={storyStyles.panel}>
        <StoryCarousel
          slides={cards.slides}
          index={cards.index}
          onIndexChange={cards.go}
          label={t('groups.yearReview.storyCarouselAria')}
          roleDescription={t('events.recap.story.carouselRole')}
          renderSlideLabel={(slide) =>
            t('groups.yearReview.cardPosition', {
              index: slide.index + 1,
              total: cards.slides.length,
            })
          }
          renderSlide={(_slide, current) =>
            current ? (
              <StoryPreview image={cards.image} alt={cards.alt} />
            ) : (
              <span className={storyStyles.placeholder} />
            )
          }
          previousLabel={t('groups.yearReview.previous')}
          nextLabel={t('groups.yearReview.next')}
        />
        <output className={storyStyles.hint}>
          {fileShare.linkCopied
            ? t('groups.yearReview.storyLinkCopied')
            : `${t('events.recap.story.hint')} ${t('events.recap.story.hintSwipe')}`}
        </output>
      </div>
    ),
    actions: fileShare.canShareFile ? (
      <StoryShareButton image={cards.image} fileShare={fileShare} />
    ) : null,
  };
}

export default function YearReviewShareDialog({
  open,
  onClose,
  review,
  slug,
  cards,
  stopSharing,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const url = yearReviewFrontendUrl(slug);
  const detail = t('groups.yearReview.coverSubtitle');
  const qrImage = useQrCardImage(open ? { title: review.groupName, detail, url } : null);
  const story = useStoryTab(review, cards, url);

  return (
    <ShareDialog
      open={open}
      onClose={onClose}
      title={t('groups.yearReview.shareTitle')}
      url={url}
      qrTitle={t('groups.yearReview.qrTitle')}
      card={{ name: review.groupName, detail: `${detail} ${review.year}` }}
      qrImage={qrImage}
      imageFileName={qrCardFileName(`bilan-${slug}`)}
      shareText={t('groups.yearReview.shareText', { year: review.year, name: review.groupName })}
      analyticsSurface="group"
      extraView={{
        triggerLabel: t('groups.yearReview.storyTab'),
        triggerIcon: <ImageIcon size={ICON_SIZE.md} aria-hidden />,
        title: t('groups.yearReview.storyTab'),
        body: story.body,
        footer: story.actions,
      }}
    >
      <div className={styles.notes}>
        <p>{t('groups.yearReview.shareNote')}</p>
        {stopSharing ? (
          <>
            <p>{t('groups.yearReview.updatesNote')}</p>
            <Button
              type="button"
              variant="secondary"
              onClick={stopSharing.run}
              loading={stopSharing.pending}
            >
              {t('groups.yearReview.stopSharing')}
            </Button>
            {stopSharing.failed ? (
              <output className={styles.error}>{t('groups.yearReview.stopSharingError')}</output>
            ) : null}
          </>
        ) : null}
      </div>
    </ShareDialog>
  );
}
