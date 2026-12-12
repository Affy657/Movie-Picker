import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { buildUserProfile } from '@/test-utils/userProfile';
import { apiJson } from '@/mocks/apiJson';
import {
  createGroupsHandlers,
  TEST_API_V1,
  type MockGroup,
  type MockListPerson,
} from '@/mocks/handlers';
import { CreateEventDialogContext } from '@/features/events/components/create-event/createEventDialogContext';
import type { GroupPoll } from '@/features/groups/api/groupsApi';
import GroupPage from './GroupPage';

const ALICE: MockListPerson = {
  userId: 'u1',
  handle: 'alice',
  displayName: 'Alice',
  avatarId: null,
  avatarFrame: null,
};
const LEA: MockListPerson = {
  userId: 'u2',
  handle: 'lea',
  displayName: 'Léa Moreau',
  avatarId: null,
  avatarFrame: null,
};
const SAM: MockListPerson = {
  userId: 'u3',
  handle: 'sam',
  displayName: 'Sam',
  avatarId: null,
  avatarFrame: null,
};
const HUGO: MockListPerson = {
  userId: 'u4',
  handle: 'hugo',
  displayName: 'Hugo',
  avatarId: null,
  avatarFrame: null,
};

function signedInAs(person: MockListPerson) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({ userId: person.userId, displayName: person.displayName })
    )
  );
}

const POLL: GroupPoll = {
  id: 'p1',
  authorId: 'u2',
  title: 'Soirée Nolan',
  canDecide: false,
  createdAt: '2030-12-01T10:00:00Z',
  closesAt: '2030-12-11T20:00:00Z',
  slots: [
    {
      id: 's1',
      date: '2030-12-05',
      time: '20:30',
      note: null,
      hasStarted: false,
      answers: [
        { userId: 'u2', choice: 'available' },
        { userId: 'u3', choice: 'available' },
        { userId: 'u1', choice: 'maybe' },
      ],
    },
    {
      id: 's2',
      date: '2030-12-06',
      time: '18:00',
      note: 'chez Léa',
      hasStarted: false,
      answers: [{ userId: 'u2', choice: 'unavailable' }],
    },
    {
      id: 's3',
      date: '2030-12-11',
      time: '21:00',
      note: null,
      hasStarted: false,
      answers: [],
    },
  ],
};

const JEUDIS: MockGroup = {
  id: 'g1',
  name: 'Les jeudis ciné',
  role: 'member',
  owner: LEA,
  members: [{ ...LEA, role: 'owner' }, ALICE, SAM, HUGO],
};

function renderPage(openCreateEvent = vi.fn()) {
  render(
    <AppTestProviders>
      <CreateEventDialogContext.Provider value={{ open: openCreateEvent, dismiss: vi.fn() }}>
        <MemoryRouter initialEntries={['/groupes/g1']}>
          <Routes>
            <Route path="/groupes/:groupId" element={<GroupPage />} />
          </Routes>
        </MemoryRouter>
      </CreateEventDialogContext.Provider>
    </AppTestProviders>
  );
  return { openCreateEvent };
}

async function pollCard() {
  return screen.findByRole('article', { name: 'Quand êtes-vous libre\u00a0?' });
}

function slotRow(card: HTMLElement, index: number) {
  return within(card)
    .getAllByRole('listitem')
    .filter((item) => item.closest('ul')?.parentElement === card)[index]!;
}

