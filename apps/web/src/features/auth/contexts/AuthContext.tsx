import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { hashKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAuthMeForSession,
  patchAuthProfile,
  postAuthLogin,
  postAuthLogout,
  postAuthRegister,
  postGuestResume,
  type LoginResult,
  type ProfilePatch,
} from '@/features/auth/api/authApi';
import { postTwoFactorVerify, type TwoFactorSignIn } from '@/features/auth/api/twoFactorApi';
import {
  postPasskeySignIn,
  postPasskeySignUp,
  type PasskeySignIn,
} from '@/features/auth/api/passkeysApi';
import {
  clearPendingSignOut,
  hasPendingSignOut,
  markSignOutPending,
  onSessionChangedInAnotherTab,
} from '@/features/auth/session-hint';
import { ApiError } from '@/shared/api/apiError';
import { onUnauthorizedResponse } from '@/shared/api/client';
import { clearStoredEventIdentities } from '@/shared/utils/eventIdentityStorage';
import { forgetRecentPages } from '@/shared/commands/recentPages';
import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';
import { dropBrowserPushSubscription } from '@/shared/utils/browserPushSubscription';
import { syncAppBadge } from '@/shared/pwa/appBadge';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { entryOriginOf } from '@/shared/analytics/entryOrigin';
import { applyUpdatedProfile } from '@/features/auth/utils/profileCache';
import {
  forgetStoredAccountQueries,
  keepAccountQueriesStored,
} from '@/features/auth/utils/accountQueryStore';
import { endOnboarding, startOnboarding } from '@/features/auth/welcome';
import type { UserProfile } from '@/features/auth/types';
import type { RatingScale } from '@/shared/types/theme';
import { forgetGuestReturnToken, rememberGuestReturnToken } from '@/shared/utils/guestReturnLink';

export type GuestIdentity = { userId: string; displayName: string };

