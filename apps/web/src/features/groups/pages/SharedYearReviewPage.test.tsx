import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { renderYearReviewImage } from '@/features/groups/yearReview/yearReviewCanvas';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { groupYearReview } from '@/test-utils/yearReview';
import SharedYearReviewPage from './SharedYearReviewPage';

vi.mock('@/features/groups/yearReview/yearReviewCanvas', () => ({
  renderYearReviewImage: vi.fn(),
}));

const SHARED_URL = `${TEST_API_V1}/year-reviews/bilan-slug`;

function renderPage() {
  render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/b/bilan-slug']}>
        <Routes>
          <Route path="/b/:slug" element={<SharedYearReviewPage />} />
          <Route path="/" element={<h1>Accueil</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('SharedYearReviewPage', () => {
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

  it('invites a visitor to sign up on the last card', async () => {
    const user = userEvent.setup();
    server.use(
      authMeGuestHandler,
      http.get(SHARED_URL, () =>
        apiJson<'GroupYearReviewResponse'>(groupYearReview({ shareSlug: 'bilan-slug' }))
      )
    );

    renderPage();

    expect(await screen.findByText('Carte 1 sur 7')).toBeInTheDocument();
    expect(screen.queryByText('Vous aussi, faites vos soirées ciné entre amis')).toBeNull();
    for (let card = 1; card < 7; card += 1) await user.keyboard('{ArrowRight}');

    expect(screen.getByText('Vous aussi, faites vos soirées ciné entre amis')).toBeInTheDocument();
  });

  it('lets a visitor share the link without stopping it', async () => {
    const user = userEvent.setup();
    server.use(
      authMeGuestHandler,
      http.get(SHARED_URL, () =>
        apiJson<'GroupYearReviewResponse'>(groupYearReview({ shareSlug: 'bilan-slug' }))
      )
    );

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Partager' }));
    const dialog = await screen.findByRole('dialog', { name: 'Partager le bilan' });
    expect(within(dialog).getByText(/\/b\/bilan-slug$/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Ne plus partager' })).toBeNull();
  });

  it('says when the link no longer works', async () => {
    server.use(
      authMeGuestHandler,
      http.get(SHARED_URL, () => apiErrorJson(404, 'year_review_not_found'))
    );

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Ce bilan n’est plus partagé' })
    ).toBeInTheDocument();
  });
});
