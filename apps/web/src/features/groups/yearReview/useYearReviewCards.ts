import { useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useRenderedImage, type StoryImageState } from '@/features/events/story/useStoryImage';
import { useTranslation } from '@/shared/i18n';
import type { GroupYearReview } from './yearReviewApi';
import { renderYearReviewImage } from './yearReviewCanvas';
import {
  yearReviewAlt,
  yearReviewCardKinds,
  yearReviewSpec,
  type YearReviewCardKind,
} from './yearReviewSpec';

export type YearReviewSlide = { key: YearReviewCardKind; index: number };

export type YearReviewCards = {
  slides: YearReviewSlide[];
  index: number;
  go: (index: number) => void;
  image: StoryImageState;
  alt: string;
};

export function useYearReviewCards(review: GroupYearReview): YearReviewCards {
  const { t, locale } = useTranslation();
  const { user } = useAuth();
  const scale = user?.ratingScale ?? 'five';
  const slides = useMemo(
    () => yearReviewCardKinds(review).map((key, index) => ({ key, index })),
    [review]
  );
  const [position, setPosition] = useState(0);
  const index = Math.min(position, slides.length - 1);
  const kind = slides[index]?.key ?? 'cover';
  const spec = useMemo(
    () => yearReviewSpec(review, kind, { t, locale, scale }),
    [review, kind, t, locale, scale]
  );
  const image = useRenderedImage(
    `${review.year}-${review.groupName}-${review.filmCount}-${kind}-${locale}-${scale}`,
    spec,
    renderYearReviewImage
  );

  const go = (next: number) => {
    if (next < 0 || next >= slides.length) return;
    setPosition(next);
  };

  return { slides, index, go, image, alt: yearReviewAlt(spec) };
}
