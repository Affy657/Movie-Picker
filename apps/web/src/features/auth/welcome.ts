import { ROUTES, withReturnTo } from '@/app/routes';
import { returnsToEvent } from '@/features/auth/utils/eventReturn';
import {
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from '@/shared/utils/safeStorage';

const ONBOARDING_KEY = 'mp.onboarding';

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

export function afterSignUpDestination(returnTo: string, nameKnown = false): string {
  if (nameKnown && returnsToEvent(returnTo)) return returnTo;
  return withReturnTo(ROUTES.welcome, returnTo);
}
