import { useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useRenderedImage, type StoryImageState } from '@/features/events/story/useStoryImage';
import { useTranslation } from '@/shared/i18n';
import { renderYearReviewImage } from './yearReviewCanvas';
import { yearReviewAlt, type YearReviewCardKind, type YearReviewDeck } from './yearReviewSpec';

export type YearReviewSlide = { key: YearReviewCardKind; index: number };

export type YearReviewCards = {
  slides: YearReviewSlide[];
  index: number;
  go: (index: number) => void;
  image: StoryImageState;
  alt: string;
};

export function useYearReviewCards<Kind extends YearReviewCardKind>(
  deck: YearReviewDeck<Kind>
): YearReviewCards {
  const { t, locale } = useTranslation();
  const { user } = useAuth();
  const scale = user?.ratingScale ?? 'five';
  const slides = useMemo(() => deck.kinds.map((key, index) => ({ key, index })), [deck]);
  const [position, setPosition] = useState(0);
  const index = Math.min(position, slides.length - 1);
  const kind = slides[index]?.key ?? deck.kinds[0];
  const spec = useMemo(
    () => (kind ? deck.spec(kind, { t, locale, scale }) : null),
    [deck, kind, t, locale, scale]
  );
  const image = useRenderedImage(
    `${deck.id}-${kind}-${locale}-${scale}`,
    spec,
    renderYearReviewImage
  );

  const go = (next: number) => {
    if (next < 0 || next >= slides.length) return;
    setPosition(next);
  };

  return { slides, index, go, image, alt: spec ? yearReviewAlt(spec) : '' };
}
