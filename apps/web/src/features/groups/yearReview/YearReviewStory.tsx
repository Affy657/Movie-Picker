import { useEffect, useRef, type ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import Button from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { useYearReviewCards, type YearReviewCards } from './useYearReviewCards';
import type { YearReviewCardKind, YearReviewDeck } from './yearReviewSpec';
import styles from './YearReviewStory.module.css';

type Props<Kind extends YearReviewCardKind> = {
  deck: YearReviewDeck<Kind>;
  ariaLabel: string;
  onClose: () => void;
  renderActions?: (cards: YearReviewCards) => ReactNode;
  renderFooter?: (cards: YearReviewCards) => ReactNode;
};

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

function useStoryKeys(cards: YearReviewCards, onClose: () => void) {
  const latest = useRef({ cards, onClose });
  latest.current = { cards, onClose };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTyping(event.target)) return;
      if (globalThis.document.querySelector('dialog[open]')) return;
      const { cards: current, onClose: close } = latest.current;
      if (event.key === 'ArrowRight') current.go(current.index + 1);
      else if (event.key === 'ArrowLeft') current.go(current.index - 1);
      else if (event.key === 'Escape') close();
      else return;
      event.preventDefault();
    };
    globalThis.addEventListener('keydown', onKeyDown);
    return () => globalThis.removeEventListener('keydown', onKeyDown);
  }, []);
}

function Card({ cards }: Readonly<{ cards: YearReviewCards }>) {
  const { t } = useTranslation();
  const { image, alt } = cards;
  if (image.status === 'ready' && image.url) {
    return <img className={styles.image} src={image.url} alt={alt} draggable={false} />;
  }
  if (image.status === 'error') {
    return (
      <div className={styles.waiting}>
        <p>{t('groups.yearReview.imageError')}</p>
        <Button type="button" variant="secondary" onClick={image.retry}>
          <RotateCcw size={ICON_SIZE.md} aria-hidden />
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  return <output className={styles.waiting}>{t('groups.yearReview.preparing')}</output>;
}

export default function YearReviewStory<Kind extends YearReviewCardKind>({
  deck,
  ariaLabel,
  onClose,
  renderActions,
  renderFooter,
}: Readonly<Props<Kind>>) {
  const { t } = useTranslation();
  const cards = useYearReviewCards(deck);
  const { slides, index, go } = cards;
  useStoryKeys(cards, onClose);
  const last = slides.length - 1;

  return (
    <section className={styles.viewer} aria-label={ariaLabel}>
      <IconButton
        className={clsx(styles.side, styles.sideLeft)}
        ariaLabel={t('groups.yearReview.previous')}
        tone="onPoster"
        shape="round"
        size="lg"
        onClick={() => go(index - 1)}
        disabled={index === 0}
      >
        <ChevronLeft size={ICON_SIZE.lg} aria-hidden />
      </IconButton>
      <div className={styles.frame}>
        <ol className={styles.progress} aria-hidden>
          {slides.map((slide) => (
            <li
              key={slide.key}
              className={clsx(styles.segment, slide.index <= index && styles.segmentDone)}
            />
          ))}
        </ol>
        <div className={styles.bar}>
          <IconButton
            ariaLabel={t('groups.yearReview.close')}
            tone="onPoster"
            shape="round"
            onClick={onClose}
          >
            <X size={ICON_SIZE.md} aria-hidden />
          </IconButton>
          {renderActions ? <div className={styles.actions}>{renderActions(cards)}</div> : null}
        </div>
        <div className={styles.card}>
          <Card cards={cards} />
          <button
            type="button"
            className={clsx(styles.tap, styles.tapPrevious)}
            aria-label={t('groups.yearReview.previous')}
            onClick={() => go(index - 1)}
            disabled={index === 0}
          />
          <button
            type="button"
            className={clsx(styles.tap, styles.tapNext)}
            aria-label={t('groups.yearReview.next')}
            onClick={() => go(index + 1)}
            disabled={index === last}
          />
          {renderFooter ? <div className={styles.overlay}>{renderFooter(cards)}</div> : null}
        </div>
        <p className="visually-hidden" aria-live="polite">
          {t('groups.yearReview.cardPosition', { index: index + 1, total: slides.length })}
        </p>
      </div>
      <IconButton
        className={clsx(styles.side, styles.sideRight)}
        ariaLabel={t('groups.yearReview.next')}
        tone="onPoster"
        shape="round"
        size="lg"
        onClick={() => go(index + 1)}
        disabled={index === last}
      >
        <ChevronRight size={ICON_SIZE.lg} aria-hidden />
      </IconButton>
    </section>
  );
}
