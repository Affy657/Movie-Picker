import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { renderYearReviewImage } from '@/features/groups/yearReview/yearReviewCanvas';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { personalYearReview } from '@/test-utils/yearReview';
import { useYearReviewOpened } from '@/features/groups/yearReview/yearReviewOpened';
import PersonalYearReviewPage from './PersonalYearReviewPage';

vi.mock('@/features/groups/yearReview/yearReviewCanvas', () => ({
  renderYearReviewImage: vi.fn(),
}));

const REVIEW_URL = `${TEST_API_V1}/users/me/year-reviews/2026`;

const signedIn = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'lea', displayName: 'Léa' }))
);

function renderPage(path = '/bilan/2026') {
  render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/bilan/:year" element={<PersonalYearReviewPage />} />
          <Route path="/" element={<h1>Accueil</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('PersonalYearReviewPage', () => {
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
    localStorage.clear();
  });
  afterAll(() => server.close());

  it('opens the story of the member on the cover without a download button', async () => {
    const user = userEvent.setup();
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'PersonalYearReviewResponse'>(personalYearReview()))
    );

    renderPage();

    expect(await screen.findByRole('region', { name: 'Mon bilan 2026' })).toBeInTheDocument();
    const card = await screen.findByRole('img');
    expect(card).toHaveAccessibleName(expect.stringContaining('Léa, 2026. 2026. Léa'));
    expect(await screen.findByRole('button', { name: 'Fermer le bilan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Télécharger l’image' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fermer le bilan' }));

    expect(await screen.findByRole('heading', { name: 'Accueil' })).toBeInTheDocument();
  });

  it('shares the card shown where the device can share an image', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...globalThis.navigator, share, canShare: () => true });
    const user = userEvent.setup();
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'PersonalYearReviewResponse'>(personalYearReview()))
    );

    renderPage();

    const shareButton = await screen.findByRole('button', { name: 'Partager' });
    await user.click(shareButton);

    expect(share).toHaveBeenCalledWith({ files: [expect.any(File)] });
    expect(screen.queryByRole('button', { name: 'Télécharger l’image' })).not.toBeInTheDocument();
  });

  it('marks the review of the year as opened once its cards show', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiJson<'PersonalYearReviewResponse'>(personalYearReview()))
    );

    renderPage();

    await screen.findByRole('region', { name: 'Mon bilan 2026' });
    expect(renderHook(() => useYearReviewOpened(2026)).result.current).toBe(true);
  });

  it('leaves the review unopened when there is no movie night yet', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () =>
        apiJson<'PersonalYearReviewResponse'>(
          personalYearReview({ nightCount: 0, filmCount: 0, films: [], best: null, worst: null })
        )
      )
    );

    renderPage();

    await screen.findByRole('heading', { name: 'Pas encore de soirée en 2026' });
    expect(renderHook(() => useYearReviewOpened(2026)).result.current).toBe(false);
  });

  it('says when the review opens before December', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () => apiErrorJson(404, 'year_review_not_found'))
    );

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Le bilan 2026 arrive le 1er décembre' })
    ).toBeInTheDocument();
    expect(screen.getByText('Le bilan se remplit à chaque soirée.')).toBeInTheDocument();
  });

  it('says there is no movie night yet rather than showing empty cards', async () => {
    server.use(
      signedIn,
      http.get(REVIEW_URL, () =>
        apiJson<'PersonalYearReviewResponse'>(
          personalYearReview({ nightCount: 0, filmCount: 0, films: [], best: null, worst: null })
        )
      )
    );

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Pas encore de soirée en 2026' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à l’accueil' })).toHaveAttribute('href', '/');
  });
});
