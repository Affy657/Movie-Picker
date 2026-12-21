import { allImportsIn, isTestFile, rel, resolveImport as resolveOnDisk } from './sources.mjs';

const FACT_FORMATTERS = new Set([
  'apps/web/src/shared/utils/formatRuntime.ts',
  'apps/web/src/shared/utils/formatTmdbVote.ts',
]);

export const MOVIE_FACTS_MODULE = 'apps/web/src/features/movies/utils/movieFacts.ts';

export const FACT_FORMATTER_EXCEPTIONS = new Map([
  [
    'apps/web/src/app/pages/movie/movieView.ts',
    'the movie page shows its ratings in a row of their own (TMDB, Letterboxd, the nights), under the year and length of its title',
  ],
  [
    'apps/web/src/features/events/components/MovieDetailsPanel.tsx',
    'the runtime of one episode of a series, not the facts of a title',
  ],
  [
    'apps/web/src/features/events/components/MovieRatingDialog.tsx',
    'the rating dialog leaves the TMDB rating out so that it does not sway the rating being given',
  ],
  [
    'apps/web/src/features/movies/components/movieSearchFilterOptions.ts',
    'the labels of the runtime filter, not the facts of a title',
  ],
]);

function formatterImports(file, text, resolveImport) {
  return allImportsIn(text).filter((spec) => {
    const target = resolveImport(spec, file);
    return target && FACT_FORMATTERS.has(rel(target));
  });
}

export function movieFactViolations(file, text, resolveImport = resolveOnDisk) {
  const path = rel(file);
  if (isTestFile(file) || path === MOVIE_FACTS_MODULE || FACT_FORMATTER_EXCEPTIONS.has(path))
    return [];
  return formatterImports(file, text, resolveImport).map(
    (spec) =>
      `${path} imports ${spec}: the year, length and rating of a title are written together, in that order, by MovieFacts, useMovieFacts or movieFacts (apps/web/src/features/movies/), never one by one (exceptions: FACT_FORMATTER_EXCEPTIONS of scripts/architecture/movieFacts.mjs)`
  );
}

export function staleFactExceptionViolations(texts, resolveImport = resolveOnDisk) {
  const byPath = new Map([...texts].map(([file, text]) => [rel(file), [file, text]]));
  return [...FACT_FORMATTER_EXCEPTIONS.keys()].flatMap((path) => {
    const entry = byPath.get(path);
    if (entry && formatterImports(entry[0], entry[1], resolveImport).length > 0) return [];
    return [
      `${path} no longer formats a runtime or a rating: remove it from FACT_FORMATTER_EXCEPTIONS of scripts/architecture/movieFacts.mjs`,
    ];
  });
}