describe('the availability poll of a group', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  it('names the viewer in lower case among those who have not answered yet', async () => {
    const unanswered: GroupPoll = {
      ...POLL,
      slots: POLL.slots.map((slot) => ({
        ...slot,
        answers: slot.answers.filter((answer) => answer.userId !== 'u1'),
      })),
    };
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: unanswered }])
    );
    renderPage();

    const card = await pollCard();

    expect(
      within(card).getByText(
        'Proposé par Léa pour « Soirée Nolan ». 2 sur 4 ont répondu, vous et Hugo pas encore.'
      )
    ).toBeInTheDocument();
  });

  it('heads the upcoming nights, says who asked and who is still to answer', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: POLL }]));
    renderPage();

    const card = await pollCard();

    expect(
      within(card).getByText(
        'Proposé par Léa pour « Soirée Nolan ». 3 sur 4 ont répondu, Hugo pas encore.'
      )
    ).toBeInTheDocument();
    const first = slotRow(card, 0);
    expect(within(first).getByText('Le plus de monde')).toBeInTheDocument();
    expect(within(first).getByText('2 libres')).toBeInTheDocument();
    expect(within(first).getByText('1 peut-être')).toBeInTheDocument();
    expect(within(first).getByRole('radio', { name: 'Peut-être' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(within(slotRow(card, 1)).getByText('chez Léa')).toBeInTheDocument();
    expect(within(slotRow(card, 2)).getByText('Personne n’a encore répondu')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /^Retenir/ })).toBeNull();
    expect(
      within(card).queryByRole('button', { name: 'Plus d’actions sur le sondage' })
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Proposer des dates' })).toBeNull();
    expect(screen.queryByText('Aucune soirée prévue')).toBeNull();
  });

  it('answers a slot in one tap, changes the answer, then takes it back', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: POLL }]));
    const user = userEvent.setup();
    renderPage();
    const card = await pollCard();
    const third = slotRow(card, 2);

    await user.click(within(third).getByRole('radio', { name: 'Libre' }));
    await waitFor(() =>
      expect(within(third).getByRole('radio', { name: 'Libre' })).toHaveAttribute(
        'aria-checked',
        'true'
      )
    );
    expect(within(third).getByText('1 libre')).toBeInTheDocument();

    await user.click(within(third).getByRole('radio', { name: 'Pas libre' }));
    await waitFor(() => expect(within(third).getByText('1 pas libre')).toBeInTheDocument());

    await user.click(within(third).getByRole('radio', { name: 'Pas libre' }));
    await waitFor(() =>
      expect(within(third).getByText('Personne n’a encore répondu')).toBeInTheDocument()
    );
  });

  it('shows who gave which answer on a slot', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: POLL }]));
    const user = userEvent.setup();
    renderPage();
    const first = slotRow(await pollCard(), 0);

    await user.click(within(first).getByRole('button', { name: /^Qui a répondu/ }));

    expect(within(first).getByText('Léa et Sam')).toBeInTheDocument();
    expect(within(first).getByText('Vous')).toBeInTheDocument();
    expect(within(first).getByText('Hugo')).toBeInTheDocument();
  });

  it('says an answer did not go through, and tries it again', async () => {
    let refused = true;
    server.use(
      signedInAs(ALICE),
      http.put(`${TEST_API_V1}/groups/g1/availability-poll/p1/answers/s3`, () =>
        refused
          ? apiJson<'ApiErrorResponse'>(
              { error: 'boom', code: 500, reason: 'internal_error' },
              { status: 500 }
            )
          : apiJson<'GroupAvailabilityPollResponse'>({
              ...POLL,
              slots: POLL.slots.map((slot) =>
                slot.id === 's3'
                  ? { ...slot, answers: [{ userId: 'u1', choice: 'available' }] }
                  : slot
              ),
            })
      ),
      ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: POLL }])
    );
    const user = userEvent.setup();
    renderPage();
    const third = slotRow(await pollCard(), 2);

    await user.click(within(third).getByRole('radio', { name: 'Libre' }));
    expect(await screen.findByText('Votre réponse n’a pas été enregistrée.')).toBeInTheDocument();

    refused = false;
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() =>
      expect(screen.queryByText('Votre réponse n’a pas été enregistrée.')).toBeNull()
    );
    await waitFor(() => expect(within(third).getByText('1 libre')).toBeInTheDocument());
  });

  it('lets its author pick a slot, which opens the night already filled in', async () => {
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([
        { ...JEUDIS, role: 'owner', availabilityPoll: { ...POLL, canDecide: true } },
      ])
    );
    const user = userEvent.setup();
    const { openCreateEvent } = renderPage();
    const card = await pollCard();

    expect(
      within(card).getByText(
        'Vous avez proposé 3 créneaux pour « Soirée Nolan ». 3 sur 4 ont répondu, Hugo pas encore.'
      )
    ).toBeInTheDocument();
    await user.click(within(slotRow(card, 1)).getByRole('button', { name: /^Retenir/ }));

    expect(openCreateEvent).toHaveBeenCalledWith({
      groupId: 'g1',
      fromPoll: { pollId: 'p1', title: 'Soirée Nolan', date: '2030-12-06', time: '18:00' },
    });
  });

  it('tells the creator of the group to decide once the author left', async () => {
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([
        {
          ...JEUDIS,
          role: 'owner',
          availabilityPoll: { ...POLL, authorId: 'gone', canDecide: true },
        },
      ])
    );
    renderPage();
    const card = await pollCard();

    expect(
      within(card).getByText(/Son auteur a quitté le groupe : c’est vous qui retenez le créneau\./)
    ).toBeInTheDocument();
    expect(within(card).getAllByRole('button', { name: /^Retenir/ })).toHaveLength(3);
  });

  it('marks a slot that started, which takes no answer nor pick any more', async () => {
    const started = {
      ...POLL,
      canDecide: true,
      authorId: 'u2',
      slots: POLL.slots.map((slot, index) => (index === 0 ? { ...slot, hasStarted: true } : slot)),
    };
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: started }])
    );
    renderPage();
    const first = slotRow(await pollCard(), 0);

    expect(within(first).getByText('Passé')).toBeInTheDocument();
    expect(within(first).queryByText('Le plus de monde')).toBeNull();
    expect(within(first).getByRole('radio', { name: 'Libre' })).toBeDisabled();
    expect(within(first).queryByRole('button', { name: /^Retenir/ })).toBeNull();
  });

  it('renames, then cancels the poll from its menu', async () => {
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: { ...POLL, canDecide: true } }], [], {
        viewerId: 'u2',
      })
    );
    const user = userEvent.setup();
    renderPage();
    const card = await pollCard();

    await user.click(within(card).getByRole('button', { name: 'Plus d’actions sur le sondage' }));
    await user.click(screen.getByRole('menuitem', { name: 'Renommer le sondage' }));
    const rename = await screen.findByRole('dialog', { name: 'Renommer le sondage' });
    await user.clear(within(rename).getByLabelText('Titre'));
    await user.type(within(rename).getByLabelText('Titre'), 'Soirée Ghibli');
    await user.click(within(rename).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(card).findByText(/pour « Soirée Ghibli »/)).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Plus d’actions sur le sondage' }));
    await user.click(screen.getByRole('menuitem', { name: 'Annuler le sondage' }));
    await user.click(await screen.findByRole('button', { name: 'Annuler le sondage' }));

    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Quand êtes-vous libre ?' })).toBeNull()
    );
    expect(screen.getByText('Aucune soirée prévue')).toBeInTheDocument();
  });

  it('folds the slots after the second on a phone', async () => {
    stubMatchMedia(true);
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, availabilityPoll: POLL }]));
    const user = userEvent.setup();
    renderPage();
    const card = await pollCard();

    expect(within(card).getAllByRole('radiogroup')).toHaveLength(2);
    expect(
      within(card).getByText('Proposé par Léa pour « Soirée Nolan ». 3 sur 4 ont répondu.')
    ).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Voir 1 autre créneau' }));

    expect(within(card).getAllByRole('radiogroup')).toHaveLength(3);
  });

  it('suggests dates to the group from the head of the page and from an empty upcoming', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Les jeudis ciné' });
    expect(screen.getAllByRole('button', { name: 'Proposer des dates' })).toHaveLength(2);
    await user.click(screen.getAllByRole('button', { name: 'Proposer des dates' })[0]!);

    const dialog = await screen.findByRole('dialog', { name: 'Proposer des dates au groupe' });
    await user.type(within(dialog).getByLabelText(/^Titre/), 'Soirée Nolan');
    await user.type(within(dialog).getByLabelText('Précision du créneau 2'), 'chez Léa');
    await user.click(within(dialog).getByRole('button', { name: 'Envoyer au groupe' }));

    const card = await pollCard();
    expect(
      within(card).getByText(/Vous avez proposé 2 créneaux pour « Soirée Nolan »/)
    ).toBeInTheDocument();
    expect(within(card).getByText('chez Léa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proposer des dates' })).toBeNull();
  });

  it('puts the group night first on a phone when the owner can also invite and suggest dates', async () => {
    stubMatchMedia(true);
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([{ ...JEUDIS, role: 'owner' }], [], { viewerId: 'u2' })
    );
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Les jeudis ciné' });

    const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
    const names = within(header)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent);

    expect(names.indexOf('Soirée du groupe')).toBeLessThan(names.indexOf('Inviter'));
    expect(names.indexOf('Inviter')).toBeLessThan(names.indexOf('Proposer des dates'));
  });

  it('refuses to send fewer than two slots, or twice the same one', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Les jeudis ciné' });
    await user.click(screen.getAllByRole('button', { name: 'Proposer des dates' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Proposer des dates au groupe' });

    await user.click(within(dialog).getByRole('button', { name: 'Retirer le créneau 2' }));
    expect(within(dialog).getByText('Ajoutez au moins un deuxième créneau.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Envoyer au groupe' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Ajouter un créneau' }));
    expect(within(dialog).getByRole('button', { name: 'Envoyer au groupe' })).toBeEnabled();
    expect(within(dialog).getByText('2 sur 6')).toBeInTheDocument();
  });
});
