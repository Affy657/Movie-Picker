import { apiPath, apiUrl, fetchApi, SLOW_REQUEST_TIMEOUT_MS } from '@/shared/api/client';
import type { ApiRequestOptions } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import { blobToBase64 } from '@/shared/utils/blobToBase64';
import { downloadBlob } from '@/shared/utils/downloadBlob';
import { ApiError } from '@/shared/api/apiError';
import type { AccentColor, RatingScale, UiThemePreference } from '@/shared/types/theme';
import type { ActiveSession, UserProfile } from '@/features/auth/types';
import { clearSessionHint, hasSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { currentBrowserPushSubscription } from '@/shared/utils/browserPushSubscription';
import { preferredLocale } from '@/shared/i18n';

export async function fetchAuthMeForSession(): Promise<UserProfile | null> {
  if (!hasSessionHint()) return null;
  try {
    const profile = await fetchAuthProfile();
    if (profile) setSessionHint();
    return profile ?? null;
  } catch (e) {
    if (ApiError.is(e) && e.code === 401) {
      clearSessionHint();
      return null;
    }
    throw e;
  }
}

export async function fetchAuthProfile(): Promise<UserProfile> {
  const profile = await fetchApi<UserProfile>('/auth/me');
  return {
    ...profile,
    hasPassword: profile.hasPassword ?? true,
    linkedProviders: profile.linkedProviders ?? [],
    letterboxdPendingReconciliationCount: profile.letterboxdPendingReconciliationCount ?? 0,
  };
}

const RETURN_TO_MAX_LENGTH = 2048;

export function boundedReturnTo(returnTo: string | undefined): string | undefined {
  if (!returnTo || returnTo.length <= RETURN_TO_MAX_LENGTH) return returnTo;
  const bounded = returnTo.slice(0, RETURN_TO_MAX_LENGTH);
  return /[\uD800-\uDBFF]$/.test(bounded) ? bounded.slice(0, -1) : bounded;
}

export type LoginResult = { twoFactorRequired: boolean };

export async function postAuthLogin(
  email: string,
  password: string,
  returnTo?: string
): Promise<LoginResult> {
  const response = await fetchApi<ApiSchemas['LoginResponse'] | undefined>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, returnTo: boundedReturnTo(returnTo) }),
  });
  const twoFactorRequired = response?.twoFactorRequired === true;
  if (!twoFactorRequired) setSessionHint();
  return { twoFactorRequired };
}

export async function postAuthRegister(
  email: string,
  password: string,
  displayName: string,
  returnTo?: string
): Promise<void> {
  await fetchApi('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      displayName,
      returnTo: boundedReturnTo(returnTo),
      locale: preferredLocale(),
    }),
  });
  setSessionHint();
}

