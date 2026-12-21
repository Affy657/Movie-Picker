import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http } from 'msw';
import AssistantAuthorizationPage from '@/features/auth/pages/AssistantAuthorizationPage';
import { leaveFor } from '@/features/auth/utils/leaveFor';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { TEST_API_V1, authMeGuestHandler } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { server } from '@/mocks/server';
import type { AssistantAuthorization } from '@/features/auth/api/assistantApi';

vi.mock('@/features/auth/utils/leaveFor', () => ({ leaveFor: vi.fn() }));

const REQUEST_URL = `${TEST_API_V1}/assistant-authorizations/req-1`;

const FROM_CLAUDE: AssistantAuthorization = {
  id: 'req-1',
  clientName: 'Claude',
  returnHost: 'claude.ai',
  returnsToThisDevice: false,
  requestsActions: true,
  expiresAt: '2026-12-18T12:10:00Z',
};

const signedIn = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(
    buildUserProfile({ displayName: 'Utilisateur dev', handle: 'utilisateur_dev' })
  )
);

function LoginProbe() {
  const location = useLocation();
  return <output data-testid="login">{`${location.pathname}${location.search}`}</output>;
}

function renderPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/autoriser/req-1']}>
        <Routes>
          <Route path="/autoriser/:requestId" element={<AssistantAuthorizationPage />} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function answering(request: AssistantAuthorization) {
  return http.get(REQUEST_URL, () => apiJson<'AssistantAuthorizationResponse'>(request));
}

describe('AssistantAuthorizationPage', () => {
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    vi.mocked(leaveFor).mockClear();
  });
  afterEach(() => {
    clearSessionHint();
    localStorage.clear();
  });

  it('sends a visitor to the login page, which comes back here afterwards', async () => {
    server.use(authMeGuestHandler, answering(FROM_CLAUDE));

    renderPage();

    expect(await screen.findByTestId('login')).toHaveTextContent(
      '/login?returnTo=%2Fautoriser%2Freq-1'
    );
  });

  it('names the assistant, the account and what it will be able to do', async () => {
    setSessionHint();
    server.use(signedIn, answering(FROM_CLAUDE));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Autoriser Claude' })).toBeInTheDocument();
    expect(screen.getByText('Claude demande l’accès à votre compte Movie Picker.')).toBeVisible();
    expect(screen.getByText('Utilisateur dev')).toBeVisible();
    expect(screen.getByText('@utilisateur_dev')).toBeVisible();
    expect(screen.getByText('Voir vos soirées, vos groupes et vos listes')).toBeVisible();
    expect(screen.getByRole('switch', { name: 'Agir en votre nom' })).toBeChecked();
    expect(screen.getByText(/Retour vers claude\.ai\./)).toBeVisible();
    expect(screen.queryByText(/adresse de cet ordinateur/)).not.toBeInTheDocument();
  });

  it('returns to Claude with actions allowed by default', async () => {
    setSessionHint();
    const decisions: unknown[] = [];
    server.use(
      signedIn,
      answering(FROM_CLAUDE),
      http.post(`${REQUEST_URL}/approve`, async ({ request }) => {
        decisions.push(await request.json());
        return apiJson<'AssistantAuthorizationDecisionResponse'>({
          redirectUrl: 'https://claude.ai/api/mcp/auth_callback?code=c&state=s',
        });
      })
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Autoriser' }));

    expect(decisions).toEqual([{ allowActions: true }]);
    expect(leaveFor).toHaveBeenCalledWith('https://claude.ai/api/mcp/auth_callback?code=c&state=s');
  });

  it('grants reading only once the switch is turned off', async () => {
    setSessionHint();
    const decisions: unknown[] = [];
    server.use(
      signedIn,
      answering(FROM_CLAUDE),
      http.post(`${REQUEST_URL}/approve`, async ({ request }) => {
        decisions.push(await request.json());
        return apiJson<'AssistantAuthorizationDecisionResponse'>({
          redirectUrl: 'https://claude.ai/api/mcp/auth_callback?code=c',
        });
      })
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole('switch', { name: 'Agir en votre nom' }));
    await user.click(screen.getByRole('button', { name: 'Autoriser' }));

    expect(decisions).toEqual([{ allowActions: false }]);
  });

  it('hides the actions an assistant did not ask for', async () => {
    setSessionHint();
    server.use(signedIn, answering({ ...FROM_CLAUDE, requestsActions: false }));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Autoriser Claude' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('warns before handing access to an address on this computer', async () => {
    setSessionHint();
    server.use(
      signedIn,
      answering({
        ...FROM_CLAUDE,
        clientName: 'Claude Code',
        returnHost: 'localhost',
        returnsToThisDevice: true,
      })
    );

    renderPage();

    expect(
      await screen.findByText(
        'Retour vers une adresse de cet ordinateur (localhost). Autorisez seulement si vous venez de lancer la connexion depuis Claude Code.'
      )
    ).toBeVisible();
  });

  it('returns to Claude without access when the member refuses', async () => {
    setSessionHint();
    server.use(
      signedIn,
      answering(FROM_CLAUDE),
      http.post(`${REQUEST_URL}/deny`, () =>
        apiJson<'AssistantAuthorizationDecisionResponse'>({
          redirectUrl: 'https://claude.ai/api/mcp/auth_callback?error=access_denied',
        })
      )
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Refuser' }));

    expect(leaveFor).toHaveBeenCalledWith(
      'https://claude.ai/api/mcp/auth_callback?error=access_denied'
    );
  });

  it('says the link expired when the request is gone', async () => {
    setSessionHint();
    server.use(
      signedIn,
      http.get(REQUEST_URL, () => apiErrorJson(404, 'assistant_authorization_expired'))
    );

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Ce lien a expiré' })).toBeInTheDocument();
    expect(screen.getByText('Relancez la connexion depuis votre assistant.')).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'Accueil' }).at(-1)).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: 'Autoriser' })).not.toBeInTheDocument();
  });

  it('keeps the member on the page when the decision fails', async () => {
    setSessionHint();
    server.use(
      signedIn,
      answering(FROM_CLAUDE),
      http.post(`${REQUEST_URL}/approve`, () =>
        apiErrorJson(403, 'assistant_authorization_other_browser')
      )
    );
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Autoriser' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ouvrez ce lien dans le navigateur où la connexion a commencé.'
    );
    expect(leaveFor).not.toHaveBeenCalled();
  });

  it('never decides twice from a double click', async () => {
    setSessionHint();
    let approvals = 0;
    server.use(
      signedIn,
      answering(FROM_CLAUDE),
      http.post(`${REQUEST_URL}/approve`, () => {
        approvals += 1;
        return apiJson<'AssistantAuthorizationDecisionResponse'>({
          redirectUrl: 'https://claude.ai/api/mcp/auth_callback',
        });
      })
    );
    const user = userEvent.setup();

    renderPage();
    const approve = await screen.findByRole('button', { name: 'Autoriser' });
    await user.dblClick(approve);

    expect(approvals).toBe(1);
  });
});
