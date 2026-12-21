import type { MovieData } from '@/shared/types/movie';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { useRatingScale } from '@/features/auth/contexts/AuthContext';
import {
  movieFacts,
  type MovieFact,
  type MovieFactsOptions,
  type MovieFactsSource,
} from '@/features/movies/utils/movieFacts';
import {
  LETTERBOXD_TO_RATING,
  useLetterboxdRating,
} from '@/features/movies/hooks/useLetterboxdRating';

export type RatingSource = 'tmdb' | 'letterboxd';

type Props = MovieFactsOptions & {
  movie: MovieFactsSource;
  ratingSource?: RatingSource;
  className?: string;
};

type RatedMovie = MovieFactsSource & Pick<MovieData, 'tmdbId' | 'mediaType'>;

const RATING_TITLE: Record<RatingSource, TranslationKey> = {
  tmdb: 'movies.list.tmdbVoteTitle',
  letterboxd: 'movies.list.letterboxdVoteTitle',
};

export function useMovieFacts(movie: MovieFactsSource, options: MovieFactsOptions = {}) {
  const { locale } = useTranslation();
  return movieFacts(movie, useRatingScale(), locale, options);
}

export function useMovieFactsText(movie: MovieFactsSource, options: MovieFactsOptions = {}) {
  return useMovieFacts(movie, options).map((fact) => fact.label);
}

export function useFactTitle(ratingSource: RatingSource = 'tmdb') {
  const { t } = useTranslation();
  return (fact: MovieFact): string | undefined => {
    if (fact.kind === 'rating') return t(RATING_TITLE[ratingSource]);
    if (fact.kind === 'length' && fact.label) return t('movies.list.runtimeTitle');
    return undefined;
  };
}

export default function MovieFacts({
  movie,
  ratingSource = 'tmdb',
  className,
  length,
}: Readonly<Props>) {
  const facts = useMovieFacts(movie, { length });
  const titleOf = useFactTitle(ratingSource);
  if (facts.length === 0) return null;
  return (
    <span className={className}>
      {facts.map((fact) => (
        <span key={fact.kind} title={titleOf(fact)}>
          {fact.label}
        </span>
      ))}
    </span>
  );
}

export function LetterboxdMovieFacts({
  movie,
  ...props
}: Readonly<Omit<Props, 'movie' | 'ratingSource'> & { movie: RatedMovie }>) {
  const letterboxd = useLetterboxdRating(movie.tmdbId, movie.mediaType ?? 'movie');
  return (
    <MovieFacts
      {...props}
      ratingSource="letterboxd"
      movie={{
        ...movie,
        voteAverage: letterboxd ? letterboxd.average * LETTERBOXD_TO_RATING : null,
      }}
    />
  );
}

export function NightMovieFacts({
  letterboxd,
  ...props
}: Readonly<Omit<Props, 'movie' | 'ratingSource'> & { movie: RatedMovie; letterboxd: boolean }>) {
  return letterboxd ? <LetterboxdMovieFacts {...props} /> : <MovieFacts {...props} />;
}
