import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http, HttpResponse } from 'msw';
import publishedContractSource from '../../../public/openapi-v1.json?raw';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_BASE } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { APP_VERSION } from '@/shared/appVersion';
import { ROUTES } from '@/app/routes';
import ApiDocsPage from '@/app/pages/ApiDocsPage';

const servesTheContract = () =>
  http.get(
    '*/openapi-v1.json',
    () =>
      new HttpResponse(publishedContractSource, { headers: { 'Content-Type': 'application/json' } })
  );

function renderPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[ROUTES.apiDocs]}>
        <ApiDocsPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function routeName(route: string): RegExp {
  return new RegExp(`^${route.replaceAll(/[{}/]/g, String.raw`\$&`)} `);
}

async function openRoute(user: ReturnType<typeof userEvent.setup>, route: string) {
  const row = await screen.findByRole('button', { name: routeName(route) });
  await user.click(row);
  return row;
}

describe('ApiDocsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('presents the API in English with its version, base address and contract download', async () => {
    server.use(servesTheContract());
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Movie Picker API' })).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`version ${APP_VERSION.replaceAll('.', '\\.')}`))
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'OpenAPI contract (JSON)' })).toHaveAttribute(
      'href',
      '/openapi-v1.json'
    );
    expect(screen.getByText(`${TEST_API_BASE}/api/v1`)).toBeInTheDocument();
    expect(screen.getByText('moviepicker_auth')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Engineering dossier/ })).toHaveAttribute(
      'href',
      ROUTES.tech
    );
    expect(screen.getByRole('heading', { level: 1 }).closest('[lang]')).toHaveAttribute(
      'lang',
      'en'
    );
  });

  it('lists the routes of the selected group, with their summary and access', async () => {
    server.use(servesTheContract());
    const user = userEvent.setup();
    renderPage();

    const groups = await screen.findByRole('navigation', { name: 'Route groups' });
    expect(within(groups).getByRole('button', { name: /Movie nights/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Movie nights' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^POST \/events Create a movie night Session$/ })
    ).toBeInTheDocument();

    await user.click(within(groups).getByRole('button', { name: /Movie catalog/ }));

    expect(screen.getByRole('heading', { level: 2, name: 'Movie catalog' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /^GET \/movies\/search Search movies and series by title and filters Public$/,
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^POST \/events Create a movie night/ })
    ).not.toBeInTheDocument();
  });

  it('searches every group and says when nothing matches', async () => {
    server.use(servesTheContract());
    const user = userEvent.setup();
    renderPage();

    const search = await screen.findByRole('searchbox', { name: 'Search' });
    await user.type(search, 'passkey');

    expect(screen.getByRole('heading', { level: 2, name: 'Results' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /^POST \/auth\/me\/passkeys Add a passkey to the account/,
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^POST \/events Create a movie night/ })
    ).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zzz-nothing');

    expect(screen.getByText('No route matches “zzz-nothing”.')).toBeInTheDocument();
  });

  it('opens a route on its parameters, responses, schema and curl example', async () => {
    server.use(servesTheContract());
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Movie catalog/ }));

    const row = await openRoute(user, 'GET /movies/search');

    expect(row).toHaveAttribute('aria-expanded', 'true');
    const detail = screen.getByRole('region', { name: /\/movies\/search/ });
    expect(within(detail).getByRole('heading', { name: 'Query parameters' })).toBeInTheDocument();
    expect(within(detail).getByRole('cell', { name: 'includeSeries' })).toBeInTheDocument();
    expect(within(detail).getByRole('tab', { name: '200' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(within(detail).getByText('MovieSearchListResponse')).toBeInTheDocument();
    expect(within(detail).getByText('watchProvidersRegion')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: 'Show MovieSearchItemResponse' }));
    expect(within(detail).getByText('tmdbWatchPageUrl')).toBeInTheDocument();

    expect(
      within(detail).getByText(`curl "${TEST_API_BASE}/api/v1/movies/search"`)
    ).toBeInTheDocument();

    await user.click(within(detail).getByRole('tab', { name: '429' }));
    expect(within(detail).getByText('ApiErrorResponse')).toBeInTheDocument();
  });

  it('tries a public read without cookies and shows the answer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    let query: string | null = null;
    server.use(
      servesTheContract(),
      http.get(`${TEST_API_BASE}/api/v1/movies/search`, ({ request }) => {
        query = new URL(request.url).searchParams.get('q');
        return apiJson<'MovieSearchListResponse'>({
          items: [],
          watchProvidersRegion: 'FR',
          disclaimer: 'TMDB',
          tmdbAttributionUrl: 'https://www.themoviedb.org',
        });
      })
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Movie catalog/ }));
    await openRoute(user, 'GET /movies/search');
    const detail = screen.getByRole('region', { name: /\/movies\/search/ });

    await user.type(within(detail).getByRole('textbox', { name: 'q' }), 'dune');
    await user.click(within(detail).getByRole('button', { name: 'Send' }));

    expect(await within(detail).findByText(/^\d+ ms$/)).toBeInTheDocument();
    expect(within(detail).getAllByText('200')).toHaveLength(2);
    expect(within(detail).getByText(/"watchProvidersRegion": "FR"/)).toBeInTheDocument();
    expect(query).toBe('dune');
    expect(fetchSpy).toHaveBeenCalledWith(
      `${TEST_API_BASE}/api/v1/movies/search?q=dune`,
      expect.objectContaining({ credentials: 'omit' })
    );
  });

  it('offers no trial on a route that needs a session', async () => {
    server.use(servesTheContract());
    const user = userEvent.setup();
    renderPage();

    await openRoute(user, 'POST /events');
    const detail = screen.getByRole('region', { name: /\/events/ });

    expect(within(detail).queryByRole('button', { name: 'Send' })).not.toBeInTheDocument();
    expect(within(detail).getByText(/-b "moviepicker_auth=<session>"/)).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { name: 'Request body' })).toBeInTheDocument();
  });

  it('offers to retry when the contract does not load', async () => {
    server.use(http.get('*/openapi-v1.json', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByText('The OpenAPI contract could not be loaded.')
    ).toBeInTheDocument();

    server.use(servesTheContract());
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('navigation', { name: 'Route groups' })).toBeInTheDocument();
  });
});
