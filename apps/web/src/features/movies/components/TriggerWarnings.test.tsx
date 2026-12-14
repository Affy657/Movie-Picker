import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import type { TriggerWarning } from '@/features/movies/utils/triggerWarnings';
import TriggerWarnings from './TriggerWarnings';

const warningsOf = (tmdbId: number, mediaType: string, warnings: TriggerWarning[]) =>
  http.get(`${TEST_API_V1}/movies/tmdb/${tmdbId}/trigger-warnings`, ({ request }) =>
    new URL(request.url).searchParams.get('mediaType') === mediaType
      ? apiJson<'TriggerWarningsResponse'>({ warnings })
      : apiJson<'TriggerWarningsResponse'>({ warnings: [] })
  );

const visitor = http.get(`${TEST_API_V1}/auth/me`, () => apiErrorJson(401, 'UNAUTHORIZED'));

const memberHiding = (hidden: TriggerWarning[]) =>
  http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({ userId: 'u1', hiddenTriggerWarnings: hidden })
    )
  );

function renderWarnings(mediaType: 'movie' | 'tv' = 'movie') {
  return render(
    <AppTestProviders>
      <TriggerWarnings tmdbId={22660} mediaType={mediaType} />
    </AppTestProviders>
  );
}

describe('TriggerWarnings', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('shows each warning and credits the source with a link', async () => {
    server.use(visitor, warningsOf(22660, 'movie', ['animalDeath', 'flashingLights']));

    renderWarnings();

    const list = await screen.findByRole('list', { name: 'Trigger warnings' });
    expect(list).toHaveTextContent('Mort d’un animal');
    expect(list).toHaveTextContent('Lumières clignotantes');
    const credit = screen.getByRole('link', { name: 'Source\u00a0: DoesTheDogDie.com' });
    expect(credit).toHaveAttribute('href', 'https://www.doesthedogdie.com');
    expect(credit).toHaveAttribute('target', '_blank');
  });

  it('asks for the series when the title is a series', async () => {
    server.use(visitor, warningsOf(22660, 'tv', ['selfHarm']));

    renderWarnings('tv');

    expect(await screen.findByText('Automutilation')).toBeInTheDocument();
  });

  it('shows nothing, not even the credit, when the title has no warning', async () => {
    let asked = false;
    server.use(
      visitor,
      http.get(`${TEST_API_V1}/movies/tmdb/22660/trigger-warnings`, () => {
        asked = true;
        return apiJson<'TriggerWarningsResponse'>({ warnings: [] });
      })
    );

    const { container } = renderWarnings();

    await waitFor(() => expect(asked).toBe(true));
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing when the warnings cannot be read', async () => {
    let asked = false;
    server.use(
      visitor,
      http.get(`${TEST_API_V1}/movies/tmdb/22660/trigger-warnings`, () => {
        asked = true;
        return apiErrorJson(500, 'INTERNAL');
      })
    );

    const { container } = renderWarnings();

    await waitFor(() => expect(asked).toBe(true));
    expect(container).toBeEmptyDOMElement();
  });

  it('leaves out the types the member hid', async () => {
    server.use(
      memberHiding(['animalDeath']),
      warningsOf(22660, 'movie', ['animalDeath', 'suicide'])
    );

    renderWarnings();

    expect(await screen.findByText('Suicide')).toBeInTheDocument();
    expect(screen.queryByText('Mort d’un animal')).not.toBeInTheDocument();
  });

  it('shows nothing when the member hid every warning of the title', async () => {
    let asked = false;
    server.use(
      memberHiding(['animalDeath']),
      http.get(`${TEST_API_V1}/movies/tmdb/22660/trigger-warnings`, () => {
        asked = true;
        return apiJson<'TriggerWarningsResponse'>({ warnings: ['animalDeath'] });
      })
    );

    const { container } = renderWarnings();

    await waitFor(() => expect(asked).toBe(true));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
