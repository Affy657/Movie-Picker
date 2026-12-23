import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http, HttpResponse } from 'msw';
import AccountPage from '@/app/pages/account/AccountPage';
import settingsStyles from '@/shared/components/SettingsSection.module.css';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import {
  TEST_API_V1,
  activeSessionsHandler,
  passkeysHandler,
  assistantConnectionsHandler,
} from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { server, setBaseHandlers } from '@/mocks/server';

const RESEND_URL = `${TEST_API_V1}/auth/me/email-verification`;
const CHANGE_URL = `${TEST_API_V1}/auth/me/email-change`;
const NEW_ADDRESS = 'lea.martin@test.local';

function stubDesktop() {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderSecurity() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/settings/securite']}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function signedInAs(emailVerifiedAt: string | null) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(buildUserProfile({ emailVerifiedAt }))
  );
}

describe('AccountSecurityPage, address confirmation', () => {
  setBaseHandlers(activeSessionsHandler(), passkeysHandler(), assistantConnectionsHandler());

  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    stubDesktop();
  });
  afterEach(() => {
    clearSessionHint();
    localStorage.clear();
  });

  it('reminds me that my address is not confirmed, and flags the section in the menu', async () => {
    server.use(signedInAs(null));

    renderSecurity();

    expect(await screen.findByText(/adresse non confirmée/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /connexion et sécurité.*action requise/i })
    ).toBeInTheDocument();
  });

  it('says the address is not confirmed on the email line itself, the resend button beside it', async () => {
    server.use(signedInAs(null));

    renderSecurity();

    const notice = await screen.findByText(/adresse non confirmée/i);
    expect(notice.closest(`.${settingsStyles.attention}`)).toBeNull();
    const emailLine = notice.closest(`.${settingsStyles.row}`);
    expect(emailLine).not.toBeNull();
    expect(emailLine).toHaveTextContent('lea@test.local');
    expect(
      within(emailLine as HTMLElement).getByRole('button', { name: /renvoyer/i })
    ).toBeInTheDocument();
  });

  it('sends the confirmation email again in my language and tells me where it went', async () => {
    let body: unknown;
    server.use(
      signedInAs(null),
      http.post(RESEND_URL, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 202 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /renvoyer l’e-mail/i }));

    expect(await screen.findByText(/e-mail envoyé à lea@test\.local/i)).toBeInTheDocument();
    expect(body).toEqual({ locale: 'fr' });
  });

  it('keeps the warning and its button out of any live region, and says the email left from a status already on the page', async () => {
    server.use(
      signedInAs(null),
      http.post(RESEND_URL, () => new HttpResponse(null, { status: 202 }))
    );
    const user = userEvent.setup();
    const liveRegion = 'output, [role="status"], [aria-live]';

    renderSecurity();
    const resend = await screen.findByRole('button', { name: /renvoyer l’e-mail/i });
    expect(resend.closest(liveRegion)).toBeNull();
    expect(screen.getByText(/adresse non confirmée/i).closest(liveRegion)).toBeNull();
    const statusesBeforeSending = screen.queryAllByRole('status');

    await user.click(resend);

    const sent = await screen.findByText(/e-mail envoyé à lea@test\.local/i);
    expect(statusesBeforeSending).toContain(sent.closest(liveRegion));
  });

  it('says so when the email could not be sent', async () => {
    server.use(
      signedInAs(null),
      http.post(RESEND_URL, () => apiErrorJson(503, 'email_not_delivered'))
    );
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /renvoyer l’e-mail/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/l’e-mail n’est pas parti/i);
    expect(screen.queryByText(/e-mail envoyé/i)).not.toBeInTheDocument();
  });

  it('asks me to wait, without an alarm, when an email has only just gone out', async () => {
    server.use(
      signedInAs(null),
      http.post(RESEND_URL, () => apiErrorJson(429, 'email_confirmation_just_sent'))
    );
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /renvoyer l’e-mail/i }));

    const notice = await screen.findByText(/parti il y a moins d’une minute/i);
    expect(notice.closest('output')).not.toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows no reminder once the address is confirmed', async () => {
    server.use(signedInAs('2026-11-25T09:00:00Z'));

    renderSecurity();

    expect(await screen.findByText('lea@test.local')).toBeInTheDocument();
    expect(screen.queryByText(/adresse non confirmée/i)).not.toBeInTheDocument();
    expect(screen.queryByText(', action requise')).not.toBeInTheDocument();
  });
});

