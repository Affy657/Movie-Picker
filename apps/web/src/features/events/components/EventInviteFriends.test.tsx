import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import EventInviteFriends from '@/features/events/components/EventInviteFriends';
import type { EligibleFollowItem } from '@/features/events/api/eventsApi';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';

const SLUG = 'soiree-msw';

function renderTab() {
  render(
    <AppTestProviders>
      <MemoryRouter>
        <EventInviteFriends slug={SLUG} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function follow(overrides: Partial<EligibleFollowItem> = {}): EligibleFollowItem {
  return {
    userId: 'u-bob',
    handle: 'bob',
    displayName: 'Bob',
    avatarId: '',
    avatarFrame: null,
    isAlreadyParticipant: false,
    isAlreadyInvited: false,
    ...overrides,
  };
}

const guestMe = () => authMeGuestHandler;

const eligible = (follows: EligibleFollowItem[]) =>
  http.get(`${TEST_API_V1}/events/${SLUG}/invitations/eligible-follows`, () =>
    apiJson<'EligibleFollowsResponse'>({ follows })
  );

describe('EventInviteFriends (MSW)', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('heads the list with its title', async () => {
    server.use(guestMe(), eligible([follow()]));
    renderTab();
    expect(await screen.findByRole('region', { name: 'Inviter des amis' })).toBeInTheDocument();
  });

  it('liste les follows eligibles', async () => {
    server.use(guestMe(), eligible([follow()]));
    renderTab();
    expect(await screen.findByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('@bob')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /inviter bob/i })).toBeInTheDocument();
  });

  it('filtre la liste avec le champ de recherche', async () => {
    const user = userEvent.setup();
    server.use(
      guestMe(),
      eligible([follow(), follow({ userId: 'u-alice', handle: 'alice', displayName: 'Alice' })])
    );
    renderTab();
    await screen.findByText('Bob');
    expect(screen.getByText('Alice')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'ali');
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('shows a message when the search matches nothing', async () => {
    const user = userEvent.setup();
    server.use(guestMe(), eligible([follow()]));
    renderTab();
    await screen.findByText('Bob');

    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(await screen.findByText(/aucun ami ne correspond/i)).toBeInTheDocument();
  });

  it('invite un follow puis affiche le badge invite', async () => {
    const user = userEvent.setup();
    let posted = false;
    server.use(
      guestMe(),
      eligible([follow()]),
      http.post(`${TEST_API_V1}/events/${SLUG}/invitations`, async () => {
        posted = true;
        return new HttpResponse(null, { status: 204 });
      })
    );
    renderTab();
    await screen.findByText('Bob');
    await user.click(screen.getByRole('button', { name: /inviter bob/i }));
    expect(await screen.findByText('Invité')).toBeInTheDocument();
    expect(posted).toBe(true);
    expect(screen.queryByRole('button', { name: /inviter bob/i })).not.toBeInTheDocument();
  });

  it("affiche une erreur si l'invitation echoue", async () => {
    const user = userEvent.setup();
    server.use(
      guestMe(),
      eligible([follow()]),
      http.post(`${TEST_API_V1}/events/${SLUG}/invitations`, () =>
        apiErrorJson(400, 'validation_failed')
      )
    );
    renderTab();
    await screen.findByText('Bob');
    await user.click(screen.getByRole('button', { name: /inviter bob/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('affiche le badge deja participant sans bouton inviter', async () => {
    server.use(guestMe(), eligible([follow({ isAlreadyParticipant: true })]));
    renderTab();
    expect(await screen.findByText(/déjà participant/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /inviter bob/i })).not.toBeInTheDocument();
  });

  it('affiche le badge invite si deja invite', async () => {
    server.use(guestMe(), eligible([follow({ isAlreadyInvited: true })]));
    renderTab();
    expect(await screen.findByText('Invité')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /inviter bob/i })).not.toBeInTheDocument();
  });

  it('affiche une erreur de chargement de la liste', async () => {
    server.use(
      guestMe(),
      http.get(`${TEST_API_V1}/events/${SLUG}/invitations/eligible-follows`, () =>
        apiErrorJson(500, 'internal_error')
      )
    );
    renderTab();
    expect(await screen.findByText(/impossible de charger la liste/i)).toBeInTheDocument();
  });

  it('etat vide sans lien profil pour un visiteur non connecte', async () => {
    server.use(guestMe(), eligible([]));
    renderTab();
    expect(await screen.findByText(/vous ne suivez encore personne/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /profil/i })).not.toBeInTheDocument();
  });

  it.each([
    { isProfilePublic: true, href: '/u/moi' },
    { isProfilePublic: false, href: '/settings' },
  ])(
    'etat vide avec lien profil pour un utilisateur connecte (profil public: $isProfilePublic)',
    async ({ isProfilePublic, href }) => {
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>(
            buildUserProfile({
              userId: 'u-me',
              displayName: 'Moi',
              handle: 'moi',
              emailMasked: 'm***@x.fr',
              uiTheme: 'system',
              accentColor: 'default',
              isProfilePublic,
            })
          )
        ),
        eligible([])
      );
      renderTab();
      const link = await screen.findByRole('link', { name: /profil/i });
      expect(link).toHaveAttribute('href', href);
      expect(link.textContent).not.toContain('→');
    }
  );
});
