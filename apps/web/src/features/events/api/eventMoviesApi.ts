import { fetchApi, apiPath } from '@/shared/api/client';
import { mapMovieData, type RawMovieData } from '@/shared/api/apiMapping';
import type { ApiSchemas } from '@/shared/api/contract';
import type {
  MovieData,
  MovieMediaType,
  MovieRating,
  MovieReactionKind,
} from '@/shared/types/movie';

type QueryString = '' | `?${string}`;

export async function fetchEventMovies(
  slug: string,
  participantId?: string | null
): Promise<MovieData[]> {
  const suffix: QueryString = participantId
    ? `?participantId=${encodeURIComponent(participantId)}`
    : '';
  const list = await fetchApi<RawMovieData[]>(`${apiPath('events', slug, 'movies')}${suffix}`);
  return Array.isArray(list) ? list.map(mapMovieData) : [];
}

export type NightTitleWatchers = ApiSchemas['NightTitleWatchersResponse'];

export async function fetchNightWatchers(
  slug: string,
  titleKeys: readonly string[],
  signal?: AbortSignal
): Promise<NightTitleWatchers[]> {
  const titles = titleKeys.map((key) => 'title=' + encodeURIComponent(key)).join('&');
  const query: QueryString = `?${titles}`;
  const raw = await fetchApi<Partial<ApiSchemas['NightWatchersResponse']> | null>(
    `${apiPath('events', slug, 'watchers')}${query}`,
    signal ? { signal } : undefined
  );
  return Array.isArray(raw?.titles) ? raw.titles : [];
}

export async function addMovieToEvent(
  slug: string,
  body: {
    tmdbId: number;
    mediaType?: MovieMediaType;
    title: string;
    year: string;
    posterPath: string | null;
    participantId: string;
    genreIds?: number[];
    pitchNote?: string;
  }
): Promise<MovieData> {
  const raw = await fetchApi<RawMovieData>(apiPath('events', slug, 'movies'), {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return mapMovieData(raw);
}

export async function voteMovie(
  slug: string,
  movieId: string,
  participantId: string,
  value: number
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'vote'), {
    method: 'POST',
    body: JSON.stringify({ participantId, value }),
  });
}

export async function clearMovieVote(
  slug: string,
  movieId: string,
  participantId: string
): Promise<void> {
  const search = new URLSearchParams({ participantId });
  await fetchApi(`${apiPath('events', slug, 'movies', movieId, 'vote')}?${search.toString()}`, {
    method: 'DELETE',
  });
}

export async function removeMovieFromEvent(
  slug: string,
  movieId: string,
  participantId: string
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId), {
    method: 'DELETE',
    body: JSON.stringify({ participantId }),
  });
}

export async function setMovieWheelExclusion(
  slug: string,
  movieId: string,
  excluded: boolean
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'wheel-exclusion'), {
    method: 'PUT',
    body: JSON.stringify({ excluded }),
  });
}

export async function setMoviePitchNote(
  slug: string,
  movieId: string,
  participantId: string,
  pitchNote: string
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'note'), {
    method: 'PUT',
    body: JSON.stringify({ participantId, pitchNote }),
  });
}

export async function deleteMoviePitchNote(
  slug: string,
  movieId: string,
  participantId: string | null
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'note'), {
    method: 'DELETE',
    body: JSON.stringify({ participantId }),
  });
}

export async function markMovieAsSeen(
  slug: string,
  movieId: string,
  participantId: string
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'seen'), {
    method: 'POST',
    body: JSON.stringify({ participantId }),
  });
}

export async function unmarkMovieAsSeen(
  slug: string,
  movieId: string,
  participantId: string
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'seen'), {
    method: 'DELETE',
    body: JSON.stringify({ participantId }),
  });
}

export async function reactToMovie(
  slug: string,
  movieId: string,
  participantId: string,
  reaction: MovieReactionKind
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'reactions'), {
    method: 'PUT',
    body: JSON.stringify({ participantId, reaction }),
  });
}

export async function removeMovieReaction(
  slug: string,
  movieId: string,
  participantId: string,
  reaction: MovieReactionKind
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'reactions'), {
    method: 'DELETE',
    body: JSON.stringify({ participantId, reaction }),
  });
}

export async function setMovieRating(
  slug: string,
  movieId: string,
  participantId: string,
  value: number
): Promise<MovieRating> {
  return fetchApi<MovieRating>(apiPath('events', slug, 'movies', movieId, 'rating'), {
    method: 'PUT',
    body: JSON.stringify({ participantId, value }),
  });
}

export async function deleteMovieRating(
  slug: string,
  movieId: string,
  participantId: string
): Promise<void> {
  await fetchApi(apiPath('events', slug, 'movies', movieId, 'rating'), {
    method: 'DELETE',
    body: JSON.stringify({ participantId }),
  });
}
