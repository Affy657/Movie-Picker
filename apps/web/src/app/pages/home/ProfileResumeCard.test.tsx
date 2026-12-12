import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { endOnboarding, readOnboarding, startOnboarding } from '@/features/auth/welcome';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileResumeCard from './ProfileResumeCard';

const user = buildUserProfile({ userId: 'u1', displayName: 'Léa', handle: 'lea' });

function renderCard() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <ProfileResumeCard user={user} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('ProfileResumeCard', () => {
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    endOnboarding();
  });

  it('stays hidden when no onboarding is pending', () => {
    renderCard();

    expect(screen.queryByText('Finir mon profil')).not.toBeInTheDocument();
  });

  it('offers to resume a pending onboarding where it stopped', () => {
    startOnboarding();
    renderCard();

    expect(screen.getByText('Finir mon profil')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reprendre' })).toHaveAttribute('href', '/bienvenue');
  });

  it('stops offering it for good once dismissed', async () => {
    startOnboarding();
    const { unmount } = renderCard();

    await userEvent.click(screen.getByRole('button', { name: 'Ne plus proposer' }));

    expect(screen.queryByText('Finir mon profil')).not.toBeInTheDocument();
    expect(readOnboarding()).toBeNull();
    unmount();
    renderCard();
    expect(screen.queryByText('Finir mon profil')).not.toBeInTheDocument();
  });
});
