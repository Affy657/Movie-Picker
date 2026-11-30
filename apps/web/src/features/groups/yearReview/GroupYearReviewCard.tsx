import { useMemo } from 'react';
import { Link } from 'react-router';
import { ROUTES } from '@/app/routes';
import { buttonClass } from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import { useGroupYearReview } from './useYearReview';
import { reviewYearShownOn } from './yearReviewWindow';
import styles from './GroupYearReviewCard.module.css';

const SHOWN_POSTERS = 3;

export default function GroupYearReviewCard({ groupId }: Readonly<{ groupId: string }>) {
  const { t } = useTranslation();
  const year = useMemo(() => reviewYearShownOn(new Date()), []);
  const { data: review } = useGroupYearReview(groupId, year ?? 0, { enabled: year !== null });
  if (year === null || !review || review.filmCount === 0) return null;

  const posters = review.films
    .map((film) => posterImageSrc(film.posterPath))
    .filter((src): src is string => !!src)
    .slice(0, SHOWN_POSTERS);

  return (
    <Card className={styles.card} padding="md" radius="lg">
      <div className={styles.text}>
        <h2 className={styles.title}>{t('groups.yearReview.entryTitle', { year })}</h2>
        <p className={styles.detail}>
          {pluralizeCount(
            review.filmCount,
            'groups.yearReview.entryDetailOne',
            'groups.yearReview.entryDetail',
            t
          )}
        </p>
        <Link
          to={ROUTES.groupYearReview(groupId, year)}
          className={buttonClass({ variant: 'primary', size: 'sm' })}
        >
          {t('groups.yearReview.entryAction')}
        </Link>
      </div>
      {posters.length > 0 ? (
        <div className={styles.posters} aria-hidden>
          {posters.map((src) => (
            <img key={src} className={styles.poster} src={src} alt="" loading="lazy" />
          ))}
        </div>
      ) : null}
    </Card>
  );
}
