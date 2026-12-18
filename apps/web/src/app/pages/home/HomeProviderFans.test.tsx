import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { delay, http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import HomeProviderFans from './HomeProviderFans';
import type { ProviderFansRowPlan } from './homeFeedPlan';

const plan: ProviderFansRowPlan = {
  kind: 'providerFans',
  key: 'provider-fans',
  heading: () => 'En streaming',
  filters: {},
};

function renderFans() {
  render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeProviderFans plan={plan} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('HomeProviderFans', () => {
  it('keeps the place of the row while the platforms load', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase`, async () => {
        await delay('infinite');
        return new Response(null);
      })
    );
    renderFans();

    expect(await screen.findByRole('heading', { name: 'En streaming' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('opens the home filtered on a platform from its fan', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase`, () =>
        apiJson<'MovieShowcaseListResponse'>({
          section: 'provider',
          theme: null,
          items: [1, 2, 3, 4].map((id) =>
            buildShowcaseItem({ id, title: `Film ${id}`, posterPath: `/p${id}.jpg` })
          ),
          disclaimer: '',
          tmdbAttributionUrl: '',
        })
      )
    );
    renderFans();

    expect(await screen.findByRole('link', { name: /Netflix/ })).toHaveAttribute(
      'href',
      '/?plateforme=netflix'
    );
    expect(screen.getByText('Netflix')).toHaveClass('visually-hidden');
  });
});
