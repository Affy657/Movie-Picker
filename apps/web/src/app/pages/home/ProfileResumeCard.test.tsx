import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import {
  endOnboarding,
  readOnboarding,
  reopenProfilePrompt,
  startOnboarding,
} from '@/features/auth/welcome';
import type { UserProfile } from '@/features/auth/types';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileResumeCard from './ProfileResumeCard';

const FILM_BANNER = {
  source: 'film',
  imageUrl: 'https://image.tmdb.org/t/p/w1280/banner.jpg',
  tmdbId: 603,
  title: 'Matrix',
} as const;

const upToDate = buildUserProfile({
  userId: 'u1',
  displayName: 'Léa',
  handle: 'lea',
  avatarId: 'sheriff',
  banner: FILM_BANNER,
});

function renderCard(user: UserProfile = upToDate) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <ProfileResumeCard user={user} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

const card = () => screen.queryByText('Finir mon profil');

describe('ProfileResumeCard', () => {
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    endOnboarding();
    reopenProfilePrompt();
  });

  it('stays hidden when the profile is up to date and no onboarding is pending', () => {
    renderCard();

    expect(card()).not.toBeInTheDocument();
  });

  it('offers to resume a pending onboarding where it stopped', () => {
    startOnboarding();
    renderCard();

    expect(card()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reprendre' })).toHaveAttribute('href', '/bienvenue');
  });

  it('stops offering it for good once dismissed', async () => {
    startOnboarding();
    const { unmount } = renderCard();

    await userEvent.click(screen.getByRole('button', { name: 'Ne plus proposer' }));

    expect(card()).not.toBeInTheDocument();
    expect(readOnboarding()).toBeNull();
    unmount();
    renderCard();
    expect(card()).not.toBeInTheDocument();
  });

  it.each([
    { picture: 'a robot from before the characters', avatarId: 'bolt' },
    { picture: 'an emoji from before the characters', avatarId: 'grin' },
    { picture: 'only initials', avatarId: '' },
  ])('asks a member with $picture to update the photo first', async ({ avatarId }) => {
    renderCard(buildUserProfile({ ...upToDate, avatarId }));

    expect(card()).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Compléter' }));
    expect(readOnboarding()).toEqual({ step: 'photo' });
  });

  it('asks a member without a banner to pick one', async () => {
    renderCard(buildUserProfile({ ...upToDate, banner: null, bannerPhotoUrl: null }));

    expect(card()).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Compléter' }));
    expect(readOnboarding()).toEqual({ step: 'banner' });
  });

  it('counts an uploaded photo as an up to date picture', () => {
    renderCard(buildUserProfile({ ...upToDate, avatarId: 'photo:abc' }));

    expect(card()).not.toBeInTheDocument();
  });

  it('keeps an outdated profile quiet once the member dismissed the card', async () => {
    const outdated = buildUserProfile({ ...upToDate, avatarId: 'bolt' });
    const { unmount } = renderCard(outdated);

    await userEvent.click(screen.getByRole('button', { name: 'Ne plus proposer' }));

    expect(card()).not.toBeInTheDocument();
    unmount();
    renderCard(outdated);
    expect(card()).not.toBeInTheDocument();
  });

  it('leaves a guest without an account alone', () => {
    renderCard(buildUserProfile({ ...upToDate, isGuest: true, avatarId: '', banner: null }));

    expect(card()).not.toBeInTheDocument();
  });

  it('asks again for another member on the same device', async () => {
    const { unmount } = renderCard(buildUserProfile({ ...upToDate, avatarId: 'bolt' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ne plus proposer' }));
    unmount();

    renderCard(buildUserProfile({ ...upToDate, userId: 'u2', avatarId: 'bolt' }));

    expect(card()).toBeInTheDocument();
  });
});
