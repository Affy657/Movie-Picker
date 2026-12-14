import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider } from '@/shared/i18n';
import type { FriendGroupSummary } from '@/features/events/api/myGroupsApi';
import stackStyles from '@/shared/components/AvatarStack.module.css';
import NightGroupField from './NightGroupField';

function group(overrides: Partial<FriendGroupSummary>): FriendGroupSummary {
  return {
    id: 'g1',
    name: 'Les jeudis ciné',
    role: 'member',
    ownerId: 'u2',
    ownerDisplayName: 'Léa',
    memberCount: 6,
    memberPreview: [
      { userId: 'u2', displayName: 'Léa', avatarId: 'a1', avatarFrame: null },
      { userId: 'u3', displayName: 'Hugo', avatarId: 'a2', avatarFrame: null },
    ],
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    ...overrides,
  } as FriendGroupSummary;
}

const GROUPS = [
  group({}),
  group({ id: 'g2', name: 'Coloc', memberCount: 1, memberPreview: [] }),
  group({ id: 'g3', name: 'Duo', memberCount: 2 }),
];

function Harness({
  initial = null,
  groups = GROUPS,
  viewerId,
}: Readonly<{
  initial?: string | null;
  groups?: ReadonlyArray<FriendGroupSummary>;
  viewerId?: string;
}>) {
  const [groupId, setGroupId] = useState<string | null>(initial);
  return (
    <LocaleProvider>
      <NightGroupField
        groups={groups}
        groupId={groupId}
        onChange={setGroupId}
        viewerId={viewerId}
      />
      <p data-testid="picked">{groupId ?? 'none'}</p>
    </LocaleProvider>
  );
}

describe('NightGroupField', () => {
  it('asks with whom, each choice saying what happens', () => {
    render(<Harness />);

    const choices = screen.getByRole('radiogroup', { name: 'Avec qui' });
    expect(choices).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Sans groupe/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Sans groupe/ })).toHaveTextContent(
      'Vous partagerez le lien vous-même'
    );
    expect(screen.getByRole('radio', { name: /Les jeudis ciné/ })).toHaveTextContent(
      '5 membres prévenus'
    );
    expect(screen.getByRole('radio', { name: /Duo/ })).toHaveTextContent('1 membre prévenu');
    expect(screen.getByRole('radio', { name: /Coloc/ })).toHaveTextContent(
      'Vous êtes seul dans ce groupe pour l’instant'
    );
  });

  it('shows the faces of the group beside its name', () => {
    render(<Harness />);

    const card = screen.getByRole('radio', { name: /Les jeudis ciné/ });
    expect(card.querySelector(`.${stackStyles.stack!}`)).not.toBeNull();
    expect(
      screen.getByRole('radio', { name: /Sans groupe/ }).querySelector(`.${stackStyles.stack!}`)
    ).toBeNull();
  });

  it('leaves the viewer out of the faces, since only the others are notified', () => {
    const withViewer = group({
      memberCount: 3,
      memberPreview: [
        { userId: 'u1', displayName: 'Alice', avatarId: 'a0', avatarFrame: null },
        { userId: 'u2', displayName: 'Léa', avatarId: 'a1', avatarFrame: null },
        { userId: 'u3', displayName: 'Hugo', avatarId: 'a2', avatarFrame: null },
      ],
    });
    render(<Harness groups={[withViewer]} viewerId="u1" />);

    const card = screen.getByRole('radio', { name: /Les jeudis ciné/ });
    expect(card).toHaveTextContent('2 membres prévenus');
    expect(card.querySelectorAll(`.${stackStyles.item!}`)).toHaveLength(2);
  });

  it('picks a group, then goes back to no group', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('radio', { name: /Les jeudis ciné/ }));
    expect(screen.getByTestId('picked')).toHaveTextContent('g1');

    await user.click(screen.getByRole('radio', { name: /Sans groupe/ }));
    expect(screen.getByTestId('picked')).toHaveTextContent('none');
  });

  it('stays out of the way of someone without a group', () => {
    render(
      <LocaleProvider>
        <NightGroupField groups={[]} groupId={null} onChange={() => undefined} />
      </LocaleProvider>
    );

    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});
