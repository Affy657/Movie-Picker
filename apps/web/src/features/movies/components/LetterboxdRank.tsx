import clsx from 'clsx';
import Chip from '@/shared/components/Chip';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import type { MovieMediaType } from '@/shared/types/movie';
import {
  letterboxdRankOf,
  useLetterboxdCardRank,
  useLetterboxdTopRanks,
} from '@/features/movies/hooks/useLetterboxdTop';
import styles from './LetterboxdRank.module.css';

export function LetterboxdDots() {
  return (
    <span className={styles.dots} aria-hidden>
      <span className={styles.dot} />
      <span className={styles.dot} />
      <span className={styles.dot} />
    </span>
  );
}

export function LetterboxdPosterRank({
  rank,
  corner = false,
}: Readonly<{ rank: number; corner?: boolean }>) {
  const { t } = useTranslation();
  return (
    <span className={clsx(styles.posterRank, corner && styles.posterCorner)}>
      <LetterboxdDots />
      <span className={styles.posterRankText} aria-hidden>
        {t('letterboxdTop.rankShort', { rank })}
      </span>
      <span className="visually-hidden">{t('letterboxdTop.rankLabel', { rank })}</span>
    </span>
  );
}

export function LetterboxdInlineRank({ rank }: Readonly<{ rank: number }>) {
  const { t } = useTranslation();
  return (
    <Chip size="sm" leading={<LetterboxdDots />}>
      <span aria-hidden>{t('letterboxdTop.rankShort', { rank })}</span>
      <span className="visually-hidden">{t('letterboxdTop.rankLabel', { rank })}</span>
    </Chip>
  );
}

export function LetterboxdTopMention({ rank }: Readonly<{ rank: number }>) {
  const { t } = useTranslation();
  return (
    <Chip
      href={ROUTES.letterboxdTop}
      size="sm"
      leading={<LetterboxdDots />}
      ariaLabel={t('letterboxdTop.rankLabel', { rank })}
      className={styles.mention}
    >
      {t('letterboxdTop.filmMention', { rank })}
    </Chip>
  );
}

type RankedTitle = { tmdbId: number; mediaType?: MovieMediaType };

export function FilmTopMention({ tmdbId, mediaType }: Readonly<RankedTitle>) {
  const ranks = useLetterboxdTopRanks((mediaType ?? 'movie') === 'movie');
  const rank = letterboxdRankOf(ranks, { tmdbId, mediaType });
  return rank == null ? null : <LetterboxdTopMention rank={rank} />;
}

export function CardCornerRank(title: Readonly<RankedTitle>) {
  const rank = useLetterboxdCardRank(title);
  return rank == null ? null : <LetterboxdPosterRank rank={rank} corner />;
}

export function CardInlineRank(title: Readonly<RankedTitle>) {
  const rank = useLetterboxdCardRank(title);
  return rank == null ? null : <LetterboxdInlineRank rank={rank} />;
}