type AuthContextValue = {
  user: UserProfile | null;
  guest: GuestIdentity | null;
  resumeGuest: (token: string) => Promise<void>;
  isLoading: boolean;
  authCheckFailed: boolean;
  signOutPending: boolean;
  sessionExpired: boolean;
  dismissSessionExpired: () => void;
  retryAuthCheck: () => void;
  login: (email: string, password: string, returnTo?: string) => Promise<LoginResult>;
  verifyTwoFactor: (code: string, returnTo?: string) => Promise<TwoFactorSignIn>;
  signInWithPasskey: (
    token: string,
    credential: string,
    returnTo?: string
  ) => Promise<PasskeySignIn>;
  signUpWithPasskey: (token: string, credential: string, returnTo?: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName: string,
    returnTo?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  endSession: () => Promise<void>;
  patchProfile: (patch: ProfilePatch) => Promise<UserProfile>;
};

interface EmailSignIn {
  email: string;
  password: string;
  returnTo?: string;
}

interface TwoFactorCodeEntry {
  code: string;
  returnTo?: string;
}

interface EmailSignUp extends EmailSignIn {
  displayName: string;
}

interface PasskeyCeremony {
  token: string;
  credential: string;
  returnTo?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACCOUNT_TRACES_OWNER_KEY = 'mp.account-traces-owner';

function forgetAccountTraces(): void {
  forgetStoredAccountQueries();
  clearStoredEventIdentities();
  forgetRecentPages();
  endOnboarding();
}

function keepAccountTracesOf(ownerId: string | null): void {
  const owner = safeLocalStorageGet(ACCOUNT_TRACES_OWNER_KEY) || null;
  if (owner === ownerId) return;
  if (owner !== null) forgetAccountTraces();
  safeLocalStorageSet(ACCOUNT_TRACES_OWNER_KEY, ownerId ?? '');
}

function signedOutStateRendered(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const ANSWERS_A_SIGN_IN_FORM = /\/auth\/(login|register|logout|password-reset|passkeys)(\/|$)/;

function sessionIsGone(error: unknown): boolean {
  return ApiError.is(error) && error.code === 401;
}

function serverIsUnreachable(error: unknown): boolean {
  return ApiError.is(error) && error.code === 0;
}

function waitBeforeNextSessionCheck(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 4000);
}

export function AuthProvider({
  children,
  sessionRetryDelay = waitBeforeNextSessionCheck,
}: Readonly<{ children: ReactNode; sessionRetryDelay?: (attempt: number) => number }>) {
  const queryClient = useQueryClient();

  const { track } = useAnalytics();
  const [signOutPending, setSignOutPending] = useState(hasPendingSignOut);
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionEndedOnPurposeRef = useRef(false);
  const replayingSignOutRef = useRef(false);

  const invalidateSession = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
    await queryClient.invalidateQueries({ queryKey: queryKeys.myEvents.list });
    await queryClient.invalidateQueries({ queryKey: queryKeys.event.all });
  }, [queryClient]);

  const {
    data: sessionUser,
    isLoading,
    isError: authCheckFailed,
    refetch: refetchSession,
  } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: fetchAuthMeForSession,
    staleTime: 60_000,
    retry: 2,
    retryDelay: sessionRetryDelay,
  });
  const user = sessionUser && !sessionUser.isGuest ? sessionUser : null;
  const guestId = sessionUser?.isGuest ? sessionUser.userId : null;
  const guestName = sessionUser?.isGuest ? sessionUser.displayName : null;
  const guest = useMemo<GuestIdentity | null>(
    () => (guestId && guestName !== null ? { userId: guestId, displayName: guestName } : null),
    [guestId, guestName]
  );
  const memberId = user?.userId ?? null;

  useEffect(() => keepAccountQueriesStored(queryClient), [queryClient]);

  useEffect(() => {
    if (memberId) forgetGuestReturnToken();
  }, [memberId]);

  const retryAuthCheck = useCallback(() => {
    void refetchSession();
  }, [refetchSession]);

  const resetAccountQueries = useCallback(
    () =>
      queryClient.resetQueries({
        predicate: (query) => query.queryHash !== hashKey(queryKeys.auth.me),
      }),
    [queryClient]
  );

  const sessionUserId = sessionUser === undefined ? undefined : (sessionUser?.userId ?? null);
  const lastSessionUserIdRef = useRef(sessionUserId);
  const lastSessionWasGuestRef = useRef(false);
  const sessionIsGuest = sessionUser?.isGuest === true;

  useEffect(() => {
    const previousUserId = lastSessionUserIdRef.current;
    const previousWasGuest = lastSessionWasGuestRef.current;
    lastSessionUserIdRef.current = sessionUserId;
    lastSessionWasGuestRef.current = sessionIsGuest;
    if (sessionUserId !== undefined && !sessionIsGuest) keepAccountTracesOf(sessionUserId);
    const sessionStillUnknown = previousUserId === undefined || sessionUserId === undefined;
    if (sessionStillUnknown || previousUserId === sessionUserId) return;
    if (previousUserId !== null && !previousWasGuest) forgetAccountTraces();
    const endedOnPurpose = sessionEndedOnPurposeRef.current;
    sessionEndedOnPurposeRef.current = false;
    setSessionExpired(previousUserId !== null && sessionUserId === null && !endedOnPurpose);
    void resetAccountQueries();
  }, [sessionUserId, sessionIsGuest, resetAccountQueries]);

  useEffect(
    () =>
      onUnauthorizedResponse((url) => {
        if (ANSWERS_A_SIGN_IN_FORM.test(url)) return;
        if (!queryClient.getQueryData(queryKeys.auth.me)) return;
        void queryClient.invalidateQueries(
          { queryKey: queryKeys.auth.me },
          { cancelRefetch: false }
        );
      }),
    [queryClient]
  );

  const dismissSessionExpired = useCallback(() => setSessionExpired(false), []);

  const endSession = useCallback(async () => {
    lastSessionUserIdRef.current = null;
    setSessionExpired(false);
    await queryClient.cancelQueries({ queryKey: queryKeys.auth.me });
    forgetAccountTraces();
    queryClient.setQueryData(queryKeys.auth.me, null);
    await signedOutStateRendered();
    await resetAccountQueries();
  }, [queryClient, resetAccountQueries]);

  const { mutateAsync: runLogin } = useMutation({
    mutationFn: async ({ email, password, returnTo }: EmailSignIn) => {
      const result = await postAuthLogin(email, password, returnTo);
      if (!result.twoFactorRequired) await invalidateSession();
      return result;
    },
    onSuccess: (result, { returnTo }) => {
      if (result.twoFactorRequired) return;
      setSignOutPending(false);
      track('user_logged_in', { method: 'email', origin: entryOriginOf(returnTo) });
    },
  });

  const { mutateAsync: runTwoFactor } = useMutation({
    mutationFn: async ({ code }: TwoFactorCodeEntry) => {
      const result = await postTwoFactorVerify(code);
      await invalidateSession();
      return result;
    },
    onSuccess: (result, { returnTo }) => {
      setSignOutPending(false);
      track('user_logged_in', {
        method: result.method,
        origin: entryOriginOf(returnTo),
      });
    },
  });

  const { mutateAsync: runPasskeySignIn } = useMutation({
    mutationFn: async ({ token, credential, returnTo }: PasskeyCeremony) => {
      const result = await postPasskeySignIn(token, credential, returnTo);
      await invalidateSession();
      return result;
    },
    onSuccess: (_result, { returnTo }) => {
      setSignOutPending(false);
      track('user_logged_in', { method: 'passkey', origin: entryOriginOf(returnTo) });
    },
  });

  const { mutateAsync: runPasskeySignUp } = useMutation({
    mutationFn: async ({ token, credential, returnTo }: PasskeyCeremony) => {
      await postPasskeySignUp(token, credential, returnTo);
      startOnboarding();
      await invalidateSession();
    },
    onSuccess: (_result, { returnTo }) => {
      setSignOutPending(false);
      track('user_signed_up', { method: 'passkey', origin: entryOriginOf(returnTo) });
    },
  });

  const { mutateAsync: runRegister } = useMutation({
    mutationFn: async ({ email, password, displayName, returnTo }: EmailSignUp) => {
      await postAuthRegister(email, password, displayName, returnTo);
      startOnboarding();
      await invalidateSession();
    },
    onSuccess: (_result, { returnTo }) => {
      setSignOutPending(false);
      track('user_signed_up', { method: 'email', origin: entryOriginOf(returnTo) });
    },
  });

  useEffect(() => {
    const replaySignOut = async (): Promise<void> => {
      if (replayingSignOutRef.current || !hasPendingSignOut()) return;
      replayingSignOutRef.current = true;
      try {
        await postAuthLogout();
      } catch (error) {
        if (!sessionIsGone(error)) return;
      } finally {
        replayingSignOutRef.current = false;
      }
      clearPendingSignOut();
      setSignOutPending(false);
    };
    const handleOnline = (): void => void replaySignOut();
    handleOnline();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(
    () =>
      onSessionChangedInAnotherTab(() => {
        sessionEndedOnPurposeRef.current = true;
        setSignOutPending(hasPendingSignOut());
        void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
      }),
    [queryClient]
  );

  const { mutateAsync: runLogout } = useMutation({
    mutationFn: async () => {
      try {
        await postAuthLogout();
      } catch (error) {
        if (!sessionIsGone(error) && !serverIsUnreachable(error)) throw error;
        if (serverIsUnreachable(error)) {
          markSignOutPending();
          setSignOutPending(true);
        }
      } finally {
        void dropBrowserPushSubscription();
        void syncAppBadge(0);
      }
      forgetGuestReturnToken();
      await endSession();
    },
    onSuccess: () => track('user_logged_out'),
  });

  const { mutateAsync: runResumeGuest } = useMutation({
    mutationFn: async (token: string) => {
      await postGuestResume(token);
      rememberGuestReturnToken(token);
      await invalidateSession();
    },
  });

  const { mutateAsync: runPatchProfile } = useMutation({
    mutationFn: (patch: ProfilePatch) => patchAuthProfile(patch),
    onSuccess: (updated) => {
      applyUpdatedProfile(queryClient, updated);
      track('profile_updated');
    },
  });

  const login = useCallback(
    (email: string, password: string, returnTo?: string) => runLogin({ email, password, returnTo }),
    [runLogin]
  );

  const verifyTwoFactor = useCallback(
    (code: string, returnTo?: string) => runTwoFactor({ code, returnTo }),
    [runTwoFactor]
  );

  const signInWithPasskey = useCallback(
    (token: string, credential: string, returnTo?: string) =>
      runPasskeySignIn({ token, credential, returnTo }),
    [runPasskeySignIn]
  );

  const signUpWithPasskey = useCallback(
    (token: string, credential: string, returnTo?: string) =>
      runPasskeySignUp({ token, credential, returnTo }),
    [runPasskeySignUp]
  );

  const register = useCallback(
    (email: string, password: string, displayName: string, returnTo?: string) =>
      runRegister({ email, password, displayName, returnTo }),
    [runRegister]
  );

  const logout = useCallback(() => runLogout(), [runLogout]);

  const resumeGuest = useCallback((token: string) => runResumeGuest(token), [runResumeGuest]);

  const patchProfile = useCallback(
    (patch: ProfilePatch) => runPatchProfile(patch),
    [runPatchProfile]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      guest,
      resumeGuest,
      isLoading,
      authCheckFailed,
      signOutPending,
      sessionExpired,
      dismissSessionExpired,
      retryAuthCheck,
      login,
      verifyTwoFactor,
      signInWithPasskey,
      signUpWithPasskey,
      register,
      logout,
      endSession,
      patchProfile,
    }),
    [
      user,
      guest,
      resumeGuest,
      isLoading,
      authCheckFailed,
      signOutPending,
      sessionExpired,
      dismissSessionExpired,
      retryAuthCheck,
      login,
      verifyTwoFactor,
      signInWithPasskey,
      signUpWithPasskey,
      register,
      logout,
      endSession,
      patchProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function useSignedInUserId(): string | undefined {
  return useContext(AuthContext)?.user?.userId;
}

export function useRatingScale(): RatingScale {
  return useContext(AuthContext)?.user?.ratingScale ?? 'five';
}
