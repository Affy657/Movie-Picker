export const ONBOARDING_STEPS = [
  'name',
  'photo',
  'banner',
  'settings',
  'letterboxd',
  'notifications',
  'install',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type OnboardingDevice = {
  pushSupported: boolean;
  canInstall: boolean;
};

function isOffered(step: OnboardingStep, device: OnboardingDevice): boolean {
  if (step === 'notifications') return device.pushSupported;
  if (step === 'install') return device.canInstall;
  return true;
}

export function availableOnboardingSteps(device: OnboardingDevice): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((step) => isOffered(step, device));
}

function rankOf(step: string | null): number {
  return Math.max(ONBOARDING_STEPS.indexOf(step as OnboardingStep), 0);
}

export function resumeOnboardingStep(
  steps: ReadonlyArray<OnboardingStep>,
  saved: string | null
): OnboardingStep | null {
  const savedRank = rankOf(saved);
  return steps.find((step) => rankOf(step) >= savedRank) ?? null;
}
