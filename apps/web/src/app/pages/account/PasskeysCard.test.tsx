import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import AccountPage from '@/app/pages/account/AccountPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { buildPasskey } from '@/test-utils/passkey';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  PASSKEY_CREATION_OPTIONS,
  fakeAttestation,
  installFakeWebAuthn,
  type FakeWebAuthn,
} from '@/test-utils/fakeWebAuthn';
import { TEST_API_V1, activeSessionsHandler } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { passkeysHere, rememberPasskeyHere } from '@/features/auth/passkeys/passkeysHere';
import type { Passkey } from '@/features/auth/api/passkeysApi';
import type { UserProfile } from '@/features/auth/types';

const PASSKEYS_URL = `${TEST_API_V1}/auth/me/passkeys`;

const MAC = buildPasskey({
  id: 'pk-mac',
  authenticator: 'iCloudKeychain',
  createdAt: '2026-11-03T10:00:00Z',
});

const FIREFOX = buildPasskey({
  id: 'pk-firefox',
  browser: 'Firefox',
  operatingSystem: 'Windows',
  createdAt: '2026-10-12T10:00:00Z',
});

function renderSecurity() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/settings/securite']}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
          <Route path="/login" element={<h1>Connexion test</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function signedIn(overrides: Partial<UserProfile> = {}) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({ emailVerifiedAt: '2026-11-25T09:00:00Z', ...overrides })
    )
  );
}

function listing(...items: Passkey[]) {
  return http.get(PASSKEYS_URL, () => apiJson<'PasskeyListResponse'>({ items }));
}

async function passkeysCard() {
  const title = await screen.findByText('Passkeys');
  const card = title.closest('section');
  if (!card) throw new Error('passkeys card not found');
  return card;
}