describe('AccountSecurityPage, address change', () => {
  setBaseHandlers(activeSessionsHandler(), passkeysHandler(), assistantConnectionsHandler());

  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    stubDesktop();
  });
  afterEach(() => {
    clearSessionHint();
    localStorage.clear();
  });

  function accountOnTheServer(overrides: Parameters<typeof buildUserProfile>[0] = {}) {
    const account = { profile: buildUserProfile(overrides) };
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(account.profile))
    );
    return account;
  }

  const openTheForm = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(await screen.findByRole('button', { name: /changer l’adresse e-mail/i }));

  it('sends a link to the new address and shows that it is waited for, the current one unchanged', async () => {
    let body: unknown;
    const account = accountOnTheServer();
    server.use(
      http.post(CHANGE_URL, async ({ request }) => {
        body = await request.json();
        account.profile = buildUserProfile({ pendingEmail: NEW_ADDRESS });
        return new HttpResponse(null, { status: 202 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    await openTheForm(user);
    await user.type(screen.getByLabelText(/nouvelle adresse e-mail/i), NEW_ADDRESS);
    await user.type(screen.getByLabelText(/mot de passe actuel/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /envoyer le lien/i }));

    expect(await screen.findByText(`En attente de ${NEW_ADDRESS}`, { exact: false })).toBeVisible();
    expect(screen.getByText('lea@test.local')).toBeVisible();
    expect(screen.getByText(/e-mail envoyé à lea\.martin@test\.local/i)).toBeVisible();
    expect(body).toEqual({ newEmail: NEW_ADDRESS, currentPassword: 'abcd1234', locale: 'fr' });
  });

  it('keeps the form open with the reason when the address is refused', async () => {
    accountOnTheServer();
    server.use(http.post(CHANGE_URL, () => apiErrorJson(409, 'email_taken')));
    const user = userEvent.setup();

    renderSecurity();
    await openTheForm(user);
    await user.type(screen.getByLabelText(/nouvelle adresse e-mail/i), NEW_ADDRESS);
    await user.type(screen.getByLabelText(/mot de passe actuel/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /envoyer le lien/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/un compte existe déjà/i);
    expect(screen.getByLabelText(/nouvelle adresse e-mail/i)).toHaveValue(NEW_ADDRESS);
  });

  it('asks for no password when the account has none', async () => {
    accountOnTheServer({ hasPassword: false, passkeyCount: 1 });
    const user = userEvent.setup();

    renderSecurity();
    await openTheForm(user);

    expect(screen.getByLabelText(/nouvelle adresse e-mail/i)).toBeVisible();
    expect(screen.queryByLabelText(/mot de passe actuel/i)).not.toBeInTheDocument();
  });

  it('closes the form without sending anything', async () => {
    accountOnTheServer();
    const user = userEvent.setup();

    renderSecurity();
    await openTheForm(user);
    await user.click(screen.getByRole('button', { name: /annuler/i }));

    expect(screen.queryByLabelText(/nouvelle adresse e-mail/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /changer l’adresse e-mail/i })).toBeVisible();
  });

  it('sends the link again to the address that is waited for', async () => {
    let resent = 0;
    accountOnTheServer({ pendingEmail: NEW_ADDRESS });
    server.use(
      http.post(`${CHANGE_URL}/resend`, () => {
        resent += 1;
        return new HttpResponse(null, { status: 202 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /renvoyer l’e-mail/i }));

    expect(await screen.findByText(/e-mail envoyé à lea\.martin@test\.local/i)).toBeVisible();
    expect(resent).toBe(1);
  });

  it('cancels the change and goes back to the address alone', async () => {
    const account = accountOnTheServer({ pendingEmail: NEW_ADDRESS });
    server.use(
      http.delete(CHANGE_URL, () => {
        account.profile = buildUserProfile();
        return new HttpResponse(null, { status: 204 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /annuler/i }));

    expect(await screen.findByRole('button', { name: /changer l’adresse e-mail/i })).toBeVisible();
    expect(screen.queryByText(/en attente de/i)).not.toBeInTheDocument();
  });

  it('says so when the change could not be cancelled', async () => {
    accountOnTheServer({ pendingEmail: NEW_ADDRESS });
    server.use(http.delete(CHANGE_URL, () => apiErrorJson(500, 'internal_error')));
    const user = userEvent.setup();

    renderSecurity();
    await user.click(await screen.findByRole('button', { name: /annuler/i }));

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByText(/en attente de/i)).toBeVisible();
  });
});
