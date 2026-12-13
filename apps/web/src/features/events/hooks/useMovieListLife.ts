import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { MovieData } from '@/shared/types/movie';
import { enterElement, flashElement, motionAllowed } from '@/shared/utils/motion';

const FRESH_PROPOSAL_MS = 2 * 60 * 1000;

interface SeenMovie {
  up: number;
  down: number;
  myVote: MovieData['myVote'];
}

function isFreshProposal(movie: MovieData, now: number): boolean {
  if (!movie.createdAt) return false;
  const createdAt = Date.parse(movie.createdAt);
  return Number.isFinite(createdAt) && now - createdAt < FRESH_PROPOSAL_MS;
}

function votedByAFriend(movie: MovieData, before: SeenMovie): boolean {
  if (movie.pendingVote || movie.myVote !== before.myVote) return false;
  return movie.up !== before.up || movie.down !== before.down;
}

function itemsByKey(container: HTMLElement): Map<string, HTMLElement> {
  const items = new Map<string, HTMLElement>();
  for (const element of container.querySelectorAll<HTMLElement>('[data-flip-key]')) {
    const key = element.dataset.flipKey;
    if (key) items.set(key, element);
  }
  return items;
}

export function useMovieListLife(
  containerRef: RefObject<HTMLElement | null>,
  movies: readonly MovieData[],
  participantId: string | null
): void {
  const seenRef = useRef<Map<string, SeenMovie> | null>(null);

  useLayoutEffect(() => {
    const previous = seenRef.current;
    seenRef.current = new Map(
      movies.map((movie) => [movie.id, { up: movie.up, down: movie.down, myVote: movie.myVote }])
    );
    const container = containerRef.current;
    if (!previous || !container || !motionAllowed()) return;
    const items = itemsByKey(container);
    const now = Date.now();
    for (const movie of movies) {
      const item = items.get(movie.id);
      if (!item) continue;
      const before = previous.get(movie.id);
      if (!before) {
        if (!isFreshProposal(movie, now)) continue;
        enterElement(item);
        flashElement(item);
        if (participantId && movie.participantId === participantId) {
          item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else if (votedByAFriend(movie, before)) {
        flashElement(item);
      }
    }
  }, [containerRef, movies, participantId]);
}
