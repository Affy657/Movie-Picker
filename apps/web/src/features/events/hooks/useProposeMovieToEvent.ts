import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/shared/i18n';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { fetchEventBySlug } from '@/features/events/api/eventsApi';
import { addMovieToEvent } from '@/features/events/api/eventMoviesApi';
import type { MovieData, TitleSummary } from '@/shared/types/movie';
import { haptic } from '@/shared/utils/haptics';

export type ProposableMovie = TitleSummary;

export interface ProposeOptions {
  participantId?: string;
  pitchNote?: string;
}

export function addProposalToEvent(
  slug: string,
  movie: ProposableMovie,
  participantId: string,
  pitchNote?: string
): Promise<MovieData> {
  return addMovieToEvent(slug, {
    tmdbId: movie.tmdbId,
    mediaType: movie.mediaType,
    title: movie.title,
    year: movie.year,
    posterPath: movie.posterPath,
    participantId,
    genreIds: movie.genreIds,
    ...(pitchNote ? { pitchNote } : {}),
  });
}

export function useProposeMovieToEvent() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const myParticipantId = useCallback(
    async (slug: string) => {
      const evt = await fetchEventBySlug(slug);
      if (!evt.myParticipant) {
        throw new Error(t('watchlist.propose.proposeError'));
      }
      return evt.myParticipant.id;
    },
    [t]
  );

  return useCallback(
    async (slug: string, movie: ProposableMovie, options?: ProposeOptions): Promise<MovieData> => {
      const participantId = options?.participantId ?? (await myParticipantId(slug));
      const created = await addProposalToEvent(slug, movie, participantId, options?.pitchNote);
      haptic('success');
      void invalidateMyNights(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.movies.list(slug) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.event.detail(slug) });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.movies.nights(movie.tmdbId, movie.mediaType),
      });
      return created;
    },
    [myParticipantId, queryClient]
  );
}
