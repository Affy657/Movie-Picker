import type { ApiSchemas } from '@/shared/api/contract';

type MovieDetailsResponse = ApiSchemas['MovieDetailsResponse'];

export function buildMovieDetails(
  film: Pick<MovieDetailsResponse, 'tmdbId' | 'title'> & Partial<MovieDetailsResponse>
): MovieDetailsResponse {
  return {
    mediaType: 'movie',
    overview: null,
    tagline: null,
    director: null,
    cast: [],
    runtimeMinutes: null,
    genres: [],
    releaseDate: null,
    trailerUrl: null,
    voteAverage: null,
    posterPath: null,
    backdropPath: null,
    seasonCount: null,
    episodeCount: null,
    watchProviders: [],
    tmdbWatchPageUrl: null,
    originalTitle: null,
    originalLanguage: null,
    productionCountries: [],
    budget: null,
    voteCount: null,
    certification: null,
    collection: null,
    directorId: null,
    castMembers: [],
    crew: [],
    contentWarnings: [],
    ageRating: null,
    frenchReleaseDate: null,
    revenue: null,
    productionCompanies: [],
    networks: [],
    seriesStatus: null,
    nextEpisode: null,
    videos: [],
    ...film,
  };
}
