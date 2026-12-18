import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildEventConfig } from '@/test-utils/eventDetail';
import { server } from '@/mocks/server';
import NightGroupDialog from '@/features/events/components/NightGroupDialog';

const slug = 'jeudi-cine';

const thursdayGroup = {
  id: 'g1',
  name: 'Les copains du jeudi',
  role: 'owner' as const,
  ownerId: 'u1',
  ownerDisplayName: 'Léa',
  memberCount: 3,
  memberPreview: [],
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
};

function serveGroupsAndCapturePatch() {
  const bodies: Record<string, unknown>[] = [];
  server.use(
    http.get(`${TEST_API_V1}/groups`, () =>
      apiJson<'MyGroupsResponse'>({
        groups: [thursdayGroup],
        invitations: [],
        nextNights: [],
        showcases: [],
      })
    ),
    http.patch(`${TEST_API_V1}/events/${slug}/config`, async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>);
      return apiJson<'EventConfigResponse'>(buildEventConfig({}));
    })
  );
  return bodies;
}

function renderDialog(groupId: string | null, onClose = vi.fn()) {
  render(
    <AppTestProviders client={createTestQueryClient()}>
      <MemoryRouter>
        <NightGroupDialog slug={slug} title="Jeudi ciné" groupId={groupId} onClose={onClose} />
      </MemoryRouter>
    </AppTestProviders>
  );
  return onClose;
}

describe('NightGroupDialog', () => {
  it('lists the groups with their size, without promising to notify anyone', async () => {
    serveGroupsAndCapturePatch();
    renderDialog(null);

    expect(await screen.findByRole('radio', { name: /Les copains du jeudi/ })).toBeInTheDocument();
    expect(screen.getByText('3 membres')).toBeInTheDocument();
    expect(screen.queryByText(/prévenus/)).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Sans groupe/ })).toBeChecked();
  });

  it('keeps saving disabled until another choice is made', async () => {
    serveGroupsAndCapturePatch();
    renderDialog('g1');

    await screen.findByRole('radio', { name: /Les copains du jeudi/ });

    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  it('puts the night in the chosen group, then closes', async () => {
    const user = userEvent.setup();
    const bodies = serveGroupsAndCapturePatch();
    const onClose = renderDialog(null);

    await user.click(await screen.findByRole('radio', { name: /Les copains du jeudi/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(bodies).toEqual([{ groupId: 'g1' }]);
  });

  it('takes the night out of its group', async () => {
    const user = userEvent.setup();
    const bodies = serveGroupsAndCapturePatch();
    const onClose = renderDialog('g1');

    await user.click(await screen.findByRole('radio', { name: /Sans groupe/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(bodies).toEqual([{ clearGroup: true }]);
  });

  it('stays open and says why when the change is refused', async () => {
    const user = userEvent.setup();
    serveGroupsAndCapturePatch();
    server.use(
      http.patch(`${TEST_API_V1}/events/${slug}/config`, () =>
        apiErrorJson(403, 'creator_only_night_group')
      )
    );
    const onClose = renderDialog(null);

    await user.click(await screen.findByRole('radio', { name: /Les copains du jeudi/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Seul le créateur de la soirée choisit son groupe d’amis.'
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});
