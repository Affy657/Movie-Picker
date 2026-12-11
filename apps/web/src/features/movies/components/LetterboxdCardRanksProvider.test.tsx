import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { authMeGuestHandler, createSavedListsHandlers, TEST_API_V1 } from '@/mocks/handlers';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { letterboxdTop, letterboxdTopItem } from '@/test-utils/letterboxdTop';
import { buildUserProfile } from '@/test-utils/userProfile';
import { useLetterboxdCardRank } from '@/features/movies/hooks/useLetterboxdTop';
import LetterboxdCardRanksProvider from './LetterboxdCardRanksProvider';

let topReads = 0;

const topHandler = http.get(`${TEST_API_V1}/movies/letterboxd-top`, () => {
  topReads += 1;
  return apiJson<'LetterboxdTopResponse'>(letterboxdTop([letterboxdTopItem(3, 389)]));
});

const memberHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u1', displayName: 'Alice' }))
);

function savedTop(showsRanksOnCards: boolean) {
  return createSavedListsHandlers([
    {
      id: 'top',
      sourceType: 'letterboxdTop',
      sourceId: 'top-500',
      name: 'Top 500 Letterboxd',
      showsRanksOnCards,
    },
  ]);
}

function Rank({ tmdbId }: Readonly<{ tmdbId: number }>) {
  const rank = useLetterboxdCardRank({ tmdbId, mediaType: 'movie' });
  return <output>{rank === null ? 'none' : `rank ${rank}`}</output>;
}

function renderRank() {
  render(
    <AppTestProviders client={createTestQueryClient()}>
      <LetterboxdCardRanksProvider>
        <Rank tmdbId={389} />
      </LetterboxdCardRanksProvider>
    </AppTestProviders>
  );
}

describe('LetterboxdCardRanksProvider', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
  afterEach(() => {
    server.resetHandlers();
    topReads = 0;
  });
  afterAll(() => server.close());

  it('gives the cards the places of the top once the member saved it with ranks on', async () => {
    server.use(memberHandler, topHandler, ...savedTop(true));
    renderRank();

    expect(await screen.findByText('rank 3')).toBeInTheDocument();
  });

  it('gives no place, and does not read the top, when the member turned ranks off', async () => {
    server.use(memberHandler, topHandler, ...savedTop(false));
    renderRank();

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByText('none')).toBeInTheDocument();
    expect(topReads).toBe(0);
  });

  it('gives no place to a visitor', async () => {
    server.use(authMeGuestHandler, topHandler);
    renderRank();

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByText('none')).toBeInTheDocument();
    expect(topReads).toBe(0);
  });
});
