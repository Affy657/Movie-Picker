import { act, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/features/auth/contexts/AuthContext';
import { fetchAuthMeForSession, postGuestResume } from '@/features/auth/api/authApi';
import { buildUserProfile } from '@/test-utils/userProfile';
import { rememberGuestReturnToken, storedGuestReturnToken } from '@/shared/utils/guestReturnLink';
import { readOnboarding } from '@/features/auth/welcome';

vi.mock('@/features/auth/api/authApi', () => ({
  fetchAuthMeForSession: vi.fn(),
  patchAuthProfile: vi.fn(),
  postAuthLogin: vi.fn(async () => ({ twoFactorRequired: false })),
  postAuthLogout: vi.fn(async () => undefined),
  postAuthRegister: vi.fn(),
  postGuestResume: vi.fn(async () => undefined),
}));
vi.mock('@/features/auth/api/twoFactorApi', () => ({ postTwoFactorVerify: vi.fn() }));
vi.mock('@/shared/utils/browserPushSubscription', () => ({
  dropBrowserPushSubscription: vi.fn(async () => undefined),
}));
vi.mock('@/shared/hooks/useAnalytics', () => ({ useAnalytics: () => ({ track: vi.fn() }) }));

type Auth = ReturnType<typeof useAuth>;

function renderAuth(): { current: () => Auth } {
  let latest: Auth | undefined;
  function Expose() {
    latest = useAuth();
    return null;
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Expose />
      </AuthProvider>
    </QueryClientProvider>
  );
  return { current: () => latest! };
}

const guestProfile = buildUserProfile({ userId: 'g1', displayName: 'Hugo', isGuest: true });

describe('AuthProvider with a guest session', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchAuthMeForSession).mockReset();
  });

  it('exposes the guest apart from the account, so nothing reserved to accounts opens', async () => {
    vi.mocked(fetchAuthMeForSession).mockResolvedValue(guestProfile);

    const auth = renderAuth();

    await waitFor(() =>
      expect(auth.current().guest).toEqual({ userId: 'g1', displayName: 'Hugo' })
    );
    expect(auth.current().user).toBeNull();
  });

  it('takes the place of a return link and keeps the link for later', async () => {
    vi.mocked(fetchAuthMeForSession).mockResolvedValueOnce(null).mockResolvedValue(guestProfile);
    const auth = renderAuth();
    await waitFor(() => expect(auth.current().isLoading).toBe(false));

    await act(async () => {
      await auth.current().resumeGuest('tok_1');
    });

    expect(postGuestResume).toHaveBeenCalledWith('tok_1');
    expect(storedGuestReturnToken()).toBe('tok_1');
    await waitFor(() => expect(auth.current().guest?.displayName).toBe('Hugo'));
  });

  it('forgets the return link once an account is signed in, the account now holds the place', async () => {
    rememberGuestReturnToken('tok_1');
    vi.mocked(fetchAuthMeForSession).mockResolvedValue(buildUserProfile({ userId: 'u1' }));

    const auth = renderAuth();

    await waitFor(() => expect(auth.current().user?.userId).toBe('u1'));
    expect(auth.current().guest).toBeNull();
    expect(storedGuestReturnToken()).toBeNull();
  });

  it('keeps the onboarding of the account a guest just created, the place moves with it', async () => {
    vi.mocked(fetchAuthMeForSession).mockResolvedValue(guestProfile);
    const auth = renderAuth();
    await waitFor(() => expect(auth.current().guest).not.toBeNull());
    vi.mocked(fetchAuthMeForSession).mockResolvedValue(buildUserProfile({ userId: 'u1' }));

    await act(async () => {
      await auth.current().register('hugo@example.com', 'MoviePicker1', 'Hugo');
    });

    await waitFor(() => expect(auth.current().user?.userId).toBe('u1'));
    expect(readOnboarding()).toEqual({ step: null });
  });
});
