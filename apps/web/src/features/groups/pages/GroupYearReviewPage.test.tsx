import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { renderYearReviewImage } from '@/features/groups/yearReview/yearReviewCanvas';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { groupYearReview } from '@/test-utils/yearReview';
import GroupYearReviewPage from './GroupYearReviewPage';

vi.mock('@/features/groups/yearReview/yearReviewCanvas', () => ({
  renderYearReviewImage: vi.fn(),
}));

const REVIEW_URL = `${TEST_API_V1}/groups/g1/year-reviews/2026`;
const SHARE_URL = `${REVIEW_URL}/share`;

const signedIn = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'lea', displayName: 'Léa' }))
);

function renderPage(path = '/groupes/g1/bilan/2026') {
  render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/groupes/:groupId/bilan/:year" element={<GroupYearReviewPage />} />
          <Route path="/groupes/:groupId" element={<h1>Page du groupe</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('GroupYearReviewPage', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    vi.mocked(renderYearReviewImage).mockResolvedValue(new Blob(['jpg'], { type: 'image/jpeg' }));
    URL.createObjectURL = vi.fn(() => 'blob:card');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
  });
  afterAll(() => server.close());

  it('creates the link on the first share and lets a member stop sharing', async () => {
    const user = userEvent.setup();
    const shared: string[] = [];
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'GroupYearReviewResponse'>(groupYearReview())),
      http.post(SHARE_URL, () => {
        shared.push('share');
        return apiJson<'YearReviewShareResponse'>({ slug: 'bilan-slug' });
      }),
      http.delete(SHARE_URL, () => {
        shared.push('stop');
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Partager' }));
    const dialog = await screen.findByRole('dialog', { name: 'Partager le bilan' });
    expect(within(dialog).getByText(/\/b\/bilan-slug$/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Ne plus partager' }));

    expect(shared).toEqual(['share', 'stop']);
    expect(screen.queryByRole('dialog', { name: 'Partager le bilan' })).not.toBeInTheDocument();
  });

  it('shares the story card without a download button', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('navigator', {
      ...globalThis.navigator,
      share: vi.fn().mockResolvedValue(undefined),
      canShare: () => true,
    });
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'GroupYearReviewResponse'>(groupYearReview())),
      http.post(SHARE_URL, () => apiJson<'YearReviewShareResponse'>({ slug: 'bilan-slug' }))
    );

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Partager' }));
    const dialog = await screen.findByRole('dialog', { name: 'Partager le bilan' });
    await user.click(within(dialog).getByRole('button', { name: 'Story' }));

    expect(await within(dialog).findByRole('button', { name: 'Partager' })).toBeEnabled();
    expect(
      within(dialog).queryByRole('button', { name: 'Télécharger l’image' })
    ).not.toBeInTheDocument();
  });

  it('closes on the page of the group', async () => {
    const user = userEvent.setup();
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'GroupYearReviewResponse'>(groupYearReview()))
    );

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Fermer le bilan' }));
    expect(screen.getByRole('heading', { name: 'Page du groupe' })).toBeInTheDocument();
  });

  it('announces the opening date before December', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiErrorJson(404, 'year_review_not_found'))
    );

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Le bilan 2026 arrive le 1er décembre' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour au groupe' })).toHaveAttribute(
      'href',
      '/groupes/g1'
    );
  });

  it('says when the group has not seen a film this year', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () =>
        apiJson<'GroupYearReviewResponse'>(
          groupYearReview({ filmCount: 0, nightCount: 0, films: [], best: null, worst: null })
        )
      )
    );

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Pas encore de film vu ensemble en 2026' })
    ).toBeInTheDocument();
  });

  it('does not ask the server for a year that is not one', async () => {
    server.use(signedIn);

    renderPage('/groupes/g1/bilan/abc');

    expect(await screen.findByRole('link', { name: 'Retour au groupe' })).toBeInTheDocument();
  });
});
