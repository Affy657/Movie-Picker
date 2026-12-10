import type { MovieData } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import { useTranslation } from '@/shared/i18n';
import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';
import { formatTmdbVote } from '@/shared/utils/formatTmdbVote';
import {
  LETTERBOXD_TO_RATING,
  useLetterboxdRating,
} from '@/features/movies/hooks/useLetterboxdRating';

type Props = {
  movie: Pick<MovieData, 'year' | 'runtimeMinutes' | 'voteAverage'>;
  scale?: RatingScale;
  className?: string;
};

type RatedMovie = Props['movie'] & Pick<MovieData, 'tmdbId' | 'mediaType'>;

type FactsProps = Props & { rating: number | null | undefined; ratingTitle: string };

function Facts({ movie, scale, className, rating, ratingTitle }: Readonly<FactsProps>) {
  const { t, locale } = useTranslation();
  const runtime = formatRuntimeMinutes(movie.runtimeMinutes);
  const vote = formatTmdbVote(rating, scale, locale);
  if (!movie.year && !runtime && !vote) return null;
  return (
    <span className={className}>
      {movie.year ? <span>{movie.year}</span> : null}
      {runtime ? <span title={t('movies.list.runtimeTitle')}>{runtime}</span> : null}
      {vote ? <span title={ratingTitle}>{vote}</span> : null}
    </span>
  );
}

export default function MovieFacts(props: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Facts
      {...props}
      rating={props.movie.voteAverage}
      ratingTitle={t('movies.list.tmdbVoteTitle')}
    />
  );
}

export function LetterboxdMovieFacts({
  movie,
  ...props
}: Readonly<Omit<Props, 'movie'> & { movie: RatedMovie }>) {
  const { t } = useTranslation();
  const letterboxd = useLetterboxdRating(movie.tmdbId, movie.mediaType ?? 'movie');
  return (
    <Facts
      {...props}
      movie={movie}
      rating={letterboxd ? letterboxd.average * LETTERBOXD_TO_RATING : null}
      ratingTitle={t('movies.list.letterboxdVoteTitle')}
    />
  );
}

export function NightMovieFacts({
  letterboxd,
  ...props
}: Readonly<Omit<Props, 'movie'> & { movie: RatedMovie; letterboxd: boolean }>) {
  return letterboxd ? <LetterboxdMovieFacts {...props} /> : <MovieFacts {...props} />;
}
