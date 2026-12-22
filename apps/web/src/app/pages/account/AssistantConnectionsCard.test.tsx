import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http, HttpResponse } from 'msw';
import AccountPage from '@/app/pages/account/AccountPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { activeSessionsHandler, passkeysHandler, TEST_API_V1 } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { apiBaseUrl } from '@/shared/api/client';
import type { AssistantConnection } from '@/features/auth/api/assistantApi';
import { server, setBaseHandlers } from '@/mocks/server';

setBaseHandlers(activeSessionsHandler(), passkeysHandler());

const CONNECTIONS_URL = `${TEST_API_V1}/users/me/assistant-connections`;

const CLAUDE: AssistantConnection = {
  id: 'claude',
  clientName: 'Claude',
  canAct: true,
  connectedAt: '2026-12-18T08:00:00Z',
  lastUsedAt: '2026-12-18T10:00:00Z',
};

const CLAUDE_CODE: AssistantConnection = {
  id: 'claude-code',
  clientName: 'Claude Code',
  canAct: false,
  connectedAt: '2026-12-12T08:00:00Z',
  lastUsedAt: '2026-12-17T09:00:00Z',
};

const signedIn = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ emailVerifiedAt: '2026-11-25T09:00:00Z' }))
);

function listing(...items: AssistantConnection[]) {
  return http.get(CONNECTIONS_URL, () => apiJson<'AssistantConnectionListResponse'>({ items }));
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

async function assistantsCard() {
  const title = await screen.findByText('Assistants connectés');
  const card = title.closest('section');
  if (!card) throw new Error('assistants card not found');
  return card;
}

describe('Connected assistants in Connexion et sécurité', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    stubMatchMedia(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    clearSessionHint();
    localStorage.clear();
  });

  it('lists each assistant with what it may do and when it was last used', async () => {
    server.use(signedIn, listing(CLAUDE, CLAUDE_CODE));

    renderSecurity();
    const card = await assistantsCard();

    expect(await within(card).findByText('Claude')).toBeVisible();
    expect(within(card).getByText('Lecture et actions')).toBeVisible();
    expect(within(card).getByText('Claude Code')).toBeVisible();
    expect(within(card).getByText('Lecture seule')).toBeVisible();
    expect(within(card).getByText(/Autorisé le 18 déc\. 2026, utilisé il y a 2/)).toBeVisible();
  });

  it('shows the address to paste in Claude, even with no assistant', async () => {
    server.use(signedIn, listing());

    renderSecurity();
    const card = await assistantsCard();

    expect(await within(card).findByText('Aucun assistant connecté.')).toBeVisible();
    expect(within(card).getByText(`${apiBaseUrl()}/mcp`)).toBeVisible();
    expect(within(card).getByText('Adresse à ajouter dans Claude ou ChatGPT')).toBeVisible();
  });

  it('links to the page that explains how to connect Claude or ChatGPT', async () => {
    server.use(signedIn, listing());

    renderSecurity();
    const card = await assistantsCard();

    expect(
      await within(card).findByRole('link', { name: 'Comment connecter Claude ou ChatGPT' })
    ).toHaveAttribute('href', '/assistants');
  });

  it('copies the address', async () => {
    server.use(signedIn, listing());
    const user = userEvent.setup();

    renderSecurity();
    const card = await assistantsCard();
    await user.click(within(card).getByRole('button', { name: 'Copier' }));

    expect(await navigator.clipboard.readText()).toBe(`${apiBaseUrl()}/mcp`);
    expect(await within(card).findByRole('button', { name: 'Copiée' })).toBeVisible();
  });

  it('removes the access of one assistant', async () => {
    const deleted: string[] = [];
    let items = [CLAUDE, CLAUDE_CODE];
    server.use(
      signedIn,
      http.get(CONNECTIONS_URL, () => apiJson<'AssistantConnectionListResponse'>({ items })),
      http.delete(`${CONNECTIONS_URL}/:id`, ({ params }) => {
        deleted.push(String(params.id));
        items = items.filter((item) => item.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      })
    );
    const user = userEvent.setup();

    renderSecurity();
    const card = await assistantsCard();
    await user.click(
      await within(card).findByRole('button', { name: 'Retirer l’accès de Claude Code' })
    );

    expect(deleted).toEqual(['claude-code']);
    expect(
      await within(card).findByText('Claude Code n’a plus accès à votre compte.')
    ).toBeVisible();
    expect(within(card).queryByText('Lecture seule')).not.toBeInTheDocument();
  });

  it('says when an access could not be removed', async () => {
    server.use(
      signedIn,
      listing(CLAUDE),
      http.delete(`${CONNECTIONS_URL}/:id`, () => apiErrorJson(500, 'internal_error'))
    );
    const user = userEvent.setup();

    renderSecurity();
    const card = await assistantsCard();
    await user.click(
      await within(card).findByRole('button', { name: 'Retirer l’accès de Claude' })
    );

    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'L’accès de Claude n’a pas pu être retiré. Vérifiez votre connexion, puis réessayez.'
    );
  });

  it('offers to retry when the list could not be loaded', async () => {
    server.use(
      signedIn,
      http.get(CONNECTIONS_URL, () => apiErrorJson(500, 'internal_error'))
    );

    renderSecurity();
    const card = await assistantsCard();

    expect(
      await within(card).findByText('La liste de vos assistants n’a pas pu être chargée.')
    ).toBeVisible();
    expect(within(card).getByText(`${apiBaseUrl()}/mcp`)).toBeVisible();
  });
});
