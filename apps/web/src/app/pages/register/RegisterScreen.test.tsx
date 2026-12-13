import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { buildShowcaseItem, requestedShowcaseSection } from '@/test-utils/titleItems';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import RegisterScreen from './RegisterScreen';

const showcaseHandler = http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) =>
  apiJson<'MovieShowcaseListResponse'>({
    section: requestedShowcaseSection(request),
    theme: null,
    items: [1, 2, 3].map((id) =>
      buildShowcaseItem({ id, title: `Film ${id}`, posterPath: `/poster-${id}.jpg` })
    ),
    disclaimer: 'TMDB',
    tmdbAttributionUrl: 'https://www.themoviedb.org/',
  })
);

describe('RegisterScreen', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback();
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', () => undefined);
  });
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
  });
  afterAll(() => server.close());

  it('lays the sign-up form over a wall of trending posters', async () => {
    server.use(authMeGuestHandler, showcaseHandler);
    const { container } = render(
      <AppTestProviders>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterScreen />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(await screen.findByRole('heading', { name: 'Inscription' })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(container.querySelector('[aria-hidden="true"] img[src*="poster-1"]')).not.toBeNull()
    );
  });
});
