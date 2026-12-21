import type { RatingScale } from '@/shared/types/theme';
import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';
import { formatTmdbVote } from '@/shared/utils/formatTmdbVote';

export type MovieFactsSource = {
  year?: string | null;
  runtimeMinutes?: number | null;
  voteAverage?: number | null;
};

export type MovieFactKind = 'year' | 'length' | 'rating';

export type MovieFact = { kind: MovieFactKind; label: string };

export type MovieFactsOptions = { length?: string | null };

export function movieFacts(
  movie: MovieFactsSource,
  scale: RatingScale,
  locale: string,
  options: MovieFactsOptions = {}
): MovieFact[] {
  const labels: Record<MovieFactKind, string | null> = {
    year: movie.year || null,
    length: options.length ?? formatRuntimeMinutes(movie.runtimeMinutes),
    rating: formatTmdbVote(movie.voteAverage, scale, locale),
  };
  return (['year', 'length', 'rating'] as const).flatMap((kind) => {
    const label = labels[kind];
    return label ? [{ kind, label }] : [];
  });
}

export function movieFactLabel(facts: readonly MovieFact[], kind: MovieFactKind): string | null {
  return facts.find((fact) => fact.kind === kind)?.label ?? null;
}
