import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http, HttpResponse } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import AccountIdentityHeader from '@/app/pages/account/AccountIdentityHeader';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import { server } from '@/mocks/server';

const PHOTO_ID = 'photo:0123456789abcdef0123456789abcdef';

const user = buildUserProfile({ avatarPhotoId: PHOTO_ID });

describe('AccountIdentityHeader', () => {
  const patches: unknown[] = [];

  afterEach(() => {
    patches.length = 0;
  });

  function renderHeader({ saveFails = false } = {}) {
    server.use(
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        patches.push(await request.json());
        return saveFails
          ? new HttpResponse(null, { status: 503 })
          : apiJson<'UserProfileResponse'>(user);
      })
    );
    render(
      <AppTestProviders>
        <MemoryRouter>
          <AccountIdentityHeader user={user} />
        </MemoryRouter>
      </AppTestProviders>
    );
  }

  it('choosing a character sends the character', async () => {
    renderHeader();
    await userEvent.click(screen.getByRole('button', { name: 'Avatar' }));

    await userEvent.click(screen.getByRole('radio', { name: 'Le pirate, Aventure' }));

    await waitFor(() => expect(patches).toEqual([{ avatarId: 'pirate' }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('choosing the kept photo asks to use it again', async () => {
    renderHeader();
    await userEvent.click(screen.getByRole('button', { name: 'Avatar' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Ma photo' }));

    await userEvent.click(screen.getByRole('radio', { name: 'Utiliser ma photo' }));

    await waitFor(() => expect(patches).toEqual([{ useAvatarPhoto: true }]));
  });

  it('keeps the dialog open with an alert when the avatar cannot be saved', async () => {
    renderHeader({ saveFails: true });
    await userEvent.click(screen.getByRole('button', { name: 'Avatar' }));

    await userEvent.click(screen.getByRole('radio', { name: 'Le chat, Animaux' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'L’avatar n’a pas pu être enregistré. Vérifiez votre connexion, puis réessayez.'
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
