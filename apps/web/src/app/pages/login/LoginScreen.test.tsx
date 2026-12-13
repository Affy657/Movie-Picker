import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { buildShowcaseItem, requestedShowcaseSection } from '@/test-utils/titleItems';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import LoginScreen from './LoginScreen';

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

function renderLoginScreen(path: string) {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('LoginScreen', () => {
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

  it.each([
    ['the sign-in form', '/login', 'Connexion'],
    ['the verification code step', '/login?twoFactor=required', 'Code de vérification'],
  ])('lays %s over a wall of trending posters', async (_step, path, title) => {
    server.use(authMeGuestHandler, showcaseHandler);
    const { container } = renderLoginScreen(path);

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(container.querySelector('[aria-hidden="true"] img[src*="poster-1"]')).not.toBeNull()
    );
  });
});
