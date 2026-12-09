import { Link } from 'react-router';
import { buttonClass } from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import type { YearReviewFilm } from './yearReviewApi';
import styles from './YearReviewEntryCard.module.css';

const SHOWN_POSTERS = 3;

type Props = {
  title: string;
  detail: string;
  action: string;
  to: string;
  films: readonly YearReviewFilm[];
  className?: string;
};

export default function YearReviewEntryCard({
  title,
  detail,
  action,
  to,
  films,
  className,
}: Readonly<Props>) {
  const posters = films
    .map((film) => posterImageSrc(film.posterPath))
    .filter((src): src is string => !!src)
    .slice(0, SHOWN_POSTERS);

  return (
    <Card className={[styles.card, className].filter(Boolean).join(' ')} padding="md" radius="lg">
      <div className={styles.text}>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.detail}>{detail}</p>
        <Link to={to} className={buttonClass({ variant: 'primary', size: 'sm' })}>
          {action}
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
