import { ROUTES, withReturnTo } from '@/app/routes';
import { returnsToEvent } from '@/features/auth/utils/eventReturn';
import type { UserProfile } from '@/features/auth/types';
import { isAvatarPhotoId } from '@/shared/utils/avatar';
import { isCharacterAvatarId } from '@/shared/utils/avatarCharacters';
import {
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from '@/shared/utils/safeStorage';

const ONBOARDING_KEY = 'mp.onboarding';
const PROFILE_PROMPT_CLOSED_KEY = 'mp.profile-prompt-closed';

export type OnboardingProgress = { step: string | null };

function isProgress(value: unknown): value is OnboardingProgress {
  if (typeof value !== 'object' || value === null || !('step' in value)) return false;
  const { step } = value;
  return step === null || typeof step === 'string';
}

export function readOnboarding(): OnboardingProgress | null {
  const raw = safeLocalStorageGet(ONBOARDING_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isProgress(parsed) ? { step: parsed.step } : null;
  } catch {
    return null;
  }
}

export function startOnboarding(): void {
  safeLocalStorageSet(ONBOARDING_KEY, JSON.stringify({ step: null }));
}

export function saveOnboardingStep(step: string): void {
  if (readOnboarding() === null) return;
  safeLocalStorageSet(ONBOARDING_KEY, JSON.stringify({ step }));
}

export function endOnboarding(): void {
  safeLocalStorageRemove(ONBOARDING_KEY);
}

type ProfileUpdateStep = 'photo' | 'banner';

export function profileStepToUpdate(user: UserProfile): ProfileUpdateStep | null {
  if (!isAvatarPhotoId(user.avatarId) && !isCharacterAvatarId(user.avatarId)) return 'photo';
  if (user.banner === null && user.bannerPhotoUrl === null) return 'banner';
  return null;
}

export function resumeProfileUpdate(user: UserProfile): void {
  if (readOnboarding() !== null) return;
  startOnboarding();
  saveOnboardingStep(profileStepToUpdate(user) ?? 'photo');
}

export function closeProfilePromptFor(userId: string): void {
  safeLocalStorageSet(PROFILE_PROMPT_CLOSED_KEY, userId);
}

export function isProfilePromptClosedFor(userId: string): boolean {
  return safeLocalStorageGet(PROFILE_PROMPT_CLOSED_KEY) === userId;
}

export function reopenProfilePrompt(): void {
  safeLocalStorageRemove(PROFILE_PROMPT_CLOSED_KEY);
}

export function offersProfileUpdate(user: UserProfile): boolean {
  if (readOnboarding() !== null) return true;
  if (user.isGuest) return false;
  return profileStepToUpdate(user) !== null && !isProfilePromptClosedFor(user.userId);
}

export function afterSignUpDestination(returnTo: string, nameKnown = false): string {
  if (nameKnown && returnsToEvent(returnTo)) return returnTo;
  return withReturnTo(ROUTES.welcome, returnTo);
}