describe('Passkeys in Connexion et sécurité', () => {
  const server = setupServer(activeSessionsHandler());
  let webAuthn: FakeWebAuthn;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    webAuthn = installFakeWebAuthn();
    stubMatchMedia(false);
  });
  afterEach(() => {
    server.resetHandlers();
    webAuthn.restore();
    clearSessionHint();
    localStorage.clear();
  });
  afterAll(() => server.close());

  it('lists the passkeys and marks the one kept on this device', async () => {
    rememberPasskeyHere('pk-mac');
    server.use(signedIn(), listing(MAC, FIREFOX));

    renderSecurity();
    const card = await passkeysCard();

    expect(await within(card).findByText('Trousseau iCloud')).toBeInTheDocument();
    expect(within(card).getByText('Sur cet appareil')).toBeInTheDocument();
    expect(within(card).getByText('Passkey Firefox sur Windows')).toBeInTheDocument();
    expect(
      within(card).getByText('Ajoutée au compte le 12 oct. 2026, jamais utilisée pour se connecter')
    ).toBeInTheDocument();
    expect(
      within(card).getByRole('button', { name: 'Supprimer Trousseau iCloud' })
    ).toBeInTheDocument();
  });

  it('adds a passkey made by the browser and says so', async () => {
    let items: Passkey[] = [];
    server.use(
      signedIn(),
      http.get(PASSKEYS_URL, () => apiJson<'PasskeyListResponse'>({ items })),
      http.post(`${PASSKEYS_URL}/options`, () =>
        apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_CREATION_OPTIONS, token: 'reg' })
      ),
      http.post(PASSKEYS_URL, () => {
        items = [MAC];
        return apiJson<'PasskeyResponse'>(MAC, { status: 201 });
      })
    );
    webAuthn.create.mockResolvedValue(fakeAttestation());
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    expect(await within(card).findByText('Aucune passkey pour l’instant.')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Ajouter une passkey' }));

    expect(await within(card).findByText('Passkey ajoutée.')).toBeInTheDocument();
    expect(within(card).getByText('Trousseau iCloud')).toBeInTheDocument();
    expect(passkeysHere().has('pk-mac')).toBe(true);
  });

  it('asks for the password when the last sign-in is too old, then adds the passkey', async () => {
    const sent: unknown[] = [];
    server.use(
      signedIn(),
      listing(),
      http.post(`${PASSKEYS_URL}/options`, async ({ request }) => {
        const body = await request.json();
        sent.push(body);
        return (body as { currentPassword?: string }).currentPassword
          ? apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_CREATION_OPTIONS, token: 'reg' })
          : apiErrorJson(400, 'current_password_incorrect');
      }),
      http.post(PASSKEYS_URL, () => apiJson<'PasskeyResponse'>(MAC, { status: 201 }))
    );
    webAuthn.create.mockResolvedValue(fakeAttestation());
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(await within(card).findByRole('button', { name: 'Ajouter une passkey' }));
    await user.type(await within(card).findByLabelText('Mot de passe actuel'), 'abcd1234');
    await user.click(within(card).getByRole('button', { name: 'Continuer' }));

    expect(await within(card).findByText('Passkey ajoutée.')).toBeInTheDocument();
    expect(sent).toEqual([{}, { currentPassword: 'abcd1234' }]);
  });

  it('sends an account without a password back to the sign-in page when it is too old', async () => {
    server.use(
      signedIn({ hasPassword: false, linkedProviders: ['google'] }),
      listing(),
      http.post(`${PASSKEYS_URL}/options`, () => apiErrorJson(403, 'reauthentication_required')),
      http.post(`${TEST_API_V1}/auth/logout`, () => new HttpResponse(null, { status: 204 }))
    );
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(await within(card).findByRole('button', { name: 'Ajouter une passkey' }));
    await user.click(await within(card).findByRole('button', { name: 'Se reconnecter' }));

    expect(await screen.findByRole('heading', { name: 'Connexion test' })).toBeInTheDocument();
  });

  it('says nothing when the browser window is dismissed', async () => {
    server.use(
      signedIn(),
      listing(),
      http.post(`${PASSKEYS_URL}/options`, () =>
        apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_CREATION_OPTIONS, token: 'reg' })
      )
    );
    webAuthn.create.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(await within(card).findByRole('button', { name: 'Ajouter une passkey' }));

    await vi.waitFor(() => expect(webAuthn.create).toHaveBeenCalled());
    expect(within(card).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renames a passkey', async () => {
    let renamed: unknown;
    let current = MAC;
    server.use(
      signedIn(),
      http.get(PASSKEYS_URL, () => apiJson<'PasskeyListResponse'>({ items: [current] })),
      http.patch(`${PASSKEYS_URL}/:id`, async ({ request }) => {
        renamed = await request.json();
        current = { ...MAC, name: 'Mon Mac' };
        return apiJson<'PasskeyResponse'>(current);
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(
      await within(card).findByRole('button', { name: 'Renommer Trousseau iCloud' })
    );
    const input = within(card).getByLabelText('Nom de la passkey');
    await user.clear(input);
    await user.type(input, '  Mon   Mac ');
    await user.click(within(card).getByRole('button', { name: 'Enregistrer' }));

    expect(await within(card).findByText('Mon Mac')).toBeInTheDocument();
    expect(renamed).toEqual({ name: 'Mon Mac' });
  });

  it('refuses an empty name', async () => {
    server.use(signedIn(), listing(MAC));
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(
      await within(card).findByRole('button', { name: 'Renommer Trousseau iCloud' })
    );
    await user.clear(within(card).getByLabelText('Nom de la passkey'));
    await user.click(within(card).getByRole('button', { name: 'Enregistrer' }));

    expect(
      await within(card).findByText('Donnez-lui un nom de 40 caractères au plus.')
    ).toBeInTheDocument();
  });

  it('deletes a passkey once I confirm, and forgets it on this device', async () => {
    rememberPasskeyHere('pk-firefox');
    let items = [MAC, FIREFOX];
    let deleted: string | undefined;
    server.use(
      signedIn(),
      http.get(PASSKEYS_URL, () => apiJson<'PasskeyListResponse'>({ items })),
      http.delete(`${PASSKEYS_URL}/:id`, ({ params }) => {
        deleted = String(params.id);
        items = [MAC];
        return new HttpResponse(null, { status: 204 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    const card = await passkeysCard();
    await user.click(
      await within(card).findByRole('button', { name: 'Supprimer Passkey Firefox sur Windows' })
    );
    expect(
      within(card).getByText(
        'Retirez-la aussi de votre gestionnaire, sinon il continuera de la proposer.'
      )
    ).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Supprimer' }));

    expect(
      await within(card).findByText('Passkey Firefox sur Windows est supprimée.')
    ).toBeInTheDocument();
    expect(deleted).toBe('pk-firefox');
    expect(passkeysHere().has('pk-firefox')).toBe(false);
  });

  it('keeps the only way into a passwordless account', async () => {
    server.use(signedIn({ hasPassword: false, linkedProviders: [] }), listing(MAC));

    renderSecurity();
    const card = await passkeysCard();

    expect(
      await within(card).findByText(/C’est votre seul moyen de vous connecter/)
    ).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /^Supprimer/ })).not.toBeInTheDocument();
    expect(
      within(card).queryByRole('button', { name: 'Ajouter une passkey' })
    ).not.toBeInTheDocument();
    expect(screen.getByText('Aucun : vous vous connectez avec une passkey.')).toBeInTheDocument();
  });

  it('explains that this browser cannot make passkeys', async () => {
    webAuthn.restore();
    stubMatchMedia(false);
    server.use(signedIn(), listing(FIREFOX));

    renderSecurity();
    const card = await passkeysCard();

    expect(
      await within(card).findByText(/Ce navigateur ne permet pas de créer de passkey/)
    ).toBeInTheDocument();
    expect(within(card).getByText('Passkey Firefox sur Windows')).toBeInTheDocument();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    server.use(
      signedIn(),
      http.get(PASSKEYS_URL, () => apiErrorJson(500, 'internal_error'))
    );

    renderSecurity();
    const card = await passkeysCard();

    expect(
      await within(card).findByText('La liste de vos passkeys n’a pas pu être chargée.')
    ).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});
