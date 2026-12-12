import { useTranslation } from '@/shared/i18n';
import { genreLabel } from '@/shared/utils/tmdbGenres';
import type { GenreCount } from '@/features/profile/api/userStatsApi';
import { shownGenres } from '@/features/profile/lib/profileActivity';
import styles from './ProfileStatsSection.module.css';

interface Props {
  genres: readonly GenreCount[];
  moviesProposed: number;
}

export default function ProfileGenres({ genres, moviesProposed }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const shown = shownGenres(genres, moviesProposed);
  if (shown.length === 0) return null;

  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });

  return (
    <section className={styles.panel} aria-labelledby="profile-genres-heading">
      <h3 id="profile-genres-heading" className={styles.panelTitle}>
        {t('profile.stats.genres.title')}
      </h3>
      <ol className={styles.genres}>
        {shown.map((genre) => {
          const share = Math.min(1, genre.count / moviesProposed);
          return (
            <li key={genre.genreId} className={styles.genre}>
              <span className={styles.genreLabel}>{genreLabel(genre.genreId, locale)}</span>
              <span className={styles.genreTrack} aria-hidden>
                <span className={styles.genreFill} style={{ ['--share' as string]: share }} />
              </span>
              <span className={styles.genreShare}>{percent.format(share)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
