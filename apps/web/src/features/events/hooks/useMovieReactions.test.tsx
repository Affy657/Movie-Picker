import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { LocaleProvider } from '@/shared/i18n';
import { ApiError } from '@/shared/api/apiError';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieData } from '@/shared/types/movie';
import { QueryClientWrapper, createTestQueryClient } from '@/test-utils/queryWrapper';
import { reactToMovie, removeMovieReaction } from '@/features/events/api/eventMoviesApi';
import {
  useMovieReactions,
  type MovieReactionsInput,
} from '@/features/events/hooks/useMovieReactions';

vi.mock('@/features/events/api/eventMoviesApi', () => ({
  reactToMovie: vi.fn(),
  removeMovieReaction: vi.fn(),
}));

const film: MovieData = {
  id: 'm1',
  eventId: 'e1',
  participantId: 'p-alice',
  tmdbId: 1,
  title: 'Dune',
  year: '2024',
  posterPath: null,
  proposerPseudo: 'Alice',
  score: 0,
  up: 0,
  down: 0,
  reactions: [{ reaction: 'fire', count: 1, pseudos: ['Léa'], mine: false }],
};

const refresh = vi.fn();
let client: QueryClient;
const listKey = queryKeys.movies.listFor('soiree', 'p-me');

function render(overrides: Partial<MovieReactionsInput> = {}) {
  function wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return (
      <QueryClientWrapper client={client}>
        <LocaleProvider>{children}</LocaleProvider>
      </QueryClientWrapper>
    );
  }
  return renderHook(
    () =>
      useMovieReactions({
        slug: 'soiree',
        movieId: 'm1',
        reactions: client.getQueryData<MovieData[]>(listKey)?.[0]?.reactions,
        participantId: 'p-me',
        participantPseudo: 'Moi',
        refresh,
        ...overrides,
      }),
    { wrapper }
  );
}

function cachedReactions() {
  return client.getQueryData<MovieData[]>(listKey)?.[0]?.reactions;
}

beforeEach(() => {
  vi.mocked(reactToMovie).mockReset();
  vi.mocked(removeMovieReaction).mockReset();
  refresh.mockReset();
  client = createTestQueryClient();
  client.setQueryData(listKey, [film]);
});

describe('useMovieReactions', () => {
  it('shows my reaction at once, saves it, then refreshes the night', async () => {
    let resolve: () => void = () => undefined;
    vi.mocked(reactToMovie).mockReturnValue(new Promise<void>((r) => (resolve = r)));
    const { result } = render();

    act(() => void result.current.toggle('fire'));

    expect(cachedReactions()).toEqual([
      { reaction: 'fire', count: 2, pseudos: ['Léa', 'Moi'], mine: true },
    ]);
    expect(reactToMovie).toHaveBeenCalledWith('soiree', 'm1', 'p-me', 'fire');
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => resolve());
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('takes my reaction back with a delete', async () => {
    client.setQueryData(listKey, [
      { ...film, reactions: [{ reaction: 'love', count: 1, pseudos: ['Moi'], mine: true }] },
    ]);
    vi.mocked(removeMovieReaction).mockResolvedValue();
    const { result } = render();

    await act(() => result.current.toggle('love'));

    expect(removeMovieReaction).toHaveBeenCalledWith('soiree', 'm1', 'p-me', 'love');
    expect(cachedReactions()).toEqual([]);
  });

  it('puts the reactions back and reports the failure when the save fails', async () => {
    vi.mocked(reactToMovie).mockRejectedValue(new ApiError('offline', { code: 0 }));
    const { result } = render();

    await act(() => result.current.toggle('love'));

    expect(cachedReactions()).toEqual(film.reactions);
    expect(result.current.failed).toBe(true);
  });

  it('leaves the night as the server sent it when a refresh lands before the save fails', async () => {
    let reject: (error: unknown) => void = () => undefined;
    vi.mocked(reactToMovie).mockReturnValue(new Promise<void>((_, r) => (reject = r)));
    const { result } = render();

    act(() => void result.current.toggle('love'));
    act(() => client.setQueryData(listKey, [film]));
    await act(async () => reject(new ApiError('offline', { code: 0 })));

    expect(cachedReactions()).toEqual(film.reactions);
    expect(result.current.failed).toBe(true);
  });

  it('retries the failed reaction', async () => {
    vi.mocked(reactToMovie)
      .mockRejectedValueOnce(new ApiError('offline', { code: 0 }))
      .mockResolvedValue();
    const { result } = render();
    await act(() => result.current.toggle('love'));

    await act(() => result.current.retry());

    expect(reactToMovie).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(result.current.failed).toBe(false));
    expect(cachedReactions()?.map((r) => r.reaction)).toEqual(['love', 'fire']);
  });

  it('ignores a second tap on a reaction still being saved', async () => {
    vi.mocked(reactToMovie).mockReturnValue(new Promise<void>(() => undefined));
    const { result } = render();

    act(() => {
      void result.current.toggle('fire');
      void result.current.toggle('fire');
    });

    expect(reactToMovie).toHaveBeenCalledOnce();
  });

  it('does nothing without a participation', async () => {
    const { result } = render({ participantId: null, participantPseudo: null });

    await act(() => result.current.toggle('fire'));

    expect(reactToMovie).not.toHaveBeenCalled();
    expect(cachedReactions()).toEqual(film.reactions);
  });
});
