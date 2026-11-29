import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reactToMovie, removeMovieReaction } from '@/features/events/api/eventMoviesApi';
import { toggleMovieReaction, type MovieReactionKind } from '@/features/events/lib/movieReactions';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieData, MovieReactionSummary } from '@/shared/types/movie';

export interface MovieReactionsInput {
  slug: string;
  movieId: string;
  reactions: readonly MovieReactionSummary[] | undefined;
  participantId: string | null;
  participantPseudo: string | null;
  refresh: () => void;
}

function toggledFor(
  movie: MovieData,
  kind: MovieReactionKind,
  pseudo: string,
  onlyIfMine: boolean | undefined
): MovieData {
  const current = movie.reactions ?? [];
  const isMine = current.some((r) => r.reaction === kind && r.mine);
  if (onlyIfMine !== undefined && isMine !== onlyIfMine) return movie;
  return { ...movie, reactions: toggleMovieReaction(current, kind, pseudo) };
}

export function useMovieReactions({
  slug,
  movieId,
  reactions,
  participantId,
  participantPseudo,
  refresh,
}: MovieReactionsInput) {
  const queryClient = useQueryClient();
  const saving = useRef(new Set<MovieReactionKind>());
  const [failure, setFailure] = useState<MovieReactionKind | null>(null);

  const toggle = useCallback(
    async (kind: MovieReactionKind) => {
      if (!participantId || !participantPseudo || saving.current.has(kind)) return;
      const key = queryKeys.movies.listFor(slug, participantId);
      const mine = reactions?.some((r) => r.reaction === kind && r.mine) ?? false;
      const flip = (onlyIfMine?: boolean) =>
        queryClient.setQueryData<MovieData[]>(key, (movies) =>
          movies?.map((m) =>
            m.id === movieId ? toggledFor(m, kind, participantPseudo, onlyIfMine) : m
          )
        );
      saving.current.add(kind);
      setFailure(null);
      void queryClient.cancelQueries({ queryKey: key });
      flip();
      try {
        if (mine) await removeMovieReaction(slug, movieId, participantId, kind);
        else await reactToMovie(slug, movieId, participantId, kind);
        refresh();
      } catch {
        flip(!mine);
        setFailure(kind);
      } finally {
        saving.current.delete(kind);
      }
    },
    [slug, movieId, reactions, participantId, participantPseudo, refresh, queryClient]
  );

  const retry = useCallback(async () => {
    if (failure) await toggle(failure);
  }, [failure, toggle]);

  return {
    toggle,
    retry,
    failed: failure !== null,
  };
}