export async function postGuestResume(token: string): Promise<void> {
  await fetchApi<ApiSchemas['GuestResumeResponse']>('/auth/guest/resume', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  setSessionHint();
}

async function currentPushEndpoint(): Promise<string | undefined> {
  try {
    return (await currentBrowserPushSubscription())?.endpoint;
  } catch {
    return undefined;
  }
}

export async function postAuthLogout(): Promise<void> {
  const pushEndpoint = await currentPushEndpoint();
  try {
    await fetchApi('/auth/logout', { method: 'POST', body: JSON.stringify({ pushEndpoint }) });
  } catch (e) {
    if (ApiError.is(e) && (e.code === 401 || e.code === 0)) clearSessionHint();
    throw e;
  }
  clearSessionHint();
}

export type OAuthProvider = ApiSchemas['OAuthProvidersResponse']['providers'][number];

export async function fetchOAuthProviders(): Promise<OAuthProvider[]> {
  const res = await fetchApi<ApiSchemas['OAuthProvidersResponse']>('/auth/oauth/providers');
  return res.providers;
}

export function oauthStartUrl(provider: string, returnTo: string): string {
  return apiUrl(
    `${apiPath('auth', 'oauth', provider, 'start')}?returnTo=${encodeURIComponent(returnTo)}`
  );
}

export async function unlinkOAuthProvider(provider: string): Promise<void> {
  await fetchApi(apiPath('auth', 'me', 'identities', provider), { method: 'DELETE' });
}

export async function fetchActiveSessions(): Promise<ActiveSession[]> {
  const list = await fetchApi<ApiSchemas['ActiveSessionListResponse']>(
    apiPath('users', 'me', 'sessions')
  );
  return list.items;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await fetchApi(apiPath('users', 'me', 'sessions', sessionId), { method: 'DELETE' });
}

export async function revokeOtherSessions(): Promise<void> {
  await fetchApi(apiPath('users', 'me', 'sessions', 'others'), { method: 'DELETE' });
}

export interface ProfilePatch {
  displayName?: string;
  uiTheme?: UiThemePreference;
  accentColor?: AccentColor;
  ratingScale?: RatingScale;
  dimWatched?: boolean;
  avatarId?: string;
  useAvatarPhoto?: boolean;
  handle?: string;
  bio?: string | null;
  isProfilePublic?: boolean;
  isWatchlistPublic?: boolean;
  isWatchedPublic?: boolean;
  letterboxdUsername?: string | null;
  letterboxdSyncWatchlist?: boolean;
  letterboxdSyncWatched?: boolean;
  hiddenTriggerWarnings?: ApiSchemas['TriggerWarning'][];
}

function withProfileDefaults(profile: UserProfile): UserProfile {
  return {
    ...profile,
    hasPassword: profile.hasPassword ?? true,
    linkedProviders: profile.linkedProviders ?? [],
    letterboxdPendingReconciliationCount: profile.letterboxdPendingReconciliationCount ?? 0,
  };
}

export async function patchAuthProfile(patch: ProfilePatch): Promise<UserProfile> {
  const profile = await fetchApi<UserProfile>('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return withProfileDefaults(profile);
}

type MyProfileSegment = 'avatar-photo' | 'avatar-frame' | 'banner' | 'banner-photo';

async function sendMyProfileChange(
  segment: MyProfileSegment,
  init: ApiRequestOptions
): Promise<UserProfile> {
  const profile = await fetchApi<UserProfile>(apiPath('users', 'me', segment), init);
  return withProfileDefaults(profile);
}

async function putMyPhoto(segment: MyProfileSegment, photo: Blob): Promise<UserProfile> {
  return sendMyProfileChange(segment, {
    method: 'PUT',
    body: JSON.stringify({ contentType: photo.type, base64Content: await blobToBase64(photo) }),
    timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
  });
}

export function putAvatarPhoto(photo: Blob): Promise<UserProfile> {
  return putMyPhoto('avatar-photo', photo);
}

export function deleteAvatarPhoto(): Promise<UserProfile> {
  return sendMyProfileChange('avatar-photo', { method: 'DELETE' });
}

export type AvatarFrames = ApiSchemas['AvatarFramesResponse'];

export function getAvatarFrames(): Promise<AvatarFrames> {
  return fetchApi<AvatarFrames>(apiPath('users', 'me', 'avatar-frames'));
}

export function putAvatarFrame(frame: ApiSchemas['AvatarFrame']): Promise<UserProfile> {
  return sendMyProfileChange('avatar-frame', { method: 'PUT', body: JSON.stringify({ frame }) });
}

export function deleteAvatarFrame(): Promise<UserProfile> {
  return sendMyProfileChange('avatar-frame', { method: 'DELETE' });
}

export type ProfileBannerChoice = ApiSchemas['SetProfileBannerRequest'];

export function putProfileBanner(choice: ProfileBannerChoice): Promise<UserProfile> {
  return sendMyProfileChange('banner', { method: 'PUT', body: JSON.stringify(choice) });
}

export function deleteProfileBanner(): Promise<UserProfile> {
  return sendMyProfileChange('banner', { method: 'DELETE' });
}

export function putBannerPhoto(photo: Blob): Promise<UserProfile> {
  return putMyPhoto('banner-photo', photo);
}

export function deleteBannerPhoto(): Promise<UserProfile> {
  return sendMyProfileChange('banner-photo', { method: 'DELETE' });
}

export async function patchChangePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await fetchApi('/auth/me/password', {
    method: 'PATCH',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function postPasswordResetRequest(email: string, locale: string): Promise<void> {
  await fetchApi('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email, locale }),
  });
}

export type PasswordResetConfirmResponse = ApiSchemas['PasswordResetConfirmResponse'];

export async function postPasswordResetVerify(token: string, signal?: AbortSignal): Promise<void> {
  await fetchApi('/auth/password-reset/verify', {
    method: 'POST',
    body: JSON.stringify({ token }),
    signal,
  });
}

export async function postPasswordResetConfirm(
  token: string,
  newPassword: string
): Promise<PasswordResetConfirmResponse> {
  return fetchApi<PasswordResetConfirmResponse>('/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function postEmailVerificationResend(locale: string): Promise<void> {
  await fetchApi(apiPath('auth', 'me', 'email-verification'), {
    method: 'POST',
    body: JSON.stringify({ locale }),
  });
}

export async function postEmailChange(request: ApiSchemas['EmailChangeRequest']): Promise<void> {
  await fetchApi(apiPath('auth', 'me', 'email-change'), {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export async function postEmailChangeResend(locale: string): Promise<void> {
  await fetchApi(apiPath('auth', 'me', 'email-change', 'resend'), {
    method: 'POST',
    body: JSON.stringify({ locale }),
  });
}

export async function deleteEmailChange(): Promise<void> {
  await fetchApi(apiPath('auth', 'me', 'email-change'), { method: 'DELETE' });
}

export async function postEmailVerificationConfirm(token: string): Promise<void> {
  await fetchApi(apiPath('auth', 'email-verification', 'confirm'), {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

function buildExportFilename(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `movie-picker-mes-donnees-${date}.json`;
}

export async function downloadMyDataExport(): Promise<void> {
  const data = await fetchApi<unknown>('/auth/me/export', { timeoutMs: SLOW_REQUEST_TIMEOUT_MS });
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  downloadBlob(blob, buildExportFilename());
}

export async function deleteAccount(payload: {
  password?: string;
  confirmation?: string;
}): Promise<void> {
  await fetchApi('/auth/me', {
    method: 'DELETE',
    body: JSON.stringify(payload),
  });
  clearSessionHint();
}
