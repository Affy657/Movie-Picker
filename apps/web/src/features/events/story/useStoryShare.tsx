import { useMemo, useState, type ReactNode } from 'react';
import { Film, Star } from 'lucide-react';
import SegmentedRadioGroup from '@/shared/components/SegmentedRadioGroup';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import StoryCarousel from './StoryCarousel';
import {
  StoryImageError,
  StoryPreview,
  StoryShareActions,
  useStoryFileShare,
} from './storySharePanel';
import {
  storyFamilies,
  storyFileName,
  storySlides,
  type StoryFamilyKey,
  type StorySlide,
} from './storySlides';
import { storyImageSpec } from './storySpec';
import { useStoryImage } from './useStoryImage';
import styles from './Story.module.css';

const FAMILY_ICONS = {
  films: Film,
  film: Film,
  ratings: Star,
} as const;

type StoryShareInput = {
  event: EventData;
  winners: readonly MovieData[];
  recapUrl: string;
  active: boolean;
};

export type StoryShare = {
  body: ReactNode;
  actions: ReactNode;
};

export function useStoryShare({ event, winners, recapUrl, active }: StoryShareInput): StoryShare {
  const { t, locale } = useTranslation();
  const { user } = useAuth();
  const families = useMemo(() => storyFamilies(winners), [winners]);
  const [family, setFamily] = useState<StoryFamilyKey>(() => families[0]?.key ?? 'film');
  const [index, setIndex] = useState(0);

  const slides = useMemo(() => storySlides(family, winners), [family, winners]);
  const scale = user?.ratingScale ?? 'five';
  const slide = slides[Math.min(index, slides.length - 1)] ?? slides[0];

  const spec = useMemo(
    () => (active && slide ? storyImageSpec({ event, winners, slide, scale, locale, t }) : null),
    [active, event, winners, slide, scale, locale, t]
  );

  const image = useStoryImage(`${slide?.key ?? 'none'}-${locale}-${scale}`, spec);
  const fileName = slide ? storyFileName(event.recapSlug ?? '', slide) : '';
  const fileShare = useStoryFileShare({ image, fileName, url: recapUrl, surface: 'event' });
  const { linkCopied } = fileShare;

  const pickFamily = (next: StoryFamilyKey) => {
    setFamily(next);
    setIndex(0);
  };

  const renderSlide = (item: StorySlide, current: boolean) => {
    if (!current) {
      const poster = posterImageSrc(item.movie?.posterPath);
      return (
        <span className={styles.placeholder}>
          {poster ? (
            <img className={styles.placeholderPoster} src={poster} alt="" draggable={false} />
          ) : null}
          <span className={styles.placeholderLabel}>{item.movie?.title}</span>
        </span>
      );
    }
    return (
      <StoryPreview image={image} alt={t('events.recap.story.preview', { title: event.title })} />
    );
  };

  const slideLabel = (item: StorySlide) =>
    item.movie ? `${item.movie.title} (${item.movie.year})` : t('events.recap.story.familyFilms');

  const failed = image.status === 'error';

  const body = (
    <div className={styles.panel}>
      <SegmentedRadioGroup
        className={styles.families}
        size="sm"
        ariaLabel={t('events.recap.story.familyAria')}
        value={family}
        onChange={pickFamily}
        options={families.map((item) => {
          const Icon = FAMILY_ICONS[item.key];
          return {
            value: item.key,
            label: t(item.labelKey as Parameters<typeof t>[0]),
            icon: <Icon size={ICON_SIZE.sm} aria-hidden />,
          };
        })}
      />

      {failed ? (
        <StoryImageError image={image} message={t('events.recap.story.errorText')} />
      ) : (
        <>
          <StoryCarousel
            slides={slides}
            index={slide?.index ?? 0}
            onIndexChange={setIndex}
            label={t('events.recap.story.carouselAria')}
            roleDescription={t('events.recap.story.carouselRole')}
            renderSlideLabel={(item) => (
              <>
                {slideLabel(item)}
                {slides.length > 1 ? (
                  <span className={styles.position}>
                    {t('events.recap.story.position', {
                      index: item.index + 1,
                      total: slides.length,
                    })}
                  </span>
                ) : null}
              </>
            )}
            renderSlide={renderSlide}
            previousLabel={t('events.recap.story.previous')}
            nextLabel={t('events.recap.story.next')}
          />
          <output className={styles.hint}>
            {linkCopied ? t('events.recap.story.linkCopied') : t('events.recap.story.hint')}
            {!linkCopied && slides.length > 1 ? ` ${t('events.recap.story.hintSwipe')}` : ''}
          </output>
        </>
      )}
    </div>
  );

  const actions = <StoryShareActions image={image} fileShare={fileShare} />;

  return { body, actions };
}
