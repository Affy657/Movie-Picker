import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import GuestReturnLinkSync from '@/app/components/GuestReturnLinkSync';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { captureGuestReturnToken, storedGuestReturnToken } from '@/shared/utils/guestReturnLink';

const resumed: unknown[] = [];
const server = setupServer(
  http.post(`${TEST_API_V1}/auth/guest/resume`, async ({ request }) => {
    resumed.push(await request.json());
    return apiJson<'GuestResumeResponse'>({ displayName: 'Hugo' });
  })
);

function openWithLink(token: string) {
  captureGuestReturnToken(
    { pathname: '/e/soiree', search: '', hash: `#revenir=${token}` },
    () => undefined
  );
  render(
    <AppTestProviders>
      <MemoryRouter>
        <GuestReturnLinkSync />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('GuestReturnLinkSync', () => {
  beforeAll(() => server.listen());
  beforeEach(() => {
    localStorage.clear();
    resumed.length = 0;
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('takes back the place of the return link the page was opened with', async () => {
    openWithLink('tok_1');

    await waitFor(() => expect(resumed).toEqual([{ token: 'tok_1' }]));
    await waitFor(() => expect(storedGuestReturnToken()).toBe('tok_1'));
  });

  it('says so when the link no longer works', async () => {
    server.use(
      http.post(`${TEST_API_V1}/auth/guest/resume`, () => apiErrorJson(400, 'guest_link_invalid'))
    );

    openWithLink('tok_old');

    expect(await screen.findByText('Ce lien pour revenir ne marche plus.')).toBeInTheDocument();
    expect(storedGuestReturnToken()).toBeNull();
  });
});
