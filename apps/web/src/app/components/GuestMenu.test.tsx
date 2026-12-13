import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import GuestMenu from '@/app/components/GuestMenu';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { rememberGuestReturnToken, storedGuestReturnToken } from '@/shared/utils/guestReturnLink';

const logoutCalls: string[] = [];
const server = setupServer(
  http.post(`${TEST_API_V1}/auth/logout`, () => {
    logoutCalls.push('logout');
    return new HttpResponse(null, { status: 204 });
  })
);

function renderMenu() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/e/soiree']}>
        <GuestMenu guest={{ userId: 'g1', displayName: 'Hugo' }} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('GuestMenu', () => {
  beforeAll(() => server.listen());
  beforeEach(() => {
    localStorage.clear();
    logoutCalls.length = 0;
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('says who I am in the night and offers the account, the return link and signing in', async () => {
    const user = userEvent.setup();
    rememberGuestReturnToken('tok_1');
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Votre place d’invité' }));

    expect(screen.getByText('Hugo')).toBeInTheDocument();
    expect(screen.getByText('Invité, sans compte')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      `/register?returnTo=${encodeURIComponent('/e/soiree')}`
    );
    expect(
      screen.getByRole('menuitem', { name: 'Copier mon lien pour revenir' })
    ).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Se connecter' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/e/soiree')}`
    );
  });

  it('hides the return link it does not have', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Votre place d’invité' }));

    expect(screen.queryByRole('menuitem', { name: 'Copier mon lien pour revenir' })).toBeNull();
  });

  it('leaves the night on this device only after confirming, and forgets the return link', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function showModal(
      this: HTMLDialogElement
    ) {
      this.setAttribute('open', '');
    });
    rememberGuestReturnToken('tok_1');
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Votre place d’invité' }));
    await user.click(screen.getByRole('menuitem', { name: 'Quitter la soirée sur cet appareil' }));
    expect(logoutCalls).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Quitter' }));

    await waitFor(() => expect(logoutCalls).toHaveLength(1));
    await waitFor(() => expect(storedGuestReturnToken()).toBeNull());
  });
});
